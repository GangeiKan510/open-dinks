"use server";

import { cookies } from "next/headers";
import { safeAuthNextPath } from "@/lib/auth-redirect";
import { OPERATOR_COOKIE } from "@/lib/operator-access";
import { THEME_COOKIE } from "@/lib/theme";
import { BILLING_ERROR_MESSAGES } from "@/lib/billing-messages";
import { canManageOpenPlay, parseOpenPlayForm } from "@/lib/open-play";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { reduce } from "@/engine";
import { type HostDispatch, renameNewMatches } from "@/lib/host-dispatch";
import { loadAccountVenue } from "@/lib/account-venue";
import { ensureSingleLiveSession } from "@/lib/live-session";
import { dbToEngineState } from "@/lib/session-mapper";
import { liveRowsAreFresh, loadSessionLiveRows } from "@/lib/session-live-rows";
import { planSessionPersist } from "@/lib/session-persist";
import { loadFeatureAccess } from "@/lib/billing-server";
import { normalizeCourtCount } from "@/lib/court-count";

/** Violation of sessions_one_live_per_venue. */
const PG_UNIQUE_VIOLATION = "23505";

/**
 * Goes live for a venue. A venue may only have one live session at a time, so
 * if one is already running the host is sent to it instead of opening a second.
 */
export async function createSessionAction(formData: FormData): Promise<void> {
  const venueId = String(formData.get("venueId") ?? "");
  const setup = parseOpenPlayForm(formData);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const alreadyLive = await ensureSingleLiveSession(supabase, venueId);
  if (await openPlayLocked(supabase, venueId)) {
    revalidatePath("/dashboard");
    redirect("/dashboard?billing=locked");
  }
  if (alreadyLive) {
    revalidatePath("/dashboard");
    redirect(`/s/${alreadyLive.public_token}/host`);
  }

  const { data: courts, error: courtsError } = await supabase
    .from("courts")
    .select("id")
    .eq("venue_id", venueId);
  if (courtsError || !courts) return;

  const { data: session, error } = await supabase
    .from("sessions")
    .insert({
      venue_id: venueId,
      title: setup.title,
      mode: setup.mode,
      game_format: setup.format,
      score_tracking: setup.scoreTracking,
      player_game_limit: setup.playerGameLimit,
      matching: setup.matching,
      max_game_minutes: setup.maxGameMinutes,
      court_count: normalizeCourtCount(courts.length),
      status: "live",
      started_at: new Date().toISOString(),
      created_by: user.id,
    })
    .select("id, public_token")
    .single();

  // Lost a race against a concurrent "Go live": join the winner rather than
  // leaving the host on a form that appears to have done nothing.
  if (error?.code === PG_UNIQUE_VIOLATION) {
    const winner = await ensureSingleLiveSession(supabase, venueId);
    if (winner) {
      revalidatePath("/dashboard");
      redirect(`/s/${winner.public_token}/host`);
    }
    return;
  }

  if (error || !session) return;

  if (setup.playerNames.length > 0) {
    await supabase.from("session_players").insert(
      setup.playerNames.map((name, index) => ({
        session_id: session.id,
        display_name: name,
        skill: "intermediate" as const,
        status: "waiting" as const,
        queue_order: index,
      })),
    );
  }

  if (setup.matching === "auto") {
    await persistEngineDiff(session.public_token, (state) =>
      reduce(state, { type: "FILL_COURTS" }),
    );
  }

  revalidatePath("/dashboard");
  redirect(`/s/${session.public_token}/host`);
}

export async function signOutAction(formData: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const jar = await cookies();
  jar.delete(THEME_COOKIE);
  jar.delete(OPERATOR_COOKIE);
  redirect(safeAuthNextPath(String(formData.get("next") ?? ""), "/"));
}

const HOST_ONLY = "Only the host can change this session.";

async function assertSessionHost(
  supabase: Awaited<ReturnType<typeof createClient>>,
  venueId: string,
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: HOST_ONLY };
  const venue = await loadAccountVenue(user.id, supabase);
  if (!venue || venue.id !== venueId) return { error: HOST_ONLY };
  return null;
}

