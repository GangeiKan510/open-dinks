"use client";

import { QrCode } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SessionQr } from "@/components/session/session-qr";
import { DrawGuide } from "@/components/tournament/draw-guide";
import { TeamProfileDialog } from "@/components/tournament/team-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  bracketChampion,
  bracketColumns,
  clubStandings,
  displayDivision,
  formatDiff,
  groupStandings,
  isSponsorLogoUrl,
  isThirdPlaceMatch,
  formatTimeoutClock,
  liveServeMark,
  matchWinnerId,
  timeoutRemainingMs,
  podiumMedal,
  wildcardTeamIds,
  pointsToWin,
  roundLabel,
  searchTournamentPlayers,
  SPONSOR_TIER_LABELS,
  SPONSOR_TIERS,
  type SponsorTier,
  stageProgress,
  teamName,
  upcomingMatches,
  type PlayerSearchHit,
  type TournamentEvent,
  type TournamentMatch,
  type TournamentSponsor,
  type TournamentState,
} from "@/engine/tournament";
import { boardBrandLockup } from "@/lib/facility";
import { PODIUM_MEDAL_MARK } from "@/lib/podium-medal";
import { scoreboardQrDownloadName } from "@/lib/scoreboard-qr";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { tournamentEventFromDocument } from "@/lib/tournament-document";
import { cn } from "@/lib/utils";

