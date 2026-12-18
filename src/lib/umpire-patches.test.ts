import { describe, expect, it } from "vitest";
import {
  createTournament,
  createTournamentEvent,
  type TournamentEvent,
  type TournamentMatch,
} from "@/engine/tournament";
import {
  isLiveScoreOnlyPatches,
  isNewerTimestamp,
  matchFieldPatches,
  reconcileUmpireSave,
} from "./umpire-patches";

function match(
  id: string,
  liveScore: number,
  courtNumber: number,
): TournamentMatch {
  return {
    id,
    stage: "groups",
    groupId: "g1",
    round: 1,
    slot: 0,
    number: 1,
    queueOrder: 1,
    courtNumber,
    parked: false,
    teamAId: "a",
    teamBId: "b",
    games: [],
    status: "unreported",
    nextMatchId: null,
    nextSlot: null,
    live: {
      gameIndex: 0,
      scoreA: liveScore,
      scoreB: 0,
      serving: "a",
      server: 2,
      past: [],
      firstServerA: 0,
      firstServerB: 0,
      umpireName: null,
      umpireId: null,
    },
    claim: { umpireId: "ump-1", claimedAt: 1 },
  };
}

function event(matches: TournamentMatch[]): TournamentEvent {
  return {
    ...createTournamentEvent(),
    categories: [
      {
        ...createTournament(),
        id: "category-1",
        phase: "groups",
        matches,
      },
    ],
  };
}

describe("umpire match patches", () => {
  it("sends a point on one court without the other court's score", () => {
    const before = event([match("court-1", 5, 1), match("court-2", 3, 2)]);
    const after = event([match("court-1", 6, 1), match("court-2", 3, 2)]);

    expect(matchFieldPatches(before, after)).toEqual([
      {
        categoryId: "category-1",
        matchId: "court-1",
        set: {
          live: expect.objectContaining({ scoreA: 6 }),
        },
      },
    ]);
  });

  it("touches only the claim when a court hold refreshes", () => {
    const before = event([match("court-1", 5, 1), match("court-2", 3, 2)]);
    const held = match("court-1", 5, 1);
    held.claim = { umpireId: "ump-1", claimedAt: 20 };
    const after = event([held, match("court-2", 3, 2)]);

    expect(matchFieldPatches(before, after)).toEqual([
      {
        categoryId: "category-1",
        matchId: "court-1",
        set: { claim: { umpireId: "ump-1", claimedAt: 20 } },
      },
    ]);
  });

  it("moves a court number without rewriting that match's score", () => {
    const before = event([match("court-1", 5, 1), match("court-2", 3, 2)]);
    const moved = match("court-2", 3, 4);
    const after = event([match("court-1", 5, 1), moved]);

    const patches = matchFieldPatches(before, after);
    expect(patches).toEqual([
      {
        categoryId: "category-1",
        matchId: "court-2",
        set: { courtNumber: 4 },
      },
    ]);
    expect(patches[0]?.set.live).toBeUndefined();
    expect(patches[0]?.set.games).toBeUndefined();
  });

  it("prefers the later tournament write", () => {
    expect(
      isNewerTimestamp("2026-10-21T02:00:02.000Z", "2026-10-21T02:00:01.000Z"),
    ).toBe(true);
    expect(
      isNewerTimestamp("2026-10-21T02:00:01.000Z", "2026-10-21T02:00:02.000Z"),
    ).toBe(false);
  });

  it("keeps a point tapped during a save and leaves the other court alone", () => {
    const sent = event([match("court-1", 5, 1), match("court-2", 3, 2)]);
    const local = event([match("court-1", 6, 1), match("court-2", 3, 2)]);
    const server = event([match("court-1", 5, 1), match("court-2", 4, 2)]);

    const reconciled = reconcileUmpireSave({ server, sent, local });

    expect(reconciled.saved).toBe(server);
    expect(reconciled.showing.categories[0]?.matches[0]?.live?.scoreA).toBe(6);
    expect(reconciled.showing.categories[0]?.matches[1]?.live?.scoreA).toBe(4);
    expect(matchFieldPatches(reconciled.saved, reconciled.showing)).toEqual([
      {
        categoryId: "category-1",
        matchId: "court-1",
        set: {
          live: expect.objectContaining({ scoreA: 6 }),
        },
      },
    ]);
  });

  it("shows the server document when nothing was tapped during the save", () => {
    const sent = event([match("court-1", 5, 1), match("court-2", 3, 2)]);
    const server = event([match("court-1", 5, 1), match("court-2", 4, 2)]);

    const reconciled = reconcileUmpireSave({
      server,
      sent,
      local: sent,
    });

    expect(reconciled.showing).toBe(server);
    expect(reconciled.saved).toBe(server);
  });

  it("marks rally ticks as live-only and finished games as not", () => {
    const before = event([match("court-1", 5, 1)]);
    const afterPoint = event([match("court-1", 6, 1)]);
    const livePatches = matchFieldPatches(before, afterPoint);
    expect(isLiveScoreOnlyPatches(livePatches)).toBe(true);

    const finished = match("court-1", 11, 1);
    finished.games = [{ a: 11, b: 5 }];
    finished.status = "reported";
    finished.live = undefined;
    const afterGame = event([finished]);
    const gamePatches = matchFieldPatches(before, afterGame);
    expect(isLiveScoreOnlyPatches(gamePatches)).toBe(false);
  });
});