async function loadSessionBundleForPersist(token: string) {
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("sessions")
    .select("*")
    .eq("public_token", token)
    .single();
  if (!session) return null;

  const rows = await loadSessionLiveRows(supabase, session, {
    blockCourtsOnBookingError: true,
  });
  return { supabase, session, ...rows };
}

type PersistBundle = NonNullable<
  Awaited<ReturnType<typeof loadSessionBundleForPersist>>
>;

async function persistEngineDiff(
  token: string,
  mutate: (
    state: ReturnType<typeof dbToEngineState>,
  ) => ReturnType<typeof dbToEngineState>,
  preloaded?: PersistBundle,
) {
  const bundle = preloaded ?? (await loadSessionBundleForPersist(token));
  if (!bundle) return { error: "Session not found" };
  if (!liveRowsAreFresh(bundle)) {
    return { error: "Could not save that action" };
  }

  const { supabase } = bundle;
  if (!preloaded) {
    const denied = await assertSessionHost(supabase, bundle.session.venue_id);
    if (denied) return denied;
  }
  const before = dbToEngineState(bundle);
  const after = mutate(before);
  const plan = planSessionPersist({
    sessionId: bundle.session.id,
    before,
    after,
    players: bundle.players,
    matches: bundle.matches,
    courts: bundle.courts,
    pairings: bundle.pairings,
  });

  const idMap = new Map<string, string>();
  const mapId = (id: string) => idMap.get(id) ?? id;
  const mapIds = (ids: string[]) => ids.map(mapId);

  const inserted = await Promise.all(
    plan.playerInserts.map(async (insert) => {
      const { data, error } = await supabase
        .from("session_players")
        .insert(insert.row)
        .select("id")
        .single();
      return { insert, data, error };
    }),
  );
  for (const row of inserted) {
    if (row.error || !row.data) {
      return { error: "Failed to check in player" };
    }
    idMap.set(row.insert.tempId, row.data.id);
  }

  const newPlayerLockUpdates = plan.playerInserts.flatMap((insert) => {
    const player = after.players.find((row) => row.id === insert.tempId);
    if (!player) return [];
    const partnerLockId = player.partnerLockId
      ? mapId(player.partnerLockId)
      : null;
    const avoidIds = (player.avoidIds ?? []).map(mapId);
    if (!partnerLockId && avoidIds.length === 0) return [];
    return [
      {
        id: mapId(insert.tempId),
        patch: {
          partner_lock_id: partnerLockId,
          avoid_ids: avoidIds,
        },
      },
    ];
  });

  const playerWrites = await Promise.all([
    ...plan.playerUpdates.map(({ id, patch }) =>
      supabase
        .from("session_players")
        .update({
          ...patch,
          partner_lock_id: patch.partner_lock_id
            ? mapId(patch.partner_lock_id)
            : null,
          avoid_ids: (patch.avoid_ids ?? []).map(mapId),
        })
        .eq("id", mapId(id)),
    ),
    ...newPlayerLockUpdates.map(({ id, patch }) =>
      supabase.from("session_players").update(patch).eq("id", id),
    ),
  ]);
  if (playerWrites.some((result) => result.error)) {
    return { error: "Could not save that action" };
  }

  const matchWrites = await Promise.all(
    plan.matchUpdates.map(({ id, patch }) =>
      supabase
        .from("matches")
        .update({
          ...patch,
          team_a: patch.team_a ? mapIds(patch.team_a) : patch.team_a,
          team_b: patch.team_b ? mapIds(patch.team_b) : patch.team_b,
        })
        .eq("id", id),
    ),
  );
  if (matchWrites.some((result) => result.error)) {
    return { error: "Could not save that action" };
  }

  if (plan.matchDeletes.length > 0) {
    const { error } = await supabase
      .from("matches")
      .delete()
      .in("id", plan.matchDeletes);
    if (error) return { error: "Could not save that action" };
  }

  const newEngineMatchIds = after.matches
    .filter(
      (match) =>
        (match.status === "ready" || match.status === "active") &&
        !before.matches.some((row) => row.id === match.id),
    )
    .map((match) => match.id);
  const matchIds: Record<string, string> = {};
  if (plan.matchInserts.length > 0) {
    const canMap = newEngineMatchIds.length === plan.matchInserts.length;
    const insertedMatches = await Promise.all(
      plan.matchInserts.map(async (row, index) => {
        const { data, error } = await supabase
          .from("matches")
          .insert({
            ...row,
            team_a: mapIds(row.team_a),
            team_b: mapIds(row.team_b),
          })
          .select("id")
          .single();
        return { index, data, error };
      }),
    );
    for (const row of insertedMatches) {
      if (row.error || !row.data) {
        console.error(row.error);
        return { error: "Failed to open a court" };
      }
      const engineId = newEngineMatchIds[row.index];
      if (canMap && engineId) matchIds[engineId] = row.data.id;
    }
  }

  if (plan.sessionPatch) {
    const { error } = await supabase
      .from("sessions")
      .update(plan.sessionPatch)
      .eq("id", bundle.session.id);
    if (error) return { error: "Could not save that action" };
  }

  if (plan.pairingUpserts.length > 0) {
    const { error } = await supabase.from("pairing_history").upsert(
      plan.pairingUpserts.map((row) => {
        const playerA = mapId(row.player_a);
        const playerB = mapId(row.player_b);
        const [low, high] =
          playerA < playerB ? [playerA, playerB] : [playerB, playerA];
        return {
          ...row,
          player_a: low,
          player_b: high,
        };
      }),
    );
    if (error) return { error: "Could not save that action" };
  }

  // Host, player, and board views refresh themselves, so the click returns
  // as soon as the rows are saved.
  return {
    ok: true as const,
    playerIds: Object.fromEntries(idMap),
    matchIds,
  };
}

