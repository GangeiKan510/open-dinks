import type { TournamentEvent } from "@/engine/tournament";
import { mergeDirectorSave } from "@/lib/director-merge";

export type FollowDirectorSaveResult =
  | {
      ok: true;
      display: TournamentEvent;
      pendingBase: TournamentEvent | null;
      pending: TournamentEvent | null;
    }
  | { ok: false };

/**
 * After a director save lands, a newer local edit may already be waiting.
 * Merge that edit onto the saved document from the in-flight write, so the
 * last click stays on screen and live scores from the save are kept.
 */
export function followDirectorSave(
  inFlight: TournamentEvent,
  saved: TournamentEvent,
  pending: TournamentEvent | null,
): FollowDirectorSaveResult {
  if (!pending) {
    return {
      ok: true,
      display: saved,
      pendingBase: null,
      pending: null,
    };
  }
  const merged = mergeDirectorSave(inFlight, pending, saved);
  if (!merged.ok) return { ok: false };
  return {
    ok: true,
    display: merged.event,
    pendingBase: saved,
    pending: merged.event,
  };
}
