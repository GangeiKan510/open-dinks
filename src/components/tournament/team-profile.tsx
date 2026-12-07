"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatDiff,
  teamProfile,
  type TeamMatchLine,
  type TournamentState,
} from "@/engine/tournament";

export function TeamProfileDialog({
  state,
  teamId,
  onOpenChange,
}: {
  state: TournamentState;
  teamId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const profile = teamId ? teamProfile(state, teamId) : null;
  const lines = profile?.lines ?? [];
  const onCourt = lines.filter((line) => line.when === "court");
  const upcoming = lines.filter((line) => line.when === "upcoming");
  const history = lines.filter((line) => line.when === "history");

  return (
    <Dialog open={profile != null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-white/15 bg-[var(--ink)] text-[var(--paper)]">
        {profile ? (
          <>
            <DialogHeader>
              <DialogTitle className="font-[family-name:var(--font-display)] text-3xl text-[var(--paper)]">
                {profile.name}
              </DialogTitle>
              <DialogDescription className="text-white/70">
                {[profile.players.join(" · "), profile.club, profile.groupName]
                  .filter((part) => part && part.length > 0)
                  .join(" · ")}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm tabular-nums text-white/80">
              {profile.wins}–{profile.losses} · {formatDiff(profile.diff)} ·{" "}
              {profile.pointsFor} points scored
            </p>
            {onCourt.length > 0 ? (
              <MatchSection title="On court" lines={onCourt} />
            ) : null}
            <MatchSection
              title="Upcoming"
              lines={upcoming}
              empty="Nothing else scheduled."
            />
            <MatchSection
              title="Match history"
              lines={history}
              empty="No scores yet."
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MatchSection({
  title,
  lines,
  empty,
}: {
  title: string;
  lines: TeamMatchLine[];
  empty?: string;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--highlight)]">
        {title}
      </h3>
      {lines.length === 0 ? (
        <p className="text-sm text-white/55">{empty}</p>
      ) : (
        <ul>
          {lines.map((line) => (
            <li
              key={line.matchId}
              className="flex items-start justify-between gap-3 border-t border-white/10 py-2"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {line.result ? (
                    <span
                      className={
                        line.result === "W"
                          ? "text-[var(--highlight)]"
                          : "text-white/45"
                      }
                    >
                      {line.result}{" "}
                    </span>
                  ) : null}
                  {line.opponentName}
                </p>
                <p className="text-xs text-white/45">{line.label}</p>
              </div>
              <p className="shrink-0 text-sm tabular-nums text-white/80">
                {line.when === "court" && line.courtNumber != null
                  ? `Court ${line.courtNumber}`
                  : line.score
                    ? line.score
                    : line.when === "upcoming"
                      ? "Up next"
                      : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