export async function hostDispatchAction(
  token: string,
  action: HostDispatch,
  matchIds: string[] = [],
) {
  const bundle = await loadSessionBundleForPersist(token);
  if (!bundle) return { error: "Session not found" };

  const [denied, locked] = await Promise.all([
    assertSessionHost(bundle.supabase, bundle.session.venue_id),
    bundle.session.status === "live"
      ? openPlayLocked(bundle.supabase, bundle.session.venue_id)
      : Promise.resolve(false),
  ]);
  if (denied) return denied;
  if (locked) return { error: BILLING_ERROR_MESSAGES.openPlay };

  return persistEngineDiff(
    token,
    (state) => {
      const after =
        action.type === "CHECK_IN"
          ? reduce(state, {
              type: "CHECK_IN",
              player: {
                id: action.playerId,
                name: action.name,
                skill: action.skill,
                gender: action.gender ?? null,
              },
            })
          : reduce(state, action);
      return renameNewMatches(state, after, matchIds);
    },
    bundle,
  );
}

export async function endLiveSessionFormAction(
  formData: FormData,
): Promise<void> {
  const result = await endSessionAction(String(formData.get("token") ?? ""));
  if ("error" in result) return;
  redirect("/dashboard");
}

async function openPlayLocked(
  supabase: Awaited<ReturnType<typeof createClient>>,
  venueId: string,
): Promise<boolean> {
  const { data: venueRow } = await supabase
    .from("venues")
    .select("facility_id, timezone")
    .eq("id", venueId)
    .maybeSingle();
  if (!venueRow?.facility_id) return false;
  const access = await loadFeatureAccess(
    supabase,
    venueRow.facility_id,
    venueRow.timezone,
  );
  return !canManageOpenPlay(access);
}

export async function endSessionAction(token: string) {
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("sessions")
    .select("id, public_token, venue_id")
    .eq("public_token", token)
    .single();
  if (!session) return { error: "Not found" };

  const denied = await assertSessionHost(supabase, session.venue_id);
  if (denied) return denied;

  const { error } = await supabase
    .from("sessions")
    .update({
      status: "completed",
      ended_at: new Date().toISOString(),
    })
    .eq("id", session.id);
  if (error) return { error: "Could not end the session." };

  revalidatePath(`/s/${token}`);
  revalidatePath(`/s/${token}/host`);
  // Frees the venue's single live slot, so the dashboard can offer "Go live".
  revalidatePath("/dashboard");
  return { ok: true as const };
}
