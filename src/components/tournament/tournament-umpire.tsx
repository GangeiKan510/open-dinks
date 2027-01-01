"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  cleanUmpireName,
  commitCategory,
  displayDivision,
  gameCallerName,
  matchClaimHeldByOther,
  pointsToWin,
  teamName,
  TournamentError,
  umpireChooseSide,
  umpireClaimMatch,
  umpireFinishGame,
  umpirePoint,
  umpireRoster,
  umpireReleaseMatch,
  umpireSetFirstServer,
  umpireSetGameUmpire,
  umpireSetServer,
  servingPlayerIndex,
  umpireSideout,
  umpireStartTimeout,
  umpireEndTimeout,
  umpireTouchClaim,
  umpireUndo,
  formatTimeoutClock,
  timeoutRemainingMs,
  timeoutSecondsFor,
  type TimeoutKind,
  type RallySide,
  type TournamentEvent,
  type TournamentMatch,
  type TournamentState,
} from "@/engine/tournament";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { saveUmpirePatches } from "@/lib/tournament-client";
import { tournamentEventFromDocument } from "@/lib/tournament-document";
import {
  isLiveScoreOnlyPatches,
  isNewerTimestamp,
  matchFieldPatches,
  reconcileUmpireSave,
  type MatchFieldPatch,
} from "@/lib/umpire-patches";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type CourtAssignment = {
  category: TournamentState;
  match: TournamentMatch;
};

const UMPIRE_ID_KEY = "opendinks.umpire-id";
const UMPIRE_NAME_KEY = "opendinks.umpire-name";
const CLAIM_HEARTBEAT_MS = 15_000;
/** Coalesce rally ticks; game finish / claim / sideout still flush immediately. */
const UMPIRE_LIVE_SAVE_DEBOUNCE_MS = 600;
let memoryUmpireId: string | null = null;

function clientUmpireId(): string {
  if (memoryUmpireId) return memoryUmpireId;
  try {
    const stored = sessionStorage.getItem(UMPIRE_ID_KEY);
    if (stored) {
      memoryUmpireId = stored;
      return stored;
    }
    memoryUmpireId = crypto.randomUUID();
    sessionStorage.setItem(UMPIRE_ID_KEY, memoryUmpireId);
    return memoryUmpireId;
  } catch {
    memoryUmpireId = crypto.randomUUID();
    return memoryUmpireId;
  }
}

function subscribeUmpireId() {
  return () => {};
}

