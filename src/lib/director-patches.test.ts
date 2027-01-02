import { describe, expect, it } from "vitest";
import {
  addTeam,
  commitCategory,
  createTournament,
  createTournamentEvent,
  generateGroups,
  renameTeam,
  reportMatchScore,
  setDrawSettings,
  setTimeoutSettings,
  updateTournamentDetails,
  type TournamentEvent,
} from "@/engine/tournament";
import {
  applyDirectorDeskPatch,
  directorDeskPatch,
  isDirectorDeskOnlyChange,
} from "./director-patches";

function drawnEvent(): TournamentEvent {
  let state = createTournament({ division: "Open" });
  state = addTeam(state, "Ada", "Bea");
  state = addTeam(state, "Cara", "Dia");
  state = addTeam(state, "Eve", "Fay");
  state = addTeam(state, "Gia", "Hope");
  state = generateGroups(state);
  return {
    ...createTournamentEvent({ division: "Open" }),
    categories: [state],
    activeCategoryId: state.id,
  };
}

describe("director desk patches", () => {
  it("treats a live team rename as a desk-only change", () => {
    const before = drawnEvent();
    const team = before.categories[0]!.teams[0]!;
    const after = commitCategory(
      before,
      before.activeCategoryId,
      renameTeam(before.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
    );

    expect(isDirectorDeskOnlyChange(before, after)).toBe(true);
    expect(directorDeskPatch(before, after)).toEqual({
      categories: [
        {
          id: before.activeCategoryId,
          teams: [
            {
              id: team.id,
              name: "Ada Cruz / Bea Santos",
              players: ["Ada Cruz", "Bea Santos"],
              club: null,
            },
          ],
        },
      ],
    });
  });

  it("keeps a newer live score when the rename is applied to the latest event", () => {
    const before = drawnEvent();
    const team = before.categories[0]!.teams[0]!;
    const renamed = commitCategory(
      before,
      before.activeCategoryId,
      renameTeam(before.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
    );
    const match = before.categories[0]!.matches[0]!;
    const scored: TournamentEvent = {
      ...before,
      categories: [
        {
          ...before.categories[0]!,
          matches: before.categories[0]!.matches.map((item) =>
            item.id === match.id
              ? {
                  ...item,
                  live: {
                    gameIndex: 0,
                    scoreA: 8,
                    scoreB: 3,
                    serving: "a",
                    server: 1,
                    past: [],
                    firstServerA: 0,
                    firstServerB: 0,
                    umpireName: "Kai",
                    umpireId: "phone-1",
                  },
                }
              : item,
          ),
        },
      ],
    };

    const merged = applyDirectorDeskPatch(
      scored,
      directorDeskPatch(before, renamed),
    );
    expect(merged.categories[0]!.teams[0]!.name).toBe("Ada Cruz / Bea Santos");
    expect(merged.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
    expect(merged.categories[0]!.matches[0]!.live?.scoreB).toBe(3);
  });

  it("treats category name and play-to changes as desk-only", () => {
    const before = drawnEvent();
    const named = commitCategory(
      before,
      before.activeCategoryId,
      updateTournamentDetails(before.categories[0]!, {
        division: "Mixed 3.5",
      }),
    );
    const scored = commitCategory(
      named,
      named.activeCategoryId,
      setDrawSettings(named.categories[0]!, { pointsToQuarters: 15 }),
    );

    expect(isDirectorDeskOnlyChange(before, scored)).toBe(true);
    expect(directorDeskPatch(before, scored).categories?.[0]).toMatchObject({
      division: "Mixed 3.5",
      pointsToQuarters: 15,
    });
  });

  it("treats a timeout length change as a desk-only change", () => {
    const before = drawnEvent();
    const after = setTimeoutSettings(before, { regularTimeoutSeconds: 90 });

    expect(isDirectorDeskOnlyChange(before, after)).toBe(true);
    expect(directorDeskPatch(before, after)).toEqual({
      regularTimeoutSeconds: 90,
    });
    expect(
      applyDirectorDeskPatch(before, directorDeskPatch(before, after))
        .regularTimeoutSeconds,
    ).toBe(90);
  });

  it("does not treat a reported score as a desk-only change", () => {
    const before = drawnEvent();
    const match = before.categories[0]!.matches[0]!;
    const after = commitCategory(
      before,
      before.activeCategoryId,
      reportMatchScore(before.categories[0]!, match.id, [{ a: 11, b: 5 }]),
    );

    expect(isDirectorDeskOnlyChange(before, after)).toBe(false);
  });
});
