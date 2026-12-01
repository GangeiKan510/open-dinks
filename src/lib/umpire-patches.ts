import type { TournamentEvent, TournamentMatch } from "@/engine/tournament";

/** Fields an umpire save may change on a match. Anything else stays on the server. */
const MATCH_PATCH_KEYS = [
  "stage",
  "groupId",
  "round",
  "slot",
  "number",
  "courtNumber",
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

export type MatchPatchKey = (typeof MATCH_PATCH_KEYS)[number];

export interface MatchFieldPatch {
  categoryId: string;
  matchId: string;
  /** Keys this phone changed. Omitted keys stay as already saved. */
  set: Partial<Record<MatchPatchKey, unknown>>;
  /** Present when this action created the match. */
  insert?: TournamentMatch;
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

/**
 * Changes between two copies of the event. A court only sends the keys it
 * changed, so another court's score is not part of the write.
 */
export function matchFieldPatches(
  before: TournamentEvent,
  after: TournamentEvent,
): MatchFieldPatch[] {
  const patches: MatchFieldPatch[] = [];
  for (const category of after.categories) {
    const previous = before.categories.find((item) => item.id === category.id);
    const previousMatches = new Map(
      (previous?.matches ?? []).map((match) => [match.id, match]),
    );
    for (const match of category.matches) {
      const prior = previousMatches.get(match.id);
      if (!prior) {
        patches.push({
          categoryId: category.id,
          matchId: match.id,
          set: {},
          insert: match,
        });
        continue;
      }
      const set: Partial<Record<MatchPatchKey, unknown>> = {};
      for (const key of MATCH_PATCH_KEYS) {
        const nextValue = match[key] ?? null;
        if (!sameJson(prior[key] ?? null, nextValue)) {
          set[key] = nextValue;
        }
      }
      if (Object.keys(set).length > 0) {
        patches.push({ categoryId: category.id, matchId: match.id, set });
      }
    }
  }
  return patches;
}

/**
 * Puts match patches onto a tournament document. Used to keep taps that
 * happened during a save when the server document comes back.
 */
export function applyMatchFieldPatches(
  event: TournamentEvent,
  patches: MatchFieldPatch[],
): TournamentEvent {
  if (patches.length === 0) return event;
  return {
    ...event,
    categories: event.categories.map((category) => {
      const own = patches.filter((patch) => patch.categoryId === category.id);
      if (own.length === 0) return category;
      let matches = category.matches;
      for (const patch of own) {
        const index = matches.findIndex((match) => match.id === patch.matchId);
        if (patch.insert && index === -1) {
          matches = [...matches, patch.insert];
          continue;
        }
        if (index === -1) continue;
        const set = patch.set;
        matches = matches.map((match, matchIndex) => {
          if (matchIndex !== index) return match;
          const next: TournamentMatch = { ...match };
          for (const key of MATCH_PATCH_KEYS) {
            if (!Object.prototype.hasOwnProperty.call(set, key)) continue;
            const value = set[key] ?? null;
            (next as unknown as Record<MatchPatchKey, unknown>)[key] = value;
          }
          return next;
        });
      }
      return matches === category.matches ? category : { ...category, matches };
    }),
  };
}

/**
 * A save response is the document from when that save started. Taps made
 * while it was in flight stay on screen, rebased onto that document so the
 * next write does not put another court's score back.
 */
export function reconcileUmpireSave(input: {
  server: TournamentEvent;
  sent: TournamentEvent;
  local: TournamentEvent;
}): { saved: TournamentEvent; showing: TournamentEvent } {
  const unsaved = matchFieldPatches(input.sent, input.local);
  if (unsaved.length === 0) {
    return { saved: input.server, showing: input.server };
  }
  return {
    saved: input.server,
    showing: applyMatchFieldPatches(input.server, unsaved),
  };
}

/** True when `candidate` is a later tournament write than `current`. */
export function isNewerTimestamp(candidate: string, current: string): boolean {
  const next = Date.parse(candidate);
  const previous = Date.parse(current);
  if (Number.isNaN(next)) return false;
  if (Number.isNaN(previous)) return true;
  return next > previous;
}

/**
 * Live rally ticks only. These can be coalesced before write so the board
 * still updates quickly without a full-document broadcast on every point.
 */
export function isLiveScoreOnlyPatches(patches: MatchFieldPatch[]): boolean {
  if (patches.length === 0) return false;
  return patches.every((patch) => {
    if (patch.insert) return false;
    const keys = Object.keys(patch.set);
    return keys.length === 1 && keys[0] === "live";
  });
}
