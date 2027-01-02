import {
  assignEventCourts,
  type TournamentEvent,
  type TournamentMatch,
  type TournamentState,
  type TournamentTeam,
} from "@/engine/tournament";

export type DirectorMergeResult =
  { ok: true; event: TournamentEvent } | { ok: false };

const MATCH_KEYS = [
  "stage",
  "groupId",
  "round",
  "slot",
  "number",
  "queueOrder",
  "courtNumber",
  "parked",
  "teamAId",
  "teamBId",
  "games",
  "status",
  "nextMatchId",
  "nextSlot",
  "loserNextMatchId",
  "loserNextSlot",
  "placement",
  "live",
  "claim",
] as const satisfies readonly (keyof TournamentMatch)[];

const TEAM_KEYS = [
  "name",
  "players",
  "bracketIndex",
  "club",
] as const satisfies readonly (keyof TournamentTeam)[];

const CATEGORY_KEYS = [
  "name",
  "division",
  "courtCount",
  "courtNumbers",
  "gamesPerMatch",
  "pointsToQuarters",
  "pointsSemisFinal",
  "bracketCount",
  "teamsPerBracket",
  "advancePerGroup",
  "knockoutFill",
  "format",
  "phase",
] as const satisfies readonly (keyof TournamentState)[];

function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (!value || typeof value !== "object") return value ?? null;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, nested]) => nested !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return Object.fromEntries(
    entries.map(([key, nested]) => [key, canonicalJson(nested)]),
  );
}

function sameJson(left: unknown, right: unknown): boolean {
  return (
    JSON.stringify(canonicalJson(left ?? null)) ===
    JSON.stringify(canonicalJson(right ?? null))
  );
}

function pick3<T>(
  base: T,
  local: T,
  latest: T,
): { ok: true; value: T } | { ok: false } {
  if (sameJson(local, base)) return { ok: true, value: latest };
  if (sameJson(latest, base) || sameJson(latest, local)) {
    return { ok: true, value: local };
  }
  return { ok: false };
}

function byId<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

function drawIdentity(category: TournamentState) {
  return {
    phase: category.phase,
    groups: category.groups,
    matchIds: category.matches.map((match) => match.id),
  };
}

function mergeMatch(
  base: TournamentMatch,
  local: TournamentMatch,
  latest: TournamentMatch,
): TournamentMatch | null {
  const next: TournamentMatch = { ...latest };
  for (const key of MATCH_KEYS) {
    const picked = pick3(base[key], local[key], latest[key]);
    if (!picked.ok) return null;
    (next as unknown as Record<(typeof MATCH_KEYS)[number], unknown>)[key] =
      picked.value ?? null;
  }
  return next;
}

function mergeTeam(
  base: TournamentTeam,
  local: TournamentTeam,
  latest: TournamentTeam,
): TournamentTeam | null {
  const next: TournamentTeam = { ...latest };
  for (const key of TEAM_KEYS) {
    const picked = pick3(base[key], local[key], latest[key]);
    if (!picked.ok) return null;
    (next as unknown as Record<(typeof TEAM_KEYS)[number], unknown>)[key] =
      picked.value;
  }
  return next;
}

function mergeTeams(
  base: TournamentTeam[],
  local: TournamentTeam[],
  latest: TournamentTeam[],
): TournamentTeam[] | null {
  if (sameJson(local, base)) return latest;
  if (sameJson(latest, base) || sameJson(latest, local)) return local;

  const baseById = byId(base);
  const localById = byId(local);
  const latestById = byId(latest);
  const merged: TournamentTeam[] = [];

  for (const latestTeam of latest) {
    const baseTeam = baseById.get(latestTeam.id);
    const localTeam = localById.get(latestTeam.id);
    if (!baseTeam) {
      merged.push(latestTeam);
      continue;
    }
    if (!localTeam) {
      if (!sameJson(latestTeam, baseTeam)) return null;
      continue;
    }
    const next = mergeTeam(baseTeam, localTeam, latestTeam);
    if (!next) return null;
    merged.push(next);
  }

  for (const localTeam of local) {
    if (baseById.has(localTeam.id) || latestById.has(localTeam.id)) continue;
    if (
      merged.some(
        (team) => team.name.toLowerCase() === localTeam.name.toLowerCase(),
      )
    ) {
      return null;
    }
    merged.push(localTeam);
  }

  for (const baseTeam of base) {
    if (localById.has(baseTeam.id) || latestById.has(baseTeam.id)) continue;
    return null;
  }

  for (const localTeam of local) {
    if (!baseById.has(localTeam.id) || latestById.has(localTeam.id)) continue;
    if (!sameJson(localTeam, baseById.get(localTeam.id))) return null;
  }

  return merged;
}

