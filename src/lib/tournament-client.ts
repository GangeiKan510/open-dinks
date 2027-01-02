import type { TournamentEvent } from "@/engine/tournament";
import { mergeDirectorSave } from "@/lib/director-merge";
import {
  applyDirectorDeskPatch,
  isEmptyDirectorDeskPatch,
  type DirectorDeskPatch,
} from "@/lib/director-patches";
import type { MatchFieldPatch } from "@/lib/umpire-patches";
import {
  tournamentEventFromDocument,
  tournamentEventToJson,
} from "@/lib/tournament-document";
import { createClient } from "@/lib/supabase/client";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import type { Json } from "@/lib/supabase/database.types";

export type SaveTournamentResult =
  | { ok: true; updatedAt: string }
  | {
      ok: false;
      missingSchema: boolean;
      conflict: boolean;
      event?: TournamentEvent;
      updatedAt?: string;
    };

export type SaveUmpireResult =
  | { ok: true; event: TournamentEvent; updatedAt: string }
  | { ok: false; missingSchema: boolean };

export type SaveDirectorResult =
  | { ok: true; event: TournamentEvent; updatedAt: string }
  | {
      ok: false;
      missingSchema: boolean;
      conflict: boolean;
      event?: TournamentEvent;
      updatedAt?: string;
      message?: string;
    };

export async function saveTournamentDocument(
  tournamentId: string,
  event: TournamentEvent,
  expectedUpdatedAt: string,
): Promise<SaveTournamentResult> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("tournaments")
    .update({ document: tournamentEventToJson(event) })
    .eq("id", tournamentId)
    .eq("updated_at", expectedUpdatedAt)
    .select("updated_at")
    .maybeSingle();
  if (error) {
    console.error("[tournament] save failed", error.code);
    return {
      ok: false,
      missingSchema: isMissingSchemaError(error),
      conflict: false,
    };
  }
  if (data) return { ok: true, updatedAt: data.updated_at };

  const fresh = await supabase
    .from("tournaments")
    .select("document, updated_at")
    .eq("id", tournamentId)
    .maybeSingle();
  const loaded = fresh.data
    ? tournamentEventFromDocument(fresh.data.document)
    : null;
  return {
    ok: false,
    missingSchema: false,
    conflict: true,
    event: loaded ?? undefined,
    updatedAt: fresh.data?.updated_at,
  };
}

const DIRECTOR_DESK_SAVE_ATTEMPTS = 5;

/**
 * Writes desk labels onto the latest tournament row. Scores stay as the
 * server has them, even if an umpire saved while the host was editing.
 */
export async function saveDirectorDeskPatch(
  tournamentId: string,
  patch: DirectorDeskPatch,
): Promise<SaveUmpireResult> {
  const supabase = createClient();
  if (isEmptyDirectorDeskPatch(patch)) {
    const fresh = await supabase
      .from("tournaments")
      .select("document, updated_at")
      .eq("id", tournamentId)
      .maybeSingle();
    const event = fresh.data
      ? tournamentEventFromDocument(fresh.data.document)
      : null;
    if (!event || typeof fresh.data?.updated_at !== "string") {
      return {
        ok: false,
        missingSchema: isMissingSchemaError(fresh.error),
      };
    }
    return { ok: true, event, updatedAt: fresh.data.updated_at };
  }

  for (let attempt = 0; attempt < DIRECTOR_DESK_SAVE_ATTEMPTS; attempt += 1) {
    const fresh = await supabase
      .from("tournaments")
      .select("document, updated_at")
      .eq("id", tournamentId)
      .maybeSingle();
    if (fresh.error) {
      console.error("[tournament] desk save failed", fresh.error.code);
      return {
        ok: false,
        missingSchema: isMissingSchemaError(fresh.error),
      };
    }
    const current = fresh.data
      ? tournamentEventFromDocument(fresh.data.document)
      : null;
    if (!current || typeof fresh.data?.updated_at !== "string") {
      return { ok: false, missingSchema: false };
    }

    let next: TournamentEvent;
    try {
      next = applyDirectorDeskPatch(current, patch);
    } catch {
      return { ok: false, missingSchema: false };
    }

    const { data, error } = await supabase
      .from("tournaments")
      .update({ document: tournamentEventToJson(next) })
      .eq("id", tournamentId)
      .eq("updated_at", fresh.data.updated_at)
      .select("updated_at")
      .maybeSingle();
    if (error) {
      console.error("[tournament] desk save failed", error.code);
      return {
        ok: false,
        missingSchema: isMissingSchemaError(error),
      };
    }
    if (data?.updated_at) {
      return { ok: true, event: next, updatedAt: data.updated_at };
    }
  }

  return { ok: false, missingSchema: false };
}

/**
 * Writes a director change onto the latest tournament row. Unrelated umpire
 * scores stay; overlapping edits come back as a conflict.
 */
export async function saveDirectorMerge(
  tournamentId: string,
  base: TournamentEvent,
  local: TournamentEvent,
): Promise<SaveDirectorResult> {
  const supabase = createClient();

  for (let attempt = 0; attempt < DIRECTOR_DESK_SAVE_ATTEMPTS; attempt += 1) {
    const fresh = await supabase
      .from("tournaments")
      .select("document, updated_at")
      .eq("id", tournamentId)
      .maybeSingle();
    if (fresh.error) {
      console.error("[tournament] director save failed", fresh.error.code);
      return {
        ok: false,
        missingSchema: isMissingSchemaError(fresh.error),
        conflict: false,
      };
    }
    const current = fresh.data
      ? tournamentEventFromDocument(fresh.data.document)
      : null;
    if (!current || typeof fresh.data?.updated_at !== "string") {
      return { ok: false, missingSchema: false, conflict: false };
    }

    const merged = mergeDirectorSave(base, local, current);
    if (!merged.ok) {
      return {
        ok: false,
        missingSchema: false,
        conflict: true,
        event: current,
        updatedAt: fresh.data.updated_at,
      };
    }

    if (JSON.stringify(merged.event) === JSON.stringify(current)) {
      return {
        ok: true,
        event: current,
        updatedAt: fresh.data.updated_at,
      };
    }

    const { data, error } = await supabase
      .from("tournaments")
      .update({ document: tournamentEventToJson(merged.event) })
      .eq("id", tournamentId)
      .eq("updated_at", fresh.data.updated_at)
      .select("updated_at")
      .maybeSingle();
    if (error) {
      console.error("[tournament] director save failed", error.code);
      return {
        ok: false,
        missingSchema: isMissingSchemaError(error),
        conflict: false,
      };
    }
    if (data?.updated_at) {
      return { ok: true, event: merged.event, updatedAt: data.updated_at };
    }
  }

  return { ok: false, missingSchema: false, conflict: false };
}

export async function saveUmpirePatches(
  token: string,
  patches: MatchFieldPatch[],
): Promise<SaveUmpireResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("umpire_save_match_patches", {
    p_token: token,
    p_patches: patches as unknown as Json,
  });
  if (error) {
    console.error("[tournament] umpire save failed", error.code);
    return { ok: false, missingSchema: isMissingSchemaError(error) };
  }
  const payload = data as { document?: unknown; updated_at?: unknown } | null;
  const event = tournamentEventFromDocument(payload?.document);
  if (!event || typeof payload?.updated_at !== "string") {
    return { ok: false, missingSchema: false };
  }
  return { ok: true, event, updatedAt: payload.updated_at };
}
