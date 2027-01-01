import type {
  TournamentEvent,
  TournamentState,
  TournamentTeam,
} from "@/engine/tournament";

export interface DirectorTeamPatch {
  id: string;
  name: string;
  players: TournamentTeam["players"];
  club: string | null;
}

export interface DirectorCategoryPatch {
  id: string;
  name?: string;
  division?: string;
  pointsToQuarters?: number;
  pointsSemisFinal?: number;
  teams?: DirectorTeamPatch[];
}

/** Desk fields that can change without touching a live score. */
export interface DirectorDeskPatch {
  name?: string;
  activeCategoryId?: string;
  clubs?: string[];
  sponsors?: TournamentEvent["sponsors"];
  regularTimeoutSeconds?: number;
  medicalTimeoutSeconds?: number;
  categories?: DirectorCategoryPatch[];
}

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function deskTeam(team: TournamentTeam): TournamentTeam {
  return {
    ...team,
    name: "",
    players: team.players.length === 1 ? [""] : ["", ""],
    club: null,
  };
}

function deskCategory(category: TournamentState): TournamentState {
  return {
    ...category,
    name: "",
    division: "",
    pointsToQuarters: 0,
    pointsSemisFinal: 0,
    teams: category.teams.map(deskTeam),
  };
}

/** Event with desk-only labels cleared so scores and draw shape can be compared. */
export function withoutDirectorDeskFields(
  event: TournamentEvent,
): TournamentEvent {
  return {
    ...event,
    name: "",
    activeCategoryId: "",
    clubs: [],
    sponsors: [],
    regularTimeoutSeconds: 0,
    medicalTimeoutSeconds: 0,
    categories: event.categories.map(deskCategory),
  };
}

export function isDirectorDeskOnlyChange(
  before: TournamentEvent,
  after: TournamentEvent,
): boolean {
  return sameJson(
    withoutDirectorDeskFields(before),
    withoutDirectorDeskFields(after),
  );
}

function teamPatch(
  before: TournamentTeam,
  after: TournamentTeam,
): DirectorTeamPatch | null {
  if (
    before.name === after.name &&
    sameJson(before.players, after.players) &&
    before.club === after.club
  ) {
    return null;
  }
  return {
    id: after.id,
    name: after.name,
    players: after.players,
    club: after.club,
  };
}

/** Changed desk fields only. Call after `isDirectorDeskOnlyChange`. */
export function directorDeskPatch(
  before: TournamentEvent,
  after: TournamentEvent,
): DirectorDeskPatch {
  const patch: DirectorDeskPatch = {};
  if (before.name !== after.name) patch.name = after.name;
  if (before.activeCategoryId !== after.activeCategoryId) {
    patch.activeCategoryId = after.activeCategoryId;
  }
  if (!sameJson(before.clubs, after.clubs)) patch.clubs = after.clubs;
  if (!sameJson(before.sponsors, after.sponsors)) {
    patch.sponsors = after.sponsors;
  }
  if (before.regularTimeoutSeconds !== after.regularTimeoutSeconds) {
    patch.regularTimeoutSeconds = after.regularTimeoutSeconds;
  }
  if (before.medicalTimeoutSeconds !== after.medicalTimeoutSeconds) {
    patch.medicalTimeoutSeconds = after.medicalTimeoutSeconds;
  }

  const categories: DirectorCategoryPatch[] = [];
  for (const category of after.categories) {
    const previous = before.categories.find((item) => item.id === category.id);
    if (!previous) continue;
    const next: DirectorCategoryPatch = { id: category.id };
    if (previous.name !== category.name) next.name = category.name;
    if (previous.division !== category.division) {
      next.division = category.division;
    }
    if (previous.pointsToQuarters !== category.pointsToQuarters) {
      next.pointsToQuarters = category.pointsToQuarters;
    }
    if (previous.pointsSemisFinal !== category.pointsSemisFinal) {
      next.pointsSemisFinal = category.pointsSemisFinal;
    }
    const teams = category.teams
      .map((team) => {
        const prior = previous.teams.find((item) => item.id === team.id);
        return prior ? teamPatch(prior, team) : null;
      })
      .filter((team): team is DirectorTeamPatch => team != null);
    if (teams.length > 0) next.teams = teams;
    if (Object.keys(next).length > 1) categories.push(next);
  }
  if (categories.length > 0) patch.categories = categories;
  return patch;
}

export function isEmptyDirectorDeskPatch(patch: DirectorDeskPatch): boolean {
  return Object.keys(patch).length === 0;
}

/** Puts desk fields onto the latest saved event and leaves scores alone. */
export function applyDirectorDeskPatch(
  event: TournamentEvent,
  patch: DirectorDeskPatch,
): TournamentEvent {
  const categories = event.categories.map((category) => {
    const next = patch.categories?.find((item) => item.id === category.id);
    if (!next) return category;
    const teams = category.teams.map((team) => {
      const renamed = next.teams?.find((item) => item.id === team.id);
      if (!renamed) return team;
      return {
        ...team,
        name: renamed.name,
        players: renamed.players,
        club: renamed.club,
      };
    });
    if (
      next.teams?.some(
        (team) => !category.teams.some((item) => item.id === team.id),
      )
    ) {
      throw new Error("That team is not in the draw.");
    }
    return {
      ...category,
      name: next.name ?? category.name,
      division: next.division ?? category.division,
      pointsToQuarters: next.pointsToQuarters ?? category.pointsToQuarters,
      pointsSemisFinal: next.pointsSemisFinal ?? category.pointsSemisFinal,
      teams,
    };
  });
  if (
    patch.categories?.some(
      (category) => !event.categories.some((item) => item.id === category.id),
    )
  ) {
    throw new Error("That category is not in this tournament.");
  }
  return {
    ...event,
    name: patch.name ?? event.name,
    activeCategoryId: patch.activeCategoryId ?? event.activeCategoryId,
    clubs: patch.clubs ?? event.clubs,
    sponsors: patch.sponsors ?? event.sponsors,
    regularTimeoutSeconds:
      patch.regularTimeoutSeconds ?? event.regularTimeoutSeconds,
    medicalTimeoutSeconds:
      patch.medicalTimeoutSeconds ?? event.medicalTimeoutSeconds,
    categories,
  };
}