export function TournamentBoard({
  tournamentId,
  initialEvent,
  publicToken = "",
  canShareScoreboard = false,
  clubName = null,
}: {
  tournamentId: string;
  initialEvent: TournamentEvent;
  publicToken?: string;
  canShareScoreboard?: boolean;
  clubName?: string | null;
}) {
  const brand = boardBrandLockup(clubName);
  const [event, setEvent] = useState(initialEvent);
  const [now, setNow] = useState(() => Date.now());
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [courtCategoryId, setCourtCategoryId] = useState<string | null>(null);
  const [showScoreboardQr, setShowScoreboardQr] = useState(false);
  const [scoreboardUrl, setScoreboardUrl] = useState<string | null>(null);
  const [playerQuery, setPlayerQuery] = useState("");
  const [foundTeam, setFoundTeam] = useState<{
    categoryId: string;
    teamId: string;
  } | null>(null);
  const playerHits = searchTournamentPlayers(event, playerQuery);
  const foundCategory = foundTeam
    ? (event.categories.find(
        (category) => category.id === foundTeam.categoryId,
      ) ?? null)
    : null;

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`tournament-board:${tournamentId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tournaments",
          filter: `id=eq.${tournamentId}`,
        },
        (payload) => {
          const next = tournamentEventFromDocument(payload.new.document);
          if (next) setEvent(next);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [tournamentId]);
  const timeoutLive = event.categories.some((category) =>
    category.matches.some((match) => match.live?.timeout),
  );
  useEffect(() => {
    if (!timeoutLive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [timeoutLive]);
  const clubs = clubStandings(event);
  const playing = event.categories.filter(
    (category) => category.phase !== "setup",
  );
  const selected =
    playing.find((category) => category.id === pickedId) ?? playing[0] ?? null;
  const onCourt = playing.flatMap((category) => {
    const stage = category.phase === "bracket" ? "bracket" : "groups";
    return category.matches
      .filter((match) => match.stage === stage && match.courtNumber != null)
      .map((match) => ({ category, match }));
  });
  const courtFilter = playing.some(
    (category) => category.id === courtCategoryId,
  )
    ? courtCategoryId
    : null;
  const visibleOnCourt =
    courtFilter == null
      ? onCourt
      : onCourt.filter((slot) => slot.category.id === courtFilter);
  const upNext = upcomingMatches(
    courtFilter == null
      ? event
      : {
          ...event,
          categories: event.categories.filter(
            (category) => category.id === courtFilter,
          ),
        },
  );
  const reported = playing.reduce(
    (sum, category) => {
      const stage = category.phase === "bracket" ? "bracket" : "groups";
      const progress = stageProgress(category, stage);
      return {
        reported: sum.reported + progress.reported,
        total: sum.total + progress.total,
      };
    },
    { reported: 0, total: 0 },
  );

  return (
    <div className="min-h-screen bg-[var(--ink)] text-[var(--paper)]">
      <div
        className={
          event.sponsors.length > 0
            ? "mx-auto flex min-h-screen max-w-[1600px] flex-col gap-8 px-6 pb-28 pt-6 md:px-10 md:pt-10"
            : "mx-auto flex min-h-screen max-w-[1600px] flex-col gap-8 p-6 md:p-10"
        }
      >
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              {brand.clubName ? (
                <p className="font-[family-name:var(--font-display)] text-2xl leading-none text-[color-mix(in_srgb,var(--highlight)_62%,var(--paper))] md:text-3xl">
                  {brand.clubName}
                </p>
              ) : null}
              <div className="flex items-center gap-2 pb-0.5">
                {brand.credit ? (
                  <span className="text-sm tracking-wide text-white/60">
                    {brand.credit}
                  </span>
                ) : null}
                <span
                  className="brand-mark brand-mark-on-board"
                  role="img"
                  aria-label={
                    brand.credit
                      ? `${brand.credit} ${brand.productName}`
                      : brand.productName
                  }
                />
              </div>
            </div>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl md:text-6xl">
              {event.name.trim() || "Club tournament"}
            </h1>
            <p className="mt-2 text-sm tracking-wide text-[var(--highlight)]">
              {event.categories
                .map((category) =>
                  category.format === "singles"
                    ? `${displayDivision(category)} Singles`
                    : displayDivision(category),
                )
                .join(" · ")}
            </p>
            <DrawGuide />
          </div>
          <div className="flex w-full flex-col items-start gap-2 text-left text-sm text-white/60 md:w-auto md:items-end md:text-right">
            <div>
              {playing.length === 0 ? "Draw not built" : "Categories live"}
            </div>
            {playing.length === 0 ? null : (
              <div className="tabular-nums">
                {reported.reported}/{reported.total} reported
              </div>
            )}
            {canShareScoreboard ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-white/20 text-[var(--paper)] hover:bg-white/10"
                aria-expanded={showScoreboardQr}
                onClick={() => {
                  setScoreboardUrl(
                    `${window.location.origin}/tournament/board/${publicToken}`,
                  );
                  setShowScoreboardQr((open) => !open);
                }}
              >
                <QrCode className="h-4 w-4" aria-hidden />
                Scoreboard QR
              </Button>
            ) : null}
          </div>
        </header>

        {showScoreboardQr && scoreboardUrl ? (
          <section className="flex flex-wrap items-center gap-6 rounded-2xl border border-white/10 bg-white/5 p-4">
            <SessionQr
              url={scoreboardUrl}
              alt="Scoreboard QR code"
              downloadFileName={scoreboardQrDownloadName(event.name)}
            />
            <div className="max-w-md space-y-2">
              <h2 className="font-[family-name:var(--font-display)] text-2xl">
                Scoreboard link
              </h2>
              <p className="text-sm text-white/70">
                Anyone who scans this can watch. They cannot enter scores.
              </p>
              <p className="break-all text-xs text-white/50">{scoreboardUrl}</p>
            </div>
          </section>
        ) : null}

        <PlayerSearch
          query={playerQuery}
          hits={playerHits}
          onQuery={setPlayerQuery}
          onPick={(hit) =>
            setFoundTeam({ categoryId: hit.categoryId, teamId: hit.teamId })
          }
        />
        {foundCategory && foundTeam ? (
          <TeamProfileDialog
            state={foundCategory}
            teamId={foundTeam.teamId}
            onOpenChange={(open) => {
              if (!open) setFoundTeam(null);
            }}
          />
        ) : null}

        {clubs.length > 0 ? <ClubWins rows={clubs} /> : null}

        {playing.length === 0 ? (
          <p className="text-2xl text-white/70">
            Build the draw on the tournament desk, then leave this page on the
            gym TV.
          </p>
        ) : (
          <>
            <section className="space-y-4">
              {playing.length > 1 ? (
                <CategoryCourtFilter
                  categories={playing}
                  selectedId={courtFilter}
                  onSelect={setCourtCategoryId}
                />
              ) : null}
              <h2 className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--highlight)]">
                On court
              </h2>
              {visibleOnCourt.length === 0 ? (
                <p className="text-white/60">No matches on court.</p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {visibleOnCourt
                    .slice()
                    .sort(
                      (a, b) =>
                        (a.match.courtNumber ?? 0) - (b.match.courtNumber ?? 0),
                    )
                    .map(({ category, match }) => (
                      <CourtTile
                        key={`${category.id}:${match.id}`}
                        state={category}
                        match={match}
                        now={now}
                      />
                    ))}
                </div>
              )}
            </section>
            {upNext.length > 0 ? (
              <section className="space-y-4">
                <h2 className="text-sm uppercase tracking-[0.2em] text-white/50">
                  Up next
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {upNext.map(({ category, match }, index) => (
                    <CourtTile
                      key={`${category.id}:${match.id}`}
                      state={category}
                      match={match}
                      queued
                      queuePosition={index + 1}
                      now={now}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {selected ? (
              <Tabs value={selected.id} onValueChange={setPickedId}>
                <TabsList
                  aria-label="Categories"
                  className="!border-white/10 !bg-white/5"
                >
                  {playing.map((category) => (
                    <TabsTrigger
                      key={category.id}
                      value={category.id}
                      className="text-white/70 hover:!text-white data-[state=active]:!bg-[var(--highlight)] data-[state=active]:!text-[var(--ink)] data-[state=active]:!shadow-none"
                    >
                      {displayDivision(category)}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {playing.map((category) => {
                  const champion = bracketChampion(category);
                  return (
                    <TabsContent
                      key={category.id}
                      value={category.id}
                      className="space-y-4"
                    >
                      {champion ? (
                        <p className="font-[family-name:var(--font-display)] text-3xl text-[var(--highlight)] md:text-5xl">
                          {champion.name} won {displayDivision(category)}
                          <span
                            className="ml-3 inline-block align-middle text-[1.75rem] leading-none md:text-[2.75rem]"
                            aria-hidden
                          >
                            🏆
                          </span>
                        </p>
                      ) : null}
                      {category.phase === "bracket" ? (
                        <BracketStrip state={category} />
                      ) : null}
                      {category.groups.length > 0 ? (
                        <p className="text-sm text-white/60">
                          Highlighted teams{" "}
                          {category.phase === "bracket"
                            ? "moved on to"
                            : "are in line for"}{" "}
                          the {knockoutEntryLabel(category)}.
                        </p>
                      ) : null}
                      <div className="grid gap-4 lg:grid-cols-2">
                        {category.groups.map((group) => (
                          <GroupCard
                            key={`${category.id}:${group.id}`}
                            state={category}
                            groupId={group.id}
                          />
                        ))}
                      </div>
                    </TabsContent>
                  );
                })}
              </Tabs>
            ) : null}
          </>
        )}
      </div>
      {event.sponsors.length > 0 ? (
        <SponsorTicker sponsors={event.sponsors} />
      ) : null}
    </div>
  );
}

const TIER_SECTION: Record<SponsorTier, string> = {
  platinum: "bg-white text-[#102018]",
  gold: "bg-[#e6b325] text-[#2a1d00]",
  silver: "bg-[#8d99a3] text-white",
  bronze: "bg-[#c47b3a] text-[#1c1208]",
  nickel: "bg-[#3d474e] text-[#f4f7f8]",
};

type SponsorGroup = {
  tier: SponsorTier;
  logos: TournamentSponsor[];
};

function SponsorTicker({ sponsors }: { sponsors: TournamentSponsor[] }) {
  const logos = sponsors.filter((sponsor) => isSponsorLogoUrl(sponsor.url));
  const groups = SPONSOR_TIERS.map((tier) => ({
    tier,
    logos: logos.filter((sponsor) => sponsor.tier === tier),
  })).filter((group) => group.logos.length > 0);
  const layoutKey = groups
    .map(
      (group) =>
        `${group.tier}:${group.logos.map((sponsor) => sponsor.id).join(",")}`,
    )
    .join("|");
  const railRef = useRef<HTMLElement>(null);
  const unitRef = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(1);

  useLayoutEffect(() => {
    const rail = railRef.current;
    const unit = unitRef.current;
    if (!rail || !unit || layoutKey.length === 0) return;

    const sync = () => {
      const unitWidth = unit.getBoundingClientRect().width;
      const railWidth = rail.getBoundingClientRect().width;
      if (unitWidth <= 0 || railWidth <= 0) return;
      // Repeat the row until one half covers the screen. Both halves stay
      // the same width, so the -50% loop meets with no empty gap.
      setCopies(Math.max(1, Math.ceil((railWidth + 1) / unitWidth)));
    };

    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(rail);
    observer.observe(unit);
    return () => observer.disconnect();
  }, [layoutKey]);

  if (groups.length === 0) return null;

  const seconds = Math.max(28, copies * 12 + logos.length * 4);
  return (
    <section
      ref={railRef}
      aria-label="Sponsors"
      className="fixed inset-x-0 bottom-0 z-30 overflow-hidden border-t border-white/10 bg-[var(--ink)]"
    >
      <div
        className="sponsor-ticker-track flex w-max items-stretch"
        style={{ ["--ticker-duration" as string]: `${seconds}s` }}
      >
        <TickerHalf groups={groups} copies={copies} />
        <TickerHalf groups={groups} copies={copies} copy />
      </div>
      <div
        className="pointer-events-none absolute top-0 -left-[9999px] -z-10 opacity-0"
        aria-hidden
      >
        <div ref={unitRef} className="flex w-max items-stretch">
          <TickerSequence groups={groups} />
        </div>
      </div>
    </section>
  );
}

function TickerHalf({
  groups,
  copies,
  copy = false,
}: {
  groups: SponsorGroup[];
  copies: number;
  copy?: boolean;
}) {
  return (
    <div
      className={
        copy ? "sponsor-ticker-copy flex w-max shrink-0" : "flex w-max shrink-0"
      }
      aria-hidden={copy || undefined}
    >
      {Array.from({ length: copies }, (_, index) => (
        <TickerSequence key={index} groups={groups} />
      ))}
    </div>
  );
}

function TickerSequence({ groups }: { groups: SponsorGroup[] }) {
  return (
    <div className="flex shrink-0 items-stretch">
      {groups.map((group) => (
        <div
          key={group.tier}
          className={`flex shrink-0 items-stretch ${TIER_SECTION[group.tier]}`}
        >
          <p className="flex items-center border-r border-black/15 px-4 text-xs font-semibold uppercase tracking-[0.16em]">
            {SPONSOR_TIER_LABELS[group.tier]} sponsors
          </p>
          {group.logos.map((sponsor) => (
            <SponsorLogo key={sponsor.id} sponsor={sponsor} />
          ))}
        </div>
      ))}
    </div>
  );
}

function SponsorLogo({ sponsor }: { sponsor: TournamentSponsor }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const name = sponsor.name.trim() || "Sponsor";
  return (
    <span className="flex items-center border-r border-black/10 px-4">
      {/* Sponsor files are already small uploads on the tournament's storage host. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={sponsor.url}
        alt={name}
        className="h-12 w-auto max-w-[9rem] object-contain"
        onError={() => setHidden(true)}
      />
    </span>
  );
}

function ClubWins({
  rows,
}: {
  rows: Array<{ club: string; wins: number; losses: number }>;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/10">
      <h2 className="border-b border-white/10 px-4 py-3 font-[family-name:var(--font-display)] text-3xl">
        Club wins
      </h2>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-[0.14em] text-white/40">
          <tr>
            <th className="px-4 py-2 font-medium" scope="col">
              Club
            </th>
            {["W", "L"].map((label) => (
              <th
                key={label}
                className="px-4 py-2 text-right font-medium"
                scope="col"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.club} className="border-t border-white/10">
              <td className="px-4 py-3 text-lg">{row.club}</td>
              <td className="px-4 py-3 text-right text-lg tabular-nums text-[var(--highlight)]">
                {row.wins}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-white/70">
                {row.losses}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function CategoryCourtFilter({
  categories,
  selectedId,
  onSelect,
}: {
  categories: TournamentState[];
  selectedId: string | null;
  onSelect: (categoryId: string | null) => void;
}) {
  const labels = categories.map((category) => displayDivision(category));
  return (
    <div
      role="radiogroup"
      aria-label="Filter courts by category"
      className="flex gap-2 overflow-x-auto"
    >
      <CourtFilterOption
        label="All courts"
        checked={selectedId == null}
        onSelect={() => onSelect(null)}
      />
      {categories.map((category) => {
        const name = displayDivision(category);
        const shared = labels.filter((label) => label === name).length > 1;
        const label = shared ? `${name} · ${courtSpan(category)}` : name;
        return (
          <CourtFilterOption
            key={category.id}
            label={label}
            checked={selectedId === category.id}
            onSelect={() => onSelect(category.id)}
          />
        );
      })}
    </div>
  );
}

function courtSpan(category: TournamentState): string {
  const courts =
    category.courtNumbers.length === 0
      ? Array.from({ length: category.courtCount }, (_, index) => index + 1)
      : category.courtNumbers;
  const first = courts[0];
  const last = courts[courts.length - 1];
  if (first == null || last == null) return "No courts";
  if (first === last) return `Court ${first}`;
  const consecutive = courts.every((court, index) => court === first + index);
  if (consecutive) return `Courts ${first}–${last}`;
  return `Courts ${courts.join(", ")}`;
}

function CourtFilterOption({
  label,
  checked,
  onSelect,
}: {
  label: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={
        checked
          ? "shrink-0 rounded-full bg-[var(--highlight)] px-3 py-1.5 text-sm font-medium whitespace-nowrap text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--highlight)]"
          : "shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-sm whitespace-nowrap text-white/70 hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--highlight)]"
      }
    >
      {label}
    </button>
  );
}

function CourtTile({
  state,
  match,
  queued = false,
  queuePosition,
  now,
}: {
  state: TournamentState;
  match: TournamentMatch;
  queued?: boolean;
  queuePosition?: number;
  now: number;
}) {
  const group = state.groups.find((item) => item.id === match.groupId);
  const live = !queued && match.live?.serving ? match.live : null;
  const timeout = !queued ? (match.live?.timeout ?? null) : null;
  const serveMark = live ? liveServeMark(state.format, live) : null;
  const onCourt = !queued;
  return (
    <article
      className={
        onCourt
          ? "rounded-2xl border border-[var(--highlight)]/80 bg-[color-mix(in_srgb,var(--highlight)_16%,transparent)] p-4 shadow-[0_0_36px_-14px_color-mix(in_srgb,var(--highlight)_80%,transparent)]"
          : "rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2 text-sm">
        <span
          className={
            onCourt
              ? "inline-flex items-center gap-2 text-base font-semibold text-[var(--highlight)]"
              : "text-white/45"
          }
        >
          {queued
            ? queueLabel(queuePosition, match.number)
            : `Court ${match.courtNumber}`}
          {onCourt ? (
            <span className="rounded-full border border-[var(--highlight)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em]">
              Live
            </span>
          ) : null}
        </span>
        <span className="truncate text-white/50">
          {displayDivision(state)}
          {group ? ` · ${group.name}` : ` · M${match.number}`}
        </span>
      </div>
      <p className="text-sm text-white/50">
        Play to {pointsToWin(state, match)}
      </p>
      {timeout ? (
        <p className="mb-2 text-sm font-medium text-[var(--highlight)]">
          {timeout.kind === "medical" ? "Medical timeout" : "Timeout"}{" "}
          {formatTimeoutClock(
            Math.min(
              timeout.durationSeconds * 1000,
              timeoutRemainingMs(timeout, now),
            ),
          )}
        </p>
      ) : null}
      <ScoreLine
        name={teamName(state, match.teamAId)}
        score={live ? live.scoreA : null}
        serveMark={live?.serving === "a" ? serveMark : null}
        serveSlot={live != null}
        prominent={onCourt}
      />
      <ScoreLine
        name={teamName(state, match.teamBId)}
        score={live ? live.scoreB : null}
        serveMark={live?.serving === "b" ? serveMark : null}
        serveSlot={live != null}
        muted={!onCourt}
        prominent={onCourt}
      />
    </article>
  );
}

function queueLabel(position: number | undefined, matchNumber: number): string {
  if (position == null) return `M${matchNumber}`;
  if (position === 1) return `Next · M${matchNumber}`;
  return `${ordinal(position)} · M${matchNumber}`;
}

/** Name of the first knockout round these pools feed. */
function knockoutEntryLabel(state: TournamentState): string {
  const advancing = state.groups.reduce(
    (count, group) =>
      count + Math.min(state.advancePerGroup, group.teamIds.length),
    0,
  );
  if (advancing < 2) return "knockout";
  let size = 1;
  while (size < advancing) size *= 2;
  return roundLabel(size / 2, 1, Math.log2(size)).toLowerCase();
}

function ordinal(value: number): string {
  const ones = value % 10;
  const tens = value % 100;
  if (ones === 1 && tens !== 11) return `${value}st`;
  if (ones === 2 && tens !== 12) return `${value}nd`;
  if (ones === 3 && tens !== 13) return `${value}rd`;
  return `${value}th`;
}

function ScoreLine({
  name,
  score,
  serveMark = null,
  serveSlot = false,
  muted = false,
  prominent = false,
}: {
  name: string;
  score: number | null;
  serveMark?: { dots: 1 | 2; label: string } | null;
  serveSlot?: boolean;
  muted?: boolean;
  prominent?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-0.5">
      <span
        className={
          prominent
            ? "min-w-0 flex-1 truncate text-xl font-medium text-white"
            : muted
              ? "min-w-0 flex-1 truncate text-lg text-white/55"
              : "min-w-0 flex-1 truncate text-lg"
        }
      >
        {name}
      </span>
      {score != null ? (
        <span className="shrink-0 font-[family-name:var(--font-display)] text-4xl leading-none tabular-nums text-[var(--highlight)]">
          {score}
        </span>
      ) : null}
      {serveSlot ? (
        <span
          className="flex h-8 w-2 shrink-0 flex-col items-center justify-center gap-1"
          role={serveMark ? "img" : undefined}
          aria-label={serveMark?.label}
          aria-hidden={serveMark ? undefined : true}
        >
          {serveMark
            ? Array.from({ length: serveMark.dots }, (_, index) => (
                <span
                  key={index}
                  className="h-2 w-2 rounded-full bg-[var(--highlight)]"
                  aria-hidden
                />
              ))
            : null}
        </span>
      ) : null}
    </div>
  );
}

function GroupCard({
  state,
  groupId,
}: {
  state: TournamentState;
  groupId: string;
}) {
  const [profileId, setProfileId] = useState<string | null>(null);
  const group = state.groups.find((item) => item.id === groupId);
  if (!group) return null;
  const rows = groupStandings(state, groupId);
  const wildcards = new Set(wildcardTeamIds(state));
  return (
    <section className="overflow-hidden rounded-2xl border border-white/10">
      <h3 className="border-b border-white/10 px-4 py-3 font-[family-name:var(--font-display)] text-2xl">
        {group.name}
      </h3>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-[0.14em] text-white/40">
          <tr>
            <th className="px-3 py-2 font-medium" scope="col">
              Team
            </th>
            {["W", "L", "+/-", "PTS"].map((label) => (
              <th
                key={label}
                className="px-3 py-2 text-right font-medium"
                scope="col"
                title={label === "PTS" ? "Points scored" : undefined}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const proceeds =
              row.rank <= state.advancePerGroup || wildcards.has(row.teamId);
            return (
              <tr
                key={row.teamId}
                className={cn(
                  "border-t border-white/10",
                  proceeds && "bg-[var(--highlight)]/15",
                )}
              >
                <td
                  className={cn(
                    "px-3 py-2",
                    proceeds && "font-medium text-[var(--highlight)]",
                  )}
                >
                  <button
                    type="button"
                    className="rounded-sm text-left underline decoration-white/30 underline-offset-4 hover:decoration-[var(--highlight)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--highlight)]"
                    onClick={() => setProfileId(row.teamId)}
                  >
                    {row.rank}. {row.name}
                  </button>
                  {wildcards.has(row.teamId) ? (
                    <span className="ml-2 text-xs uppercase tracking-[0.12em] text-[var(--highlight)]/80">
                      Wild card
                    </span>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {row.wins}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {row.losses}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatDiff(row.diff)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {row.pointsFor}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <TeamProfileDialog
        state={state}
        teamId={profileId}
        onOpenChange={(open) => {
          if (!open) setProfileId(null);
        }}
      />
    </section>
  );
}

function BracketStrip({ state }: { state: TournamentState }) {
  const columns = bracketColumns(state);
  const champion = bracketChampion(state);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--highlight)]">
            Knockout
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl md:text-4xl">
            Finals
          </h2>
        </div>
        {champion ? (
          <p className="rounded-full border border-[var(--highlight)]/40 bg-[var(--highlight)]/10 px-4 py-1.5 text-sm text-[var(--highlight)]">
            Champion · {champion.name}
          </p>
        ) : null}
      </div>
      <div className="flex gap-5 overflow-x-auto pb-2">
        {columns.map((column, columnIndex) => {
          const lastRound = columnIndex === columns.length - 1;
          return (
            <div
              key={column.key}
              className={cn("shrink-0 space-y-4", lastRound ? "w-72" : "w-64")}
            >
              {column.groups.map((group) => (
                <div key={group.label} className="space-y-3">
                  <h3 className="text-xs uppercase tracking-[0.2em] text-white/45">
                    {group.label}
                  </h3>
                  {group.matches.map((match) => (
                    <BoardBracketMatch
                      key={match.id}
                      state={state}
                      match={match}
                      emphasize={
                        lastRound &&
                        !isThirdPlaceMatch(match) &&
                        match.status === "reported"
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BoardBracketMatch({
  state,
  match,
  emphasize = false,
}: {
  state: TournamentState;
  match: TournamentMatch;
  emphasize?: boolean;
}) {
  const winnerId = matchWinnerId(match);
  const onCourt = match.courtNumber != null;
  const reported = match.status === "reported";

  if (match.status === "bye") {
    return (
      <article className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-3">
        <p className="text-sm text-white/55">
          {teamName(state, match.teamAId ?? match.teamBId)}
          <span className="ml-2 uppercase tracking-[0.14em]">Bye</span>
        </p>
      </article>
    );
  }

  return (
    <article
      className={cn(
        "rounded-2xl border px-3 py-3 transition-colors",
        emphasize
          ? "border-[var(--highlight)]/50 bg-[var(--highlight)]/10 shadow-[0_0_40px_-18px_var(--board-glow)]"
          : onCourt
            ? "border-[var(--highlight)]/35 bg-white/5 ring-1 ring-[var(--highlight)]/20"
            : reported
              ? "border-white/15 bg-white/[0.06]"
              : "border-white/10 bg-white/[0.03]",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
          M{match.number}
          {isThirdPlaceMatch(match) ? " · Bronze" : ""}
        </p>
        {onCourt ? (
          <span className="rounded-full bg-[var(--highlight)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)]">
            Court {match.courtNumber}
          </span>
        ) : reported ? (
          <span className="text-[11px] uppercase tracking-[0.14em] text-white/35">
            Complete
          </span>
        ) : null}
      </div>
      <div className="space-y-1">
        <BoardSide
          name={teamName(state, match.teamAId)}
          scores={match.games.map((game) => game.a)}
          won={winnerId != null && winnerId === match.teamAId}
          decided={winnerId != null}
          pending={!match.teamAId}
          medal={podiumMedal(state, match, match.teamAId)}
        />
        <BoardSide
          name={teamName(state, match.teamBId)}
          scores={match.games.map((game) => game.b)}
          won={winnerId != null && winnerId === match.teamBId}
          decided={winnerId != null}
          pending={!match.teamBId}
          medal={podiumMedal(state, match, match.teamBId)}
        />
      </div>
    </article>
  );
}

const PLAYER_SEARCH_LIMIT = 8;

function PlayerSearch({
  query,
  hits,
  onQuery,
  onPick,
}: {
  query: string;
  hits: PlayerSearchHit[];
  onQuery: (query: string) => void;
  onPick: (hit: PlayerSearchHit) => void;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const trimmed = query.trim();
  const shown = hits.slice(0, PLAYER_SEARCH_LIMIT);
  const showList = listOpen && trimmed.length > 0;

  useEffect(() => {
    if (!showList) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setListOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setListOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showList]);

  return (
    <section ref={rootRef} className="relative z-20">
      <label className="sr-only" htmlFor="player-search">
        Search a player
      </label>
      <Input
        id="player-search"
        value={query}
        onChange={(event) => {
          onQuery(event.target.value);
          setListOpen(true);
        }}
        onFocus={() => {
          if (query.trim()) setListOpen(true);
        }}
        placeholder="Search a player"
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls="player-search-results"
        aria-autocomplete="list"
        className="h-11 border-white/15 bg-white/5 text-base text-[var(--paper)] placeholder:text-white/40"
      />
      {showList ? (
        <div
          id="player-search-results"
          className="absolute top-full right-0 left-0 z-20 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[var(--ink)] shadow-lg"
        >
          {hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-white/60">
              No player with that name.
            </p>
          ) : (
            <ul
              role="listbox"
              className="max-h-64 divide-y divide-white/10 overflow-y-auto"
            >
              {shown.map((hit, index) => (
                <li
                  key={`${hit.categoryId}:${hit.teamId}:${index}`}
                  role="option"
                  aria-selected={false}
                >
                  <button
                    type="button"
                    className="flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-white/5"
                    onClick={() => {
                      onPick(hit);
                      setListOpen(false);
                    }}
                  >
                    <span className="text-base text-[var(--paper)]">
                      {hit.playerName}
                    </span>
                    <span className="text-sm text-white/50">
                      {hit.teamName} · {hit.division}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hits.length > PLAYER_SEARCH_LIMIT ? (
            <p className="border-t border-white/10 px-4 py-2 text-sm text-white/50">
              {hits.length - PLAYER_SEARCH_LIMIT} more. Keep typing to narrow
              the list.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function BoardSide({
  name,
  scores,
  won = false,
  decided = false,
  pending = false,
  medal = null,
}: {
  name: string;
  scores: number[];
  won?: boolean;
  decided?: boolean;
  pending?: boolean;
  medal?: ReturnType<typeof podiumMedal>;
}) {
  const mark = medal ? PODIUM_MEDAL_MARK[medal] : null;
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl px-2.5 py-2",
        won && "bg-[var(--highlight)]/15",
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          className={cn(
            "min-w-0 truncate text-base",
            won && "font-semibold text-[var(--highlight)]",
            pending && "text-white/35",
            decided && !won && "text-white/70 opacity-55",
          )}
        >
          {name}
        </span>
        {mark ? (
          <span
            className="shrink-0 text-lg leading-none"
            aria-label={mark.label}
          >
            {mark.emoji}
          </span>
        ) : null}
      </span>
      {scores.length > 0 ? (
        <span
          className={cn(
            "shrink-0 tabular-nums",
            won
              ? "font-[family-name:var(--font-display)] text-2xl leading-none text-[var(--highlight)]"
              : "text-sm text-white/55",
            decided && !won && "opacity-55",
          )}
        >
          {scores.join(" · ")}
        </span>
      ) : null}
    </div>
  );
}
