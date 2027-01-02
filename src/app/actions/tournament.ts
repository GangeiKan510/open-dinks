"use server";

import { loadAccountVenue } from "@/lib/account-venue";
import { loadFeatureAccess } from "@/lib/billing-server";
import { mergeDirectorSave } from "@/lib/director-merge";
import { isPublicBooker } from "@/lib/host-access";
import { miniSaveIssue } from "@/lib/mini-tournament";
import {
  tournamentEventFromDocument,
  tournamentEventToJson,
} from "@/lib/tournament-document";
import type { SaveDirectorResult } from "@/lib/tournament-client";
import type { TournamentEvent } from "@/engine/tournament";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

const DIRECTOR_SAVE_ATTEMPTS = 5;

export async function saveDirectorTournamentAction(
  tournamentId: string,
  base: TournamentEvent,
  local: TournamentEvent,
): Promise<SaveDirectorResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || isPublicBooker(user)) {
    return { ok: false, missingSchema: false, conflict: false };
  }

  const venue = await loadAccountVenue(user.id, supabase);
  let miniOnly = false;
  if (venue) {
    const access = await loadFeatureAccess(
      supabase,
      venue.facilityId,
      venue.timezone,
    );
    miniOnly = access.schemaReady && access.miniTournament && !access.comped;
  }

  for (let attempt = 0; attempt < DIRECTOR_SAVE_ATTEMPTS; attempt += 1) {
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

    if (miniOnly) {
      const issue = miniSaveIssue(current, merged.event);
      if (issue) {
        return {
          ok: false,
          missingSchema: false,
          conflict: true,
          event: current,
          updatedAt: fresh.data.updated_at,
          message: issue,
        };
      }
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
