import { describe, expect, it } from "vitest";
import {
  addTeam,
  commitCategory,
  createTournament,
  createTournamentEvent,
  generateGroups,
  renameTeam,
  reportMatchScore,
  setCategoryFormat,
  setDrawSettings,
  swapMatches,
  type TournamentEvent,
  type TournamentMatch,
} from "@/engine/tournament";
import { mergeDirectorSave } from "@/lib/director-merge";
import { followDirectorSave } from "@/lib/director-save-queue";

function setupEvent(format: "doubles" | "singles" = "singles") {
  const category = {
    ...createTournament({ division: "Smoke Test Category" }),
    format,
  };
  return {
    ...createTournamentEvent({ name: "LGU Mayor's Cup" }),
    categories: [category],
    activeCategoryId: category.id,
  };
}

function liveScore(
  match: TournamentMatch,
  scoreA: number,
  scoreB: number,
): TournamentMatch {
  return {
    ...match,
    live: {
      gameIndex: 0,
      scoreA,
      scoreB,
      serving: "a",
      server: 1,
      past: [],
      firstServerA: 0,
      firstServerB: 0,
      umpireName: "Kai",
      umpireId: "phone-1",
    },
  };
}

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

function withLiveScore(event: TournamentEvent, scoreA = 8): TournamentEvent {
  const match = event.categories[0]!.matches[0]!;
  return {
    ...event,
    categories: event.categories.map((category, index) =>
      index === 0
        ? {
            ...category,
            matches: category.matches.map((item) =>
              item.id === match.id ? liveScore(item, scoreA, 3) : item,
            ),
          }
        : category,
    ),
  };
}

describe("followDirectorSave", () => {
  it("shows the saved tournament when nothing newer is waiting", () => {
    const saved = setupEvent("doubles");
    expect(followDirectorSave(saved, saved, null)).toEqual({
      ok: true,
      display: saved,
      pendingBase: null,
      pending: null,
    });
  });

  it("keeps a newer setup edit on screen and rebases it onto the save that landed", () => {
    const base = setupEvent("doubles");
    const inFlight = commitCategory(
      base,
      base.activeCategoryId,
      setCategoryFormat(base.categories[0]!, "singles"),
    );
    const pending = base;

    const follow = followDirectorSave(inFlight, inFlight, pending);
    expect(follow.ok).toBe(true);
    if (!follow.ok) return;
    expect(follow.display.categories[0]!.format).toBe("doubles");
    expect(follow.pendingBase).toEqual(inFlight);
    expect(follow.pending?.categories[0]!.format).toBe("doubles");
  });

  it("keeps an umpire score that landed while a newer desk edit was waiting", () => {
    const base = drawnEvent();
    const team = base.categories[0]!.teams[0]!;
    const inFlight = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
    );
    const saved = withLiveScore(inFlight);
    const pending = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Lim", "Bea Ong"),
    );

    const follow = followDirectorSave(inFlight, saved, pending);
    expect(follow.ok).toBe(true);
    if (!follow.ok) return;
    expect(follow.display.categories[0]!.teams[0]!.name).toBe(
      "Ada Lim / Bea Ong",
    );
    expect(follow.display.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
    expect(follow.pending?.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("keeps a desk score entered while the previous save was in flight", () => {
    const base = drawnEvent();
    const reported = base.categories[0]!.matches[1]!;
    const saved = withLiveScore(base);
    const pending = commitCategory(
      base,
      base.activeCategoryId,
      reportMatchScore(base.categories[0]!, reported.id, [{ a: 11, b: 5 }]),
    );

    const follow = followDirectorSave(base, saved, pending);
    expect(follow.ok).toBe(true);
    if (!follow.ok) return;
    expect(
      follow.display.categories[0]!.matches.find(
        (match) => match.id === reported.id,
      )?.status,
    ).toBe("reported");
    expect(follow.display.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("keeps an umpire score on a match the desk swapped during the save", () => {
    const base = drawnEvent();
    const swappable = base.categories[0]!.matches.filter(
      (match) => match.status === "unreported",
    );
    expect(swappable.length).toBeGreaterThanOrEqual(2);
    const pending = commitCategory(
      base,
      base.activeCategoryId,
      swapMatches(base.categories[0]!, swappable[0]!.id, swappable[1]!.id),
    );
    const saved = withLiveScore(base);

    const follow = followDirectorSave(base, saved, pending);
    expect(follow.ok).toBe(true);
    if (!follow.ok) return;
    expect(follow.display.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
    expect(
      follow.display.categories[0]!.matches.find(
        (match) => match.id === swappable[0]!.id,
      )?.queueOrder,
    ).toBe(swappable[1]!.queueOrder);
  });

  it("keeps another device play-to change the waiting edit did not touch", () => {
    const base = setupEvent("singles");
    const inFlight = commitCategory(
      base,
      base.activeCategoryId,
      setDrawSettings(base.categories[0]!, { knockoutFill: "wildcard" }),
    );
    const saved = commitCategory(
      inFlight,
      inFlight.activeCategoryId,
      setDrawSettings(inFlight.categories[0]!, { pointsToQuarters: 15 }),
    );
    const pending = commitCategory(
      inFlight,
      inFlight.activeCategoryId,
      setDrawSettings(inFlight.categories[0]!, { knockoutFill: "bye" }),
    );

    const follow = followDirectorSave(inFlight, saved, pending);
    expect(follow.ok).toBe(true);
    if (!follow.ok) return;
    expect(follow.display.categories[0]!.knockoutFill).toBe("bye");
    expect(follow.display.categories[0]!.pointsToQuarters).toBe(15);
  });
});

describe("setup merge after an in-flight save", () => {
  it("drops a revert when the queued save still uses the original base", () => {
    const original = setupEvent("singles");
    const withWild = commitCategory(
      original,
      original.activeCategoryId,
      setDrawSettings(original.categories[0]!, { knockoutFill: "wildcard" }),
    );
    const reverted = commitCategory(
      withWild,
      withWild.activeCategoryId,
      setDrawSettings(withWild.categories[0]!, { knockoutFill: "bye" }),
    );

    const merged = mergeDirectorSave(original, reverted, withWild);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.knockoutFill).toBe("wildcard");
  });

  it("keeps the latest format click when the base is the save that just landed", () => {
    const saved = setupEvent("doubles");
    const local = commitCategory(
      saved,
      saved.activeCategoryId,
      setCategoryFormat(saved.categories[0]!, "singles"),
    );

    const merged = mergeDirectorSave(saved, local, saved);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.format).toBe("singles");
  });

  it("keeps the latest open-spot click when the base is the save that just landed", () => {
    const saved = setupEvent("singles");
    const withWild = commitCategory(
      saved,
      saved.activeCategoryId,
      setDrawSettings(saved.categories[0]!, { knockoutFill: "wildcard" }),
    );
    const local = commitCategory(
      withWild,
      withWild.activeCategoryId,
      setDrawSettings(withWild.categories[0]!, { knockoutFill: "bye" }),
    );

    const merged = mergeDirectorSave(withWild, local, withWild);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.knockoutFill).toBe("bye");
  });

  it("drops a live score when a stale pending document is merged from the saved row", () => {
    const base = drawnEvent();
    const team = base.categories[0]!.teams[0]!;
    const saved = withLiveScore(
      commitCategory(
        base,
        base.activeCategoryId,
        renameTeam(base.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
      ),
    );
    const stalePending = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Lim", "Bea Ong"),
    );

    const merged = mergeDirectorSave(saved, stalePending, saved);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(
      merged.event.categories[0]!.matches[0]!.live?.scoreA,
    ).toBeUndefined();
  });
});
