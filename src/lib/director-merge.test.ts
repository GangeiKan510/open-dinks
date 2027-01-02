import { describe, expect, it } from "vitest";
import {
  addCategory,
  addClub,
  addTeam,
  assignTeamClub,
  commitCategory,
  createTournament,
  createTournamentEvent,
  generateBracket,
  generateGroups,
  removeCategory,
  renameTeam,
  reportMatchScore,
  setCategoryCourts,
  setDrawSettings,
  setTimeoutSettings,
  swapMatches,
  undoUnscoredDraw,
  type TournamentEvent,
  type TournamentMatch,
} from "@/engine/tournament";
import { mergeDirectorSave } from "./director-merge";
import {
  tournamentEventFromDocument,
  tournamentEventToJson,
} from "./tournament-document";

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

function drawnCategory(division: string) {
  let state = createTournament({ division });
  state = addTeam(state, "Ada", "Bea");
  state = addTeam(state, "Cara", "Dia");
  state = addTeam(state, "Eve", "Fay");
  state = addTeam(state, "Gia", "Hope");
  return generateGroups(state);
}

function drawnEvent(): TournamentEvent {
  const state = drawnCategory("Open");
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

function twoCategoryEvent(): TournamentEvent {
  const open = drawnCategory("Open");
  let setup = createTournament({ division: "Novice" });
  setup = { ...setup, id: "category-2", name: open.name };
  setup = addTeam(setup, "Ivy", "Jade");
  setup = addTeam(setup, "Kim", "Lou");
  return {
    ...createTournamentEvent({ division: "Open" }),
    name: open.name,
    categories: [open, setup],
    activeCategoryId: open.id,
  };
}

describe("mergeDirectorSave", () => {
  it("keeps a newer live score when a team is renamed", () => {
    const base = drawnEvent();
    const team = base.categories[0]!.teams[0]!;
    const local = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
    );
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.teams[0]!.name).toBe(
      "Ada Cruz / Bea Santos",
    );
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("keeps an umpire rally when the desk reports a different match", () => {
    const base = drawnEvent();
    const reported = base.categories[0]!.matches[1]!;
    const local = commitCategory(
      base,
      base.activeCategoryId,
      reportMatchScore(base.categories[0]!, reported.id, [{ a: 11, b: 5 }]),
    );
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(
      merged.event.categories[0]!.matches.find(
        (match) => match.id === reported.id,
      )?.status,
    ).toBe("reported");
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("keeps live scores when two waiting matches are swapped", () => {
    const base = drawnEvent();
    const swappable = base.categories[0]!.matches.filter(
      (match) => match.status === "unreported",
    );
    expect(swappable.length).toBeGreaterThanOrEqual(2);
    const local = commitCategory(
      base,
      base.activeCategoryId,
      swapMatches(base.categories[0]!, swappable[0]!.id, swappable[1]!.id),
    );
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
    expect(
      merged.event.categories[0]!.matches.find(
        (match) => match.id === swappable[0]!.id,
      )?.queueOrder,
    ).toBe(swappable[1]!.queueOrder);
  });

  it("adds a setup team without dropping a live score in another category", () => {
    const base = twoCategoryEvent();
    const setup = base.categories[1]!;
    const local = commitCategory(base, setup.id, addTeam(setup, "Mia", "Ned"));
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(
      merged.event.categories[1]!.teams.map((team) => team.name),
    ).toContain("Mia / Ned");
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("adds a category without dropping a live score", () => {
    const base = drawnEvent();
    const local = addCategory(base, "Novice");
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(
      merged.event.categories.map((category) => category.division),
    ).toEqual(["Open", "Novice"]);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("refuses to remove a category that picked up a live score", () => {
    const base = twoCategoryEvent();
    const local = removeCategory(base, base.categories[0]!.id);
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(false);
  });

  it("removes an idle setup category without dropping a live score", () => {
    const base = twoCategoryEvent();
    const local = removeCategory(base, base.categories[1]!.id);
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories).toHaveLength(1);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("builds a setup draw without dropping a live score in another category", () => {
    const base = twoCategoryEvent();
    let setup = base.categories[1]!;
    setup = addTeam(setup, "Mia", "Ned");
    setup = addTeam(setup, "Ora", "Pia");
    const ready: TournamentEvent = {
      ...base,
      categories: [base.categories[0]!, setup],
    };
    const local = commitCategory(ready, setup.id, generateGroups(setup));
    const latest = withLiveScore(ready);

    const merged = mergeDirectorSave(ready, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[1]!.phase).toBe("groups");
    expect(merged.event.categories[1]!.matches.length).toBeGreaterThan(0);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("refuses to build the final from stale group scores", () => {
    let state = drawnCategory("Open");
    for (const match of state.matches) {
      state = reportMatchScore(state, match.id, [{ a: 11, b: 4 }]);
    }
    const base: TournamentEvent = {
      ...createTournamentEvent({ division: "Open" }),
      categories: [state],
      activeCategoryId: state.id,
    };
    const local = commitCategory(base, state.id, generateBracket(state));
    const first = base.categories[0]!.matches[0]!;
    const latest: TournamentEvent = {
      ...base,
      categories: [
        {
          ...base.categories[0]!,
          matches: base.categories[0]!.matches.map((match) =>
            match.id === first.id
              ? { ...match, games: [{ a: 11, b: 9 }] }
              : match,
          ),
        },
      ],
    };

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(false);
  });

  it("changes category courts without dropping a live score", () => {
    const base = drawnEvent();
    const local = commitCategory(
      base,
      base.activeCategoryId,
      setCategoryCourts(base.categories[0]!, [1, 2]),
    );
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.courtNumbers).toEqual([1, 2]);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("merges two team renames on different teams", () => {
    const base = drawnEvent();
    const first = base.categories[0]!.teams[0]!;
    const second = base.categories[0]!.teams[1]!;
    const local = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, first.id, "Ada Cruz", "Bea Santos"),
    );
    const latest = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, second.id, "Cara Cruz", "Dia Santos"),
    );

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.teams[0]!.name).toBe(
      "Ada Cruz / Bea Santos",
    );
    expect(merged.event.categories[0]!.teams[1]!.name).toBe(
      "Cara Cruz / Dia Santos",
    );
  });

  it("conflicts when two devices rename the same team differently", () => {
    const base = drawnEvent();
    const team = base.categories[0]!.teams[0]!;
    const local = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Cruz", "Bea Santos"),
    );
    const latest = commitCategory(
      base,
      base.activeCategoryId,
      renameTeam(base.categories[0]!, team.id, "Ada Lim", "Bea Ong"),
    );

    expect(mergeDirectorSave(base, local, latest).ok).toBe(false);
  });

  it("keeps a live score when play-to points change", () => {
    const base = drawnEvent();
    const local = commitCategory(
      base,
      base.activeCategoryId,
      setDrawSettings(base.categories[0]!, { pointsToQuarters: 15 }),
    );
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.pointsToQuarters).toBe(15);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("assigns a club without dropping a live score", () => {
    const withClubs = addClub(drawnEvent(), "North");
    const team = withClubs.categories[0]!.teams[0]!;
    const local = commitCategory(
      withClubs,
      withClubs.activeCategoryId,
      assignTeamClub(
        withClubs.categories[0]!,
        team.id,
        "North",
        withClubs.clubs,
      ),
    );
    const latest = withLiveScore(withClubs);

    const merged = mergeDirectorSave(withClubs, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.teams[0]!.club).toBe("North");
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });

  it("undoes a just-built draw after jsonb reorders document keys", () => {
    const setup = fromJsonb(setupEvent());
    const built = commitCategory(
      setup,
      setup.activeCategoryId,
      generateGroups(setup.categories[0]!),
    );
    const latest = fromJsonb(built);
    const local = commitCategory(
      built,
      built.activeCategoryId,
      undoUnscoredDraw(built.categories[0]!),
    );

    const merged = mergeDirectorSave(built, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.phase).toBe("setup");
    expect(merged.event.categories[0]!.matches).toEqual([]);
  });

  it("still refuses to undo after jsonb reorder when a score landed", () => {
    const setup = fromJsonb(setupEvent());
    const built = commitCategory(
      setup,
      setup.activeCategoryId,
      generateGroups(setup.categories[0]!),
    );
    const latest = fromJsonb(withLiveScore(built));
    const local = commitCategory(
      built,
      built.activeCategoryId,
      undoUnscoredDraw(built.categories[0]!),
    );

    expect(mergeDirectorSave(built, local, latest).ok).toBe(false);
  });

  it("keeps a live score when the desk changes a timeout length", () => {
    const base = drawnEvent();
    const local = setTimeoutSettings(base, { medicalTimeoutSeconds: 600 });
    const latest = withLiveScore(base);

    const merged = mergeDirectorSave(base, local, latest);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.medicalTimeoutSeconds).toBe(600);
    expect(merged.event.categories[0]!.matches[0]!.live?.scoreA).toBe(8);
  });
});

function setupEvent(): TournamentEvent {
  let state = createTournament({ division: "Open" });
  state = addTeam(state, "Ada", "Bea");
  state = addTeam(state, "Cara", "Dia");
  state = addTeam(state, "Eve", "Fay");
  state = addTeam(state, "Gia", "Hope");
  return {
    ...createTournamentEvent({ division: "Open" }),
    categories: [state],
    activeCategoryId: state.id,
  };
}

/** Postgres jsonb does not keep insertion order; PostgREST returns sorted keys. */
function jsonbOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(jsonbOrder);
  if (!value || typeof value !== "object") return value;
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([left], [right]) =>
      left.length - right.length || left.localeCompare(right),
  );
  return Object.fromEntries(
    entries.map(([key, nested]) => [key, jsonbOrder(nested)]),
  );
}

function fromJsonb(event: TournamentEvent): TournamentEvent {
  const loaded = tournamentEventFromDocument(
    jsonbOrder(tournamentEventToJson(event)),
  );
  if (!loaded) throw new Error("jsonb load failed");
  return loaded;
}
