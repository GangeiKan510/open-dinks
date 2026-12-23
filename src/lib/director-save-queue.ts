import type { TournamentEvent } from "@/engine/tournament";

/**
 * After a director save lands, a newer local edit may already be waiting.
 * Keep that edit on screen and merge it from the document that just saved.
 */
export function followDirectorSave(
  saved: TournamentEvent,
  pending: TournamentEvent | null,
): {
  display: TournamentEvent;
  pendingBase: TournamentEvent | null;
} {
  if (!pending) {
    return { display: saved, pendingBase: null };
  }
  return { display: pending, pendingBase: saved };
}
