import type {
  TournamentEvent,
  TournamentMatch,
  TournamentState,
} from "@/engine/tournament";
import { mergeDirectorSave } from "@/lib/director-merge";

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function carryUnchangedMatches(
  base: TournamentState,
  pending: TournamentState,
  saved: TournamentState,
): TournamentMatch[] {
  const baseById = new Map(base.matches.map((match) => [match.id, match]));
  const savedById = new Map(saved.matches.map((match) => [match.id, match]));
  return pending.matches.map((pendingMatch) => {
    const baseMatch = baseById.get(pendingMatch.id);
    const savedMatch = savedById.get(pendingMatch.id);
    if (!baseMatch || !savedMatch) return pendingMatch;
    return sameJson(pendingMatch, baseMatch) ? savedMatch : pendingMatch;
  });
}

function rebasePendingOntoSaved(
  base: TournamentEvent,
  pending: TournamentEvent,
  saved: TournamentEvent,
): TournamentEvent {
  const baseById = new Map(
    base.categories.map((category) => [category.id, category]),
  );
  const savedById = new Map(
    saved.categories.map((category) => [category.id, category]),
  );
  return {
    ...pending,
    categories: pending.categories.map((pendingCategory) => {
      const baseCategory = baseById.get(pendingCategory.id);
      const savedCategory = savedById.get(pendingCategory.id);
      if (!baseCategory || !savedCategory) return pendingCategory;
      const drawUnchanged =
        sameJson(pendingCategory.phase, baseCategory.phase) &&
        sameJson(pendingCategory.groups, baseCategory.groups) &&
        sameJson(
          pendingCategory.matches.map((match) => match.id),
          baseCategory.matches.map((match) => match.id),
        );
      if (!drawUnchanged) return pendingCategory;
      return {
        ...pendingCategory,
        matches: carryUnchangedMatches(
          baseCategory,
          pendingCategory,
          savedCategory,
        ),
      };
    }),
  };
}

/**
 * After a director save lands, a newer local edit may already be waiting.
 * Keep that edit on screen, copy in any live scores the save picked up, and
 * merge the next write from the document that just saved.
 */
export function followDirectorSave(
  base: TournamentEvent,
  saved: TournamentEvent,
  pending: TournamentEvent | null,
): {
  display: TournamentEvent;
  pendingBase: TournamentEvent | null;
  pending: TournamentEvent | null;
} {
  if (!pending) {
    return { display: saved, pendingBase: null, pending: null };
  }
  const rebased = rebasePendingOntoSaved(base, pending, saved);
  const merged = mergeDirectorSave(saved, rebased, saved);
  const next = merged.ok ? merged.event : rebased;
  return { display: next, pendingBase: saved, pending: next };
}