function readSavedUmpireName(): string {
  try {
    return sessionStorage.getItem(UMPIRE_NAME_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function rememberUmpireName(name: string) {
  try {
    sessionStorage.setItem(UMPIRE_NAME_KEY, name);
  } catch {
    // Private mode can block storage. The game still stores the name.
  }
}

export function TournamentUmpire({
  tournamentId,
  umpireToken,
  initialEvent,
}: {
  tournamentId: string;
  umpireToken: string;
  initialEvent: TournamentEvent;
}) {
  const [event, setEvent] = useState(initialEvent);
  const eventRef = useRef(initialEvent);
  const savedRef = useRef(initialEvent);
  const pendingRef = useRef(0);
  const appliedAtRef = useRef("");
  const queueRef = useRef<
    Array<{ patches: MatchFieldPatch[]; sent: TournamentEvent }>
  >([]);
  const savingRef = useRef(false);
  const drainRef = useRef<() => Promise<void>>(async () => {});
  const liveSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteRef = useRef<{
    event: TournamentEvent;
    updatedAt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [court, setCourt] = useState<number | null>(null);
  const [pickerCategoryId, setPickerCategoryId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const umpireId = useSyncExternalStore(
    subscribeUmpireId,
    clientUmpireId,
    () => "",
  );

  const adopt = useCallback((next: TournamentEvent, updatedAt: string) => {
    if (
      appliedAtRef.current &&
      !isNewerTimestamp(updatedAt, appliedAtRef.current)
    ) {
      return;
    }
    appliedAtRef.current = updatedAt;
    eventRef.current = next;
    savedRef.current = next;
    setEvent(next);
  }, []);

  const drain = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    try {
      while (queueRef.current.length > 0) {
        const pending = queueRef.current.shift();
        if (!pending) break;
        const result = await saveUmpirePatches(umpireToken, pending.patches);
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        if (!result.ok) {
          queueRef.current = [];
          pendingRef.current = 0;
          setError(
            result.missingSchema
              ? "Run the latest database migration, then try again."
              : "Could not save the score. Check your connection and try again.",
          );
          eventRef.current = savedRef.current;
          setEvent(savedRef.current);
          return;
        }
        const remote = remoteRef.current;
        let serverEvent = result.event;
        let serverAt = result.updatedAt;
        if (remote && isNewerTimestamp(remote.updatedAt, serverAt)) {
          serverEvent = remote.event;
          serverAt = remote.updatedAt;
        }
        if (
          appliedAtRef.current &&
          !isNewerTimestamp(serverAt, appliedAtRef.current)
        ) {
          serverEvent = savedRef.current;
          serverAt = appliedAtRef.current;
        }
        // The response is the document from the start of this save. A point
        // tapped while it was in flight has to stay on the phone.
        const reconciled = reconcileUmpireSave({
          server: serverEvent,
          sent: pending.sent,
          local: eventRef.current,
        });
        savedRef.current = reconciled.saved;
        appliedAtRef.current = serverAt;
        eventRef.current = reconciled.showing;
        setEvent(reconciled.showing);
      }
    } catch {
      queueRef.current = [];
      pendingRef.current = 0;
      setError(
        "Could not save the score. Check your connection and try again.",
      );
      eventRef.current = savedRef.current;
      setEvent(savedRef.current);
    } finally {
      savingRef.current = false;
      if (queueRef.current.length > 0) void drainRef.current();
    }
  }, [setError, umpireToken]);

  useEffect(() => {
    drainRef.current = drain;
  }, [drain]);

  const enqueuePatches = useCallback(
    (patches: MatchFieldPatch[]) => {
      if (patches.length === 0) return;
      pendingRef.current += 1;
      queueRef.current.push({ patches, sent: eventRef.current });
      void drain();
    },
    [drain],
  );

  const flushLiveSave = useCallback(() => {
    if (liveSaveTimerRef.current) {
      clearTimeout(liveSaveTimerRef.current);
      liveSaveTimerRef.current = null;
    }
    const patches = matchFieldPatches(savedRef.current, eventRef.current);
    enqueuePatches(patches);
  }, [enqueuePatches]);

  const commit = useCallback(
    (next: TournamentEvent) => {
      const patches = matchFieldPatches(eventRef.current, next);
      eventRef.current = next;
      setEvent(next);
      if (patches.length === 0) return;

      // Phone UI stays instant. Rally ticks coalesce into one document write
      // so gym boards still feel live without a broadcast on every point.
      if (isLiveScoreOnlyPatches(patches)) {
        if (liveSaveTimerRef.current) clearTimeout(liveSaveTimerRef.current);
        liveSaveTimerRef.current = setTimeout(() => {
          liveSaveTimerRef.current = null;
          const coalesced = matchFieldPatches(
            savedRef.current,
            eventRef.current,
          );
          enqueuePatches(coalesced);
        }, UMPIRE_LIVE_SAVE_DEBOUNCE_MS);
        return;
      }

      flushLiveSave();
    },
    [enqueuePatches, flushLiveSave],
  );

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`tournament-umpire:${tournamentId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tournaments",
          filter: `id=eq.${tournamentId}`,
        },
        (payload) => {
          const row = payload.new as {
            document?: unknown;
            updated_at?: unknown;
          };
          const next = tournamentEventFromDocument(row.document);
          if (!next || typeof row.updated_at !== "string") return;
          remoteRef.current = { event: next, updatedAt: row.updated_at };
          if (pendingRef.current > 0 || liveSaveTimerRef.current) return;
          adopt(next, row.updated_at);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
      if (liveSaveTimerRef.current) {
        clearTimeout(liveSaveTimerRef.current);
        liveSaveTimerRef.current = null;
        const coalesced = matchFieldPatches(savedRef.current, eventRef.current);
        if (coalesced.length > 0) {
          pendingRef.current += 1;
          queueRef.current.push({
            patches: coalesced,
            sent: eventRef.current,
          });
          void drainRef.current();
        }
      }
    };
  }, [adopt, tournamentId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const assignments = onCourtAssignments(event);
  const playing = playingCategories(event);
  const owned = assignments.find(
    (item) => umpireId !== "" && item.match.claim?.umpireId === umpireId,
  );
  const selectedCategoryId = playing.some(
    (category) => category.id === pickerCategoryId,
  )
    ? pickerCategoryId
    : (owned?.category.id ??
      playing.find((category) =>
        assignments.some((item) => item.category.id === category.id),
      )?.id ??
      playing[0]?.id ??
      null);
  const selectedCourt = court ?? owned?.match.courtNumber ?? null;
  const active =
    assignments.find(
      (item) =>
        item.match.courtNumber === selectedCourt &&
        (selectedCategoryId == null || item.category.id === selectedCategoryId),
    ) ?? null;
  const heldByOther = active
    ? matchClaimHeldByOther(active.match, umpireId, now)
    : false;
  const showing = active && !heldByOther ? active : null;

  const apply = useCallback(
    (
      categoryId: string,
      matchId: string,
      action: (category: TournamentState) => TournamentState,
    ) => {
      const current = eventRef.current;
      const category = current.categories.find(
        (item) => item.id === categoryId,
      );
      if (!category) return false;
      const match = category.matches.find((item) => item.id === matchId);
      if (match && matchClaimHeldByOther(match, umpireId, Date.now())) {
        setError("Another umpire is calling this court.");
        setCourt(null);
        return false;
      }
      try {
        commit(commitCategory(current, categoryId, action(category)));
        setError(null);
        return true;
      } catch (caught) {
        const message =
          caught instanceof TournamentError
            ? caught.message
            : "Could not update the score.";
        setError(message);
        if (message === "Another umpire is calling this court.") {
          setCourt(null);
        }
        return false;
      }
    },
    [commit, umpireId],
  );

  const showingCategoryId = showing?.category.id ?? null;
  const showingMatchId = showing?.match.id ?? null;

  useEffect(() => {
    if (!showingCategoryId || !showingMatchId) return;
    const categoryId = showingCategoryId;
    const matchId = showingMatchId;
    const beat = () => {
      apply(categoryId, matchId, (category) =>
        umpireTouchClaim(category, matchId, umpireId, Date.now()),
      );
    };
    const timer = window.setInterval(beat, CLAIM_HEARTBEAT_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [apply, showingCategoryId, showingMatchId, umpireId]);

  return (
    <div className="min-h-screen bg-[var(--ink)] text-[var(--paper)]">
      <div className="mx-auto flex h-dvh w-full max-w-md flex-col overflow-hidden px-4 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {error ? (
          <p
            className="mb-4 rounded-xl bg-red-950 px-4 py-3 text-sm text-red-100"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        {showing && !gameCallerName(showing.match, umpireId) ? (
          <UmpireNamePrompt
            eventName={event.name.trim() || "Club tournament"}
            category={showing.category}
            match={showing.match}
            knownNames={umpireRoster(event)}
            canSwitch={assignments.length > 1}
            onSwitch={() => {
              apply(showing.category.id, showing.match.id, (category) =>
                umpireReleaseMatch(category, showing.match.id, umpireId),
              );
              setCourt(null);
            }}
            onStart={(name) => {
              const saved = apply(
                showing.category.id,
                showing.match.id,
                (category) =>
                  umpireSetGameUmpire(
                    category,
                    showing.match.id,
                    name,
                    umpireId,
                    Date.now(),
                  ),
              );
              if (saved) rememberUmpireName(name);
              return saved;
            }}
          />
        ) : showing ? (
          <UmpireMatch
            key={`${showing.category.id}:${showing.match.id}:${showing.match.live?.gameIndex ?? 0}:${showing.match.games.length}`}
            eventName={event.name.trim() || "Club tournament"}
            category={showing.category}
            match={showing.match}
            regularTimeoutSeconds={timeoutSecondsFor(event, "regular")}
            medicalTimeoutSeconds={timeoutSecondsFor(event, "medical")}
            canSwitch={assignments.length > 1}
            onSwitch={() => {
              apply(showing.category.id, showing.match.id, (category) =>
                umpireReleaseMatch(category, showing.match.id, umpireId),
              );
              setCourt(null);
            }}
            onChooseSide={(side) =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireChooseSide(
                  category,
                  showing.match.id,
                  side,
                  umpireId,
                  Date.now(),
                ),
              )
            }
            onSetServer={(server) =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireSetServer(
                  category,
                  showing.match.id,
                  server,
                  umpireId,
                  Date.now(),
                ),
              )
            }
            onSetFirstServer={(side, playerIndex) =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireSetFirstServer(
                  category,
                  showing.match.id,
                  side,
                  playerIndex,
                  umpireId,
                  Date.now(),
                ),
              )
            }
            onPoint={() =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpirePoint(category, showing.match.id, umpireId, Date.now()),
              )
            }
            onSideout={() =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireSideout(category, showing.match.id, umpireId, Date.now()),
              )
            }
            onUndo={() =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireUndo(category, showing.match.id, umpireId, Date.now()),
              )
            }
            onStartTimeout={(kind) =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireStartTimeout(
                  category,
                  showing.match.id,
                  kind,
                  timeoutSecondsFor(eventRef.current, kind),
                  umpireId,
                  Date.now(),
                ),
              )
            }
            onEndTimeout={() =>
              apply(showing.category.id, showing.match.id, (category) =>
                umpireEndTimeout(
                  category,
                  showing.match.id,
                  umpireId,
                  Date.now(),
                ),
              )
            }
            onFinish={() => {
              const courtNumber = showing.match.courtNumber;
              apply(showing.category.id, showing.match.id, (category) => {
                const next = umpireFinishGame(
                  category,
                  showing.match.id,
                  umpireId,
                  Date.now(),
                );
                const still = next.matches.find(
                  (match) =>
                    match.courtNumber === courtNumber &&
                    match.status === "unreported" &&
                    match.teamAId &&
                    match.teamBId,
                );
                if (!still || still.claim?.umpireId === umpireId) return next;
                if (matchClaimHeldByOther(still, umpireId, Date.now())) {
                  return next;
                }
                return umpireClaimMatch(next, still.id, umpireId, Date.now());
              });
            }}
          />
        ) : court != null && !active ? (
          <Waiting
            court={court}
            onSwitch={() => setCourt(null)}
            canSwitch={assignments.length > 0}
          />
        ) : (
          <CourtPicker
            eventName={event.name.trim() || "Club tournament"}
            categories={playing}
            categoryId={selectedCategoryId}
            onCategory={setPickerCategoryId}
            assignments={assignments}
            umpireId={umpireId}
            now={now}
            onPick={(assignment) => {
              const claimed = apply(
                assignment.category.id,
                assignment.match.id,
                (category) =>
                  umpireClaimMatch(
                    category,
                    assignment.match.id,
                    umpireId,
                    Date.now(),
                  ),
              );
              if (claimed && assignment.match.courtNumber != null) {
                setPickerCategoryId(assignment.category.id);
                setCourt(assignment.match.courtNumber);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

function playingCategories(event: TournamentEvent): TournamentState[] {
  return event.categories.filter((category) => category.phase !== "setup");
}

function onCourtAssignments(event: TournamentEvent): CourtAssignment[] {
  return event.categories
    .filter((category) => category.phase !== "setup")
    .flatMap((category) => {
      const stage = category.phase === "bracket" ? "bracket" : "groups";
      return category.matches
        .filter(
          (match) =>
            match.stage === stage &&
            match.status === "unreported" &&
            match.courtNumber != null &&
            match.teamAId &&
            match.teamBId,
        )
        .map((match) => ({ category, match }));
    })
    .sort(
      (left, right) =>
        (left.match.courtNumber ?? 0) - (right.match.courtNumber ?? 0),
    );
}

function CourtPicker({
  eventName,
  categories,
  categoryId,
  onCategory,
  assignments,
  umpireId,
  now,
  onPick,
}: {
  eventName: string;
  categories: TournamentState[];
  categoryId: string | null;
  onCategory: (categoryId: string) => void;
  assignments: CourtAssignment[];
  umpireId: string;
  now: number;
  onPick: (assignment: CourtAssignment) => void;
}) {
  const showTabs = categories.length > 1 && categoryId != null;
  const visible = showTabs
    ? assignments.filter((item) => item.category.id === categoryId)
    : assignments;

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      <header>
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--highlight)]">
          Umpire
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-4xl">
          {eventName}
        </h1>
        <p className="mt-1 text-white/60">Choose the court you are calling.</p>
      </header>
      {showTabs ? (
        <Tabs value={categoryId} onValueChange={onCategory}>
          <TabsList
            aria-label="Categories"
            className="border-white/10 bg-white/5"
          >
            {categories.map((category) => (
              <TabsTrigger
                key={category.id}
                value={category.id}
                className="text-white/60 hover:text-[var(--paper)] data-[state=active]:bg-[var(--ink)] data-[state=active]:text-[var(--highlight)] data-[state=active]:shadow-none"
              >
                {displayDivision(category)}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={categoryId} className="mt-4">
            <CourtChoices
              assignments={visible}
              showDivision={false}
              umpireId={umpireId}
              now={now}
              onPick={onPick}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <CourtChoices
          assignments={visible}
          showDivision
          umpireId={umpireId}
          now={now}
          onPick={onPick}
        />
      )}
    </div>
  );
}

function CourtChoices({
  assignments,
  showDivision,
  umpireId,
  now,
  onPick,
}: {
  assignments: CourtAssignment[];
  showDivision: boolean;
  umpireId: string;
  now: number;
  onPick: (assignment: CourtAssignment) => void;
}) {
  if (assignments.length === 0) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-8 text-center text-white/70">
        No match is on a court yet. The desk assigns the next one.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {assignments.map((assignment) => {
        const { category, match } = assignment;
        const taken = matchClaimHeldByOther(match, umpireId, now);
        return (
          <li key={`${category.id}:${match.id}`}>
            <button
              type="button"
              disabled={taken}
              className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-left disabled:opacity-50"
              onClick={() => onPick(assignment)}
            >
              <p className="text-sm text-[var(--highlight)]">
                Court {match.courtNumber}
                {taken ? " · Being called" : ""}
              </p>
              <p className="mt-1 text-lg">
                {teamName(category, match.teamAId)}
              </p>
              <p className="text-lg text-white/70">
                {teamName(category, match.teamBId)}
              </p>
              {showDivision ? (
                <p className="mt-1 text-sm text-white/50">
                  {displayDivision(category)}
                </p>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Waiting({
  court,
  canSwitch,
  onSwitch,
}: {
  court: number;
  canSwitch: boolean;
  onSwitch: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 text-center">
      <p className="text-xs uppercase tracking-[0.22em] text-[var(--highlight)]">
        Court {court}
      </p>
      <h1 className="font-[family-name:var(--font-display)] text-4xl">
        Waiting for the next match
      </h1>
      <p className="text-white/60">
        This court is open. The next assignment shows up here.
      </p>
      {canSwitch ? (
        <Button
          type="button"
          variant="outline"
          className="mx-auto border-white/20 text-[var(--paper)]"
          onClick={onSwitch}
        >
          Other courts
        </Button>
      ) : null}
    </div>
  );
}

const ADD_UMPIRE_NAME = "__add__";

function UmpireNamePrompt({
  eventName,
  category,
  match,
  knownNames,
  canSwitch,
  onSwitch,
  onStart,
}: {
  eventName: string;
  category: TournamentState;
  match: TournamentMatch;
  knownNames: string[];
  canSwitch: boolean;
  onSwitch: () => void;
  onStart: (name: string) => boolean;
}) {
  const saved = useSyncExternalStore(
    () => () => {},
    readSavedUmpireName,
    () => "",
  );
  const [choice, setChoice] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const gameNumber = match.games.length + 1;
  const matched = knownNames.find(
    (name) => name.toLocaleLowerCase() === saved.toLocaleLowerCase(),
  );
  const selected =
    choice ?? (knownNames.length === 0 ? ADD_UMPIRE_NAME : (matched ?? ""));
  const typed = draft ?? (matched ? "" : saved);
  const adding = selected === ADD_UMPIRE_NAME;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        const umpireName = cleanUmpireName(adding ? typed : selected);
        if (!umpireName) {
          setLocalError(adding ? "Enter your name." : "Select your name.");
          return;
        }
        setLocalError(null);
        onStart(umpireName);
      }}
    >
      <header className="mb-6">
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--highlight)]">
          {eventName}
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-4xl">
          Court {match.courtNumber}
        </h1>
        <p className="mt-1 text-sm text-white/60">
          {displayDivision(category)} · Game {gameNumber} of{" "}
          {category.gamesPerMatch}
        </p>
      </header>
      <p className="text-lg">{teamName(category, match.teamAId)}</p>
      <p className="text-lg text-white/70">
        {teamName(category, match.teamBId)}
      </p>
      <div className="mt-8 space-y-3">
        {knownNames.length > 0 ? (
          <div
            role="radiogroup"
            aria-labelledby="umpire-name-label"
            className="space-y-2"
          >
            <p id="umpire-name-label" className="text-sm text-white/60">
              Your name
            </p>
            <div className="max-h-[min(18rem,42dvh)] space-y-2 overflow-y-auto">
              {knownNames.map((name) => {
                const pressed = selected === name;
                return (
                  <button
                    key={name.toLocaleLowerCase()}
                    type="button"
                    role="radio"
                    aria-checked={pressed}
                    className={cn(
                      "flex h-14 w-full items-center rounded-2xl border px-4 text-left text-lg transition-colors duration-150",
                      pressed
                        ? "border-[var(--highlight)] bg-white/10 text-[var(--paper)]"
                        : "border-white/10 bg-white/5 text-[var(--paper)]",
                    )}
                    onClick={() => {
                      setChoice(name);
                      if (localError) setLocalError(null);
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              role="radio"
              aria-checked={adding}
              className={cn(
                "flex h-14 w-full items-center rounded-2xl border px-4 text-left text-lg transition-colors duration-150",
                adding
                  ? "border-[var(--highlight)] bg-white/10 text-[var(--paper)]"
                  : "border-white/10 bg-white/5 text-white/70",
              )}
              onClick={() => {
                setChoice(ADD_UMPIRE_NAME);
                if (localError) setLocalError(null);
              }}
            >
              Add a name
            </button>
          </div>
        ) : null}
        {adding ? (
          <div className="space-y-2 motion-safe:animate-[rise_180ms_ease-out]">
            <Label htmlFor="umpire-name" className="text-[var(--paper)]">
              {knownNames.length > 0 ? "New name" : "Your name"}
            </Label>
            <Input
              id="umpire-name"
              name="umpire-name"
              autoComplete="name"
              autoFocus
              maxLength={60}
              value={typed}
              placeholder="Name for this game"
              className="h-14 border-white/20 bg-white/5 text-lg text-[var(--paper)] placeholder:text-white/40"
              onChange={(event) => {
                setDraft(event.target.value);
                if (localError) setLocalError(null);
              }}
            />
          </div>
        ) : null}
        <p className="text-sm text-white/60">
          {knownNames.length > 0
            ? "Pick your name, or add it if this is your first game."
            : "You are paid per game. Enter your name each time a game starts."}
        </p>
        {localError ? (
          <p className="text-sm text-red-200" role="alert">
            {localError}
          </p>
        ) : null}
      </div>
      <div className="mt-auto space-y-3 pt-6">
        <Button type="submit" className="h-14 w-full text-lg">
          Start game
        </Button>
        {canSwitch ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full border-white/20 text-[var(--paper)]"
            onClick={onSwitch}
          >
            Other courts
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function UmpireMatch({
  eventName,
  category,
  match,
  regularTimeoutSeconds,
  medicalTimeoutSeconds,
  canSwitch,
  onSwitch,
  onChooseSide,
  onSetServer,
  onSetFirstServer,
  onPoint,
  onSideout,
  onUndo,
  onStartTimeout,
  onEndTimeout,
  onFinish,
}: {
  eventName: string;
  category: TournamentState;
  match: TournamentMatch;
  regularTimeoutSeconds: number;
  medicalTimeoutSeconds: number;
  canSwitch: boolean;
  onSwitch: () => void;
  onChooseSide: (side: RallySide) => void;
  onSetServer: (server: 1 | 2) => void;
  onSetFirstServer: (side: RallySide, playerIndex: 0 | 1) => void;
  onPoint: () => void;
  onSideout: () => void;
  onUndo: () => void;
  onStartTimeout: (kind: TimeoutKind) => void;
  onEndTimeout: () => void;
  onFinish: () => void;
}) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const singles = category.format === "singles";
  const live = match.live;
  const timeout = live?.timeout ?? null;
  const scoreA = live?.scoreA ?? 0;
  const scoreB = live?.scoreB ?? 0;
  const serving = live?.serving ?? null;
  const server = live?.server ?? (singles ? 1 : 2);
  const gameNumber = (live?.gameIndex ?? match.games.length) + 1;
  const timeoutRunning = timeout != null;
  const canScore = serving != null && !timeoutRunning;
  const canUndo = (live?.past.length ?? 0) > 0 && !timeoutRunning;
  const remainingMs = timeout
    ? Math.min(
        timeout.durationSeconds * 1000,
        timeoutRemainingMs(timeout, clockNow),
      )
    : 0;

  useEffect(() => {
    if (!timeoutRunning) return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [timeoutRunning, timeout?.startedAt]);
  const tied = scoreA === scoreB;
  const target = pointsToWin(category, match);
  const reached = Math.max(scoreA, scoreB) >= target;
  const playersA = teamPlayers(category, match.teamAId);
  const playersB = teamPlayers(category, match.teamBId);
  const servingPlayers =
    serving === "a" ? playersA : serving === "b" ? playersB : null;
  const servingFirst =
    serving === "a"
      ? (live?.firstServerA ?? null)
      : serving === "b"
        ? (live?.firstServerB ?? null)
        : null;
  const servingSlot = singles
    ? 0
    : (live?.servingPlayer ??
      servingPlayerIndex(
        servingFirst,
        server,
        live?.openingSide == null ? null : live.openingSide === serving,
      ));
  const servingPlayer = singles
    ? (servingPlayers?.[0] ?? null)
    : servingPlayers && servingSlot != null
      ? (servingPlayers[servingSlot] ?? null)
      : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mb-3 flex shrink-0 items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--highlight)]">
            {eventName}
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-4xl">
            Court {match.courtNumber}
          </h1>
          <p className="text-sm text-white/60">
            {displayDivision(category)} · Game {gameNumber} of{" "}
            {category.gamesPerMatch} · to {target}
          </p>
        </div>
        {canSwitch ? (
          <Button
            type="button"
            variant="ghost"
            className="text-[var(--paper)] hover:bg-white/10"
            onClick={onSwitch}
          >
            Courts
          </Button>
        ) : null}
      </header>

      {match.games.length > 0 ? (
        <p className="mb-3 text-sm text-white/50">
          {match.games
            .map((game, index) => `Game ${index + 1}: ${game.a}–${game.b}`)
            .join("  ·  ")}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 content-start grid-cols-1 gap-2 overflow-auto">
        <TeamScore
          name={teamName(category, match.teamAId)}
          players={playersA}
          firstServer={live?.firstServerA ?? null}
          score={scoreA}
          serving={serving === "a"}
          server={server}
          servingPlayer={live?.servingPlayer ?? null}
          teamOpened={
            live?.openingSide == null ? null : live.openingSide === "a"
          }
          singles={singles}
          onChooseSide={() => onChooseSide("a")}
          onSetFirstServer={(playerIndex) => onSetFirstServer("a", playerIndex)}
          locked={timeoutRunning}
        />
        <TeamScore
          name={teamName(category, match.teamBId)}
          players={playersB}
          firstServer={live?.firstServerB ?? null}
          score={scoreB}
          serving={serving === "b"}
          server={server}
          servingPlayer={live?.servingPlayer ?? null}
          teamOpened={
            live?.openingSide == null ? null : live.openingSide === "b"
          }
          singles={singles}
          onChooseSide={() => onChooseSide("b")}
          onSetFirstServer={(playerIndex) => onSetFirstServer("b", playerIndex)}
          locked={timeoutRunning}
        />
      </div>

      <p className="shrink-0 py-2 text-center text-sm text-white/60">
        {serving
          ? singles
            ? `${servingPlayer ?? teamName(category, serving === "a" ? match.teamAId : match.teamBId)} serving`
            : `${servingPlayer ?? teamName(category, serving === "a" ? match.teamAId : match.teamBId)} serving`
          : singles
            ? "Tap who serves first."
            : "Tap each team's first server, then tap the team that serves."}
      </p>

      <div className="shrink-0 space-y-2">
        {singles ? null : (
          <div className="grid grid-cols-2 gap-3">
            <ServerButton
              label="1st server"
              pressed={server === 1}
              disabled={timeoutRunning}
              onClick={() => onSetServer(1)}
            />
            <ServerButton
              label="2nd server"
              pressed={server === 2}
              disabled={timeoutRunning}
              onClick={() => onSetServer(2)}
            />
          </div>
        )}
        {timeout ? (
          <div className="space-y-3 rounded-2xl border border-[var(--highlight)] bg-[var(--highlight)]/15 p-4 text-center">
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--highlight)]">
              {timeout.kind === "medical" ? "Medical timeout" : "Timeout"}
            </p>
            <p
              className="font-[family-name:var(--font-display)] text-6xl tabular-nums"
              aria-live="polite"
            >
              {formatTimeoutClock(remainingMs)}
            </p>
            <p className="text-sm text-white/70">
              {remainingMs === 0
                ? "Time is up. Resume when the players are ready."
                : "Scoring is paused until this timeout ends."}
            </p>
            <Button
              type="button"
              className="h-14 w-full text-lg"
              onClick={onEndTimeout}
            >
              End timeout
            </Button>
          </div>
        ) : confirmEnd ? (
          <div className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4">
            <p className="text-center text-lg">
              End this game {scoreA}–{scoreB}?
            </p>
            <Button
              type="button"
              className="h-14 w-full text-lg"
              onClick={() => {
                setConfirmEnd(false);
                onFinish();
              }}
            >
              End game
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 w-full border-white/20 text-[var(--paper)]"
              onClick={() => setConfirmEnd(false)}
            >
              Keep playing
            </Button>
          </div>
        ) : (
          <>
            <Button
              type="button"
              className="h-20 w-full rounded-2xl bg-[var(--highlight)] text-2xl text-[var(--ink)] hover:bg-[var(--highlight)]"
              disabled={!canScore}
              onClick={onPoint}
            >
              Point
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-16 w-full rounded-2xl border-white/20 text-xl text-[var(--paper)] hover:bg-white/10"
              disabled={!canScore}
              onClick={onSideout}
            >
              Sideout
            </Button>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-12 border-white/20 text-[var(--paper)] hover:bg-white/10"
                onClick={() => onStartTimeout("regular")}
              >
                Timeout {formatTimeoutClock(regularTimeoutSeconds * 1000)}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 border-white/20 text-[var(--paper)] hover:bg-white/10"
                onClick={() => onStartTimeout("medical")}
              >
                Medical {formatTimeoutClock(medicalTimeoutSeconds * 1000)}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="ghost"
                className="h-12 text-[var(--paper)] hover:bg-white/10"
                disabled={!canUndo}
                onClick={onUndo}
              >
                Undo
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-12 bg-white/10 text-[var(--paper)] hover:bg-white/15"
                disabled={!canScore || tied || !reached}
                onClick={() => setConfirmEnd(true)}
              >
                End game
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function teamPlayers(
  state: TournamentState,
  teamId: string | null,
): string[] | null {
  if (!teamId) return null;
  const players = state.teams.find((team) => team.id === teamId)?.players;
  if (!players?.[0]) return null;
  if (state.format === "singles") return [players[0]];
  if (!players[1]) return null;
  return [players[0], players[1]];
}

function TeamScore({
  name,
  players,
  firstServer,
  score,
  serving,
  server,
  servingPlayer,
  teamOpened,
  singles,
  onChooseSide,
  onSetFirstServer,
  locked = false,
}: {
  name: string;
  players: string[] | null;
  firstServer: 0 | 1 | null;
  score: number;
  serving: boolean;
  server: 1 | 2;
  servingPlayer: 0 | 1 | null;
  teamOpened: boolean | null;
  singles: boolean;
  onChooseSide: () => void;
  onSetFirstServer: (playerIndex: 0 | 1) => void;
  locked?: boolean;
}) {
  const active = serving
    ? singles
      ? 0
      : (servingPlayer ?? servingPlayerIndex(firstServer, server, teamOpened))
    : null;
  return (
    <div
      className={cn(
        "rounded-2xl border px-4 py-3",
        serving
          ? "border-[var(--highlight)] bg-[var(--highlight)]/15"
          : "border-white/10 bg-white/5",
      )}
    >
      <button
        type="button"
        onClick={onChooseSide}
        disabled={locked}
        className="w-full text-left disabled:opacity-70"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="text-lg leading-tight">{name}</span>
          {serving ? (
            <span className="shrink-0 rounded-full bg-[var(--highlight)] px-2 py-0.5 text-xs font-medium text-[var(--ink)]">
              {singles
                ? "Serving"
                : active != null && players
                  ? players[active]
                  : server === 1
                    ? "1st server"
                    : "2nd server"}
            </span>
          ) : null}
        </span>
        <span className="mt-1 block font-[family-name:var(--font-display)] text-5xl tabular-nums">
          {score}
        </span>
      </button>
      {!singles && players ? (
        <span className="mt-2 grid grid-cols-2 gap-2">
          {players.map((player, index) => {
            const slot = index === 0 ? 0 : 1;
            const tagged = firstServer === slot;
            const up = active === slot;
            return (
              <button
                key={slot}
                type="button"
                aria-pressed={serving ? up : tagged}
                onClick={() => onSetFirstServer(slot)}
                disabled={locked}
                className={cn(
                  "h-10 rounded-full border px-2 text-sm",
                  up
                    ? "border-[var(--highlight)] bg-[var(--highlight)] text-[var(--ink)]"
                    : tagged
                      ? "border-[var(--highlight)] text-[var(--highlight)]"
                      : "border-white/20 text-white/80",
                )}
              >
                {player}
                {tagged ? " · 1st" : ""}
              </button>
            );
          })}
        </span>
      ) : null}
    </div>
  );
}

function ServerButton({
  label,
  pressed,
  disabled = false,
  onClick,
}: {
  label: string;
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={pressed}
      disabled={disabled}
      className={cn(
        "h-14 text-base",
        pressed
          ? "border-[var(--highlight)] bg-[var(--highlight)] text-[var(--ink)] hover:bg-[var(--highlight)]"
          : "border-white/20 text-[var(--paper)] hover:bg-white/10",
      )}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}