function mergeMatches(
  base: TournamentState,
  local: TournamentState,
  latest: TournamentState,
): Pick<TournamentState, "phase" | "groups" | "matches"> | null {
  const baseDraw = drawIdentity(base);
  const localDraw = drawIdentity(local);
  const latestDraw = drawIdentity(latest);

  if (sameJson(localDraw, baseDraw) && sameJson(local.matches, base.matches)) {
    return {
      phase: latest.phase,
      groups: latest.groups,
      matches: latest.matches,
    };
  }

  if (!sameJson(localDraw, baseDraw)) {
    if (
      sameJson(latestDraw, baseDraw) &&
      sameJson(latest.matches, base.matches)
    ) {
      return {
        phase: local.phase,
        groups: local.groups,
        matches: local.matches,
      };
    }
    if (
      sameJson(localDraw, latestDraw) &&
      sameJson(local.matches, latest.matches)
    ) {
      return {
        phase: latest.phase,
        groups: latest.groups,
        matches: latest.matches,
      };
    }
    return null;
  }

  if (!sameJson(latestDraw, baseDraw) && !sameJson(latestDraw, localDraw)) {
    return null;
  }

  const latestById = byId(latest.matches);
  const matches: TournamentMatch[] = [];
  for (const baseMatch of base.matches) {
    const localMatch = local.matches.find((match) => match.id === baseMatch.id);
    const latestMatch = latestById.get(baseMatch.id);
    if (!localMatch || !latestMatch) return null;
    const next = mergeMatch(baseMatch, localMatch, latestMatch);
    if (!next) return null;
    matches.push(next);
  }
  return { phase: local.phase, groups: local.groups, matches };
}

function mergeCategory(
  base: TournamentState,
  local: TournamentState,
  latest: TournamentState,
): TournamentState | null {
  const next: TournamentState = { ...latest };
  for (const key of CATEGORY_KEYS) {
    const picked = pick3(base[key], local[key], latest[key]);
    if (!picked.ok) return null;
    (next as unknown as Record<(typeof CATEGORY_KEYS)[number], unknown>)[key] =
      picked.value;
  }

  const teams = mergeTeams(base.teams, local.teams, latest.teams);
  if (!teams) return null;
  const draw = mergeMatches(base, local, latest);
  if (!draw) return null;

  return {
    ...next,
    teams,
    phase: draw.phase,
    groups: draw.groups,
    matches: draw.matches,
  };
}

function mergeCategories(
  base: TournamentEvent,
  local: TournamentEvent,
  latest: TournamentEvent,
): TournamentState[] | null {
  const baseById = byId(base.categories);
  const localById = byId(local.categories);
  const latestById = byId(latest.categories);
  const merged: TournamentState[] = [];

  for (const latestCategory of latest.categories) {
    const baseCategory = baseById.get(latestCategory.id);
    const localCategory = localById.get(latestCategory.id);
    if (!baseCategory) {
      merged.push(latestCategory);
      continue;
    }
    if (!localCategory) {
      if (!sameJson(latestCategory, baseCategory)) return null;
      continue;
    }
    const next = mergeCategory(baseCategory, localCategory, latestCategory);
    if (!next) return null;
    merged.push(next);
  }

  for (const localCategory of local.categories) {
    if (baseById.has(localCategory.id) || latestById.has(localCategory.id)) {
      continue;
    }
    if (
      merged.some(
        (category) =>
          category.division.trim().toLowerCase() ===
          localCategory.division.trim().toLowerCase(),
      )
    ) {
      return null;
    }
    merged.push(localCategory);
  }

  for (const baseCategory of base.categories) {
    if (localById.has(baseCategory.id) || latestById.has(baseCategory.id)) {
      continue;
    }
    return null;
  }

  if (merged.length === 0) return null;
  return merged;
}

/**
 * Puts a director save onto the latest tournament row. Unrelated umpire
 * scores and other-device edits stay; overlapping edits conflict.
 */
export function mergeDirectorSave(
  base: TournamentEvent,
  local: TournamentEvent,
  latest: TournamentEvent,
): DirectorMergeResult {
  if (sameJson(latest, base) || sameJson(latest, local)) {
    return { ok: true, event: local };
  }
  if (sameJson(local, base)) {
    return { ok: true, event: latest };
  }

  const name = pick3(base.name, local.name, latest.name);
  const courtCount = pick3(
    base.courtCount,
    local.courtCount,
    latest.courtCount,
  );
  const activeCategoryId = pick3(
    base.activeCategoryId,
    local.activeCategoryId,
    latest.activeCategoryId,
  );
  const clubs = pick3(base.clubs, local.clubs, latest.clubs);
  const sponsors = pick3(base.sponsors, local.sponsors, latest.sponsors);
  const regularTimeoutSeconds = pick3(
    base.regularTimeoutSeconds,
    local.regularTimeoutSeconds,
    latest.regularTimeoutSeconds,
  );
  const medicalTimeoutSeconds = pick3(
    base.medicalTimeoutSeconds,
    local.medicalTimeoutSeconds,
    latest.medicalTimeoutSeconds,
  );
  if (
    !name.ok ||
    !courtCount.ok ||
    !activeCategoryId.ok ||
    !clubs.ok ||
    !sponsors.ok ||
    !regularTimeoutSeconds.ok ||
    !medicalTimeoutSeconds.ok
  ) {
    return { ok: false };
  }

  const categories = mergeCategories(base, local, latest);
  if (!categories) return { ok: false };

  const activeId = categories.some(
    (category) => category.id === activeCategoryId.value,
  )
    ? activeCategoryId.value
    : categories[0]!.id;

  return {
    ok: true,
    event: assignEventCourts({
      name: name.value,
      courtCount: courtCount.value,
      activeCategoryId: activeId,
      clubs: clubs.value,
      sponsors: sponsors.value,
      regularTimeoutSeconds: regularTimeoutSeconds.value,
      medicalTimeoutSeconds: medicalTimeoutSeconds.value,
      usedCategoryIds: [
        ...new Set([
          ...(base.usedCategoryIds ?? []),
          ...(local.usedCategoryIds ?? []),
          ...(latest.usedCategoryIds ?? []),
          ...categories.map((category) => category.id),
        ]),
      ],
      categories,
    }),
  };
}
