import { usedCategoryCount, type TournamentEvent } from "@/engine/tournament";
import { MINI_CATEGORY_CAP } from "@/lib/entitlements";

export type MiniPassRow = {
  source?: string | null;
  tier?: string | null;
};

/** True when the club has passes and every one of them is a mini day. */
export function miniOnlyPasses(passes: readonly MiniPassRow[]): boolean {
  return (
    passes.length > 0 &&
    passes.every((pass) => pass.source !== "club" && pass.tier === "mini")
  );
}

export function miniUpgradeCentavos(
  dateCount: number,
  majorPhp: number,
  miniPhp: number,
): number | null {
  if (
    !Number.isInteger(dateCount) ||
    dateCount < 1 ||
    !Number.isInteger(majorPhp) ||
    !Number.isInteger(miniPhp) ||
    majorPhp <= miniPhp
  ) {
    return null;
  }
  return (majorPhp - miniPhp) * dateCount * 100;
}

function categoryLocked(category: TournamentEvent["categories"][number]) {
  return category.teams.length > 0 || category.phase !== "setup";
}

/**
 * Why a mini-only save is refused. Null means the save can go ahead.
 * Used ids from the previous document stay, even if a category was deleted.
 */
export function miniSaveIssue(
  previous: TournamentEvent,
  next: TournamentEvent,
): string | null {
  const used = new Set([
    ...(previous.usedCategoryIds ?? []),
    ...previous.categories.map((category) => category.id),
    ...(next.usedCategoryIds ?? []),
    ...next.categories.map((category) => category.id),
  ]);
  if (
    used.size > MINI_CATEGORY_CAP ||
    usedCategoryCount(next) > MINI_CATEGORY_CAP
  ) {
    return "A mini tournament can use 6 categories. Upgrade to a tournament day to add another.";
  }

  for (const category of previous.categories) {
    const after = next.categories.find((item) => item.id === category.id);
    if (!after) {
      if (categoryLocked(category)) {
        return "Remove a mini category only before it has teams or a draw.";
      }
      continue;
    }
    if (category.phase !== "setup" && after.division !== category.division) {
      return "This category name is locked after the draw is built.";
    }
  }
  return null;
}
