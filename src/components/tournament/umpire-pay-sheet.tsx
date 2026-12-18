"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { umpirePaySheet, type TournamentEvent } from "@/engine/tournament";
import { cn } from "@/lib/utils";

export function UmpirePaySheet({ event }: { event: TournamentEvent }) {
  const lines = umpirePaySheet(event);
  const total = lines.reduce((sum, line) => sum + line.games.length, 0);
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-4 py-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl">
          Game count
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Finished games per umpire. Open a name to see which ones.
        </p>
      </div>
      {lines.length === 0 ? (
        <p className="px-4 py-6 text-sm text-[var(--muted)]">
          No finished games yet.
        </p>
      ) : (
        <>
          <ul className="max-h-[28rem] divide-y divide-[var(--border)] overflow-y-auto">
            {lines.map((line, lineIndex) => {
              const key = line.name.toLocaleLowerCase();
              const open = openKey === key;
              const panelId = `umpire-games-${lineIndex}`;
              return (
                <li key={key}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-[var(--surface-2)]"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setOpenKey(open ? null : key)}
                  >
                    <span className="min-w-0 flex-1 truncate text-base font-medium text-[var(--foreground)]">
                      {line.name}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="font-[family-name:var(--font-display)] text-2xl leading-none text-[var(--foreground)] tabular-nums">
                        {line.games.length}
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--muted)]">
                        {line.games.length === 1 ? "game" : "games"}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[var(--muted)] transition-transform duration-150",
                        open && "rotate-180",
                      )}
                      aria-hidden
                    />
                  </button>
                  {open ? (
                    <ul
                      id={panelId}
                      className="max-h-52 space-y-1 overflow-y-auto border-t border-[var(--border)] bg-[var(--surface-2)] px-4 py-2"
                    >
                      {line.games.map((game, index) => (
                        <li
                          key={`${index}:${game.division}:${game.matchNumber}:${game.gameNumber}`}
                          className="flex items-baseline justify-between gap-3 py-1 text-sm"
                        >
                          <span
                            className="min-w-0 truncate text-[var(--muted)]"
                            title={game.division}
                          >
                            {game.division}
                          </span>
                          <span className="shrink-0 whitespace-nowrap text-[var(--foreground)] tabular-nums">
                            M{game.matchNumber} · Game {game.gameNumber} ·{" "}
                            {game.scoreLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3">
            <p className="text-sm font-medium text-[var(--foreground)]">
              Total
            </p>
            <p className="font-[family-name:var(--font-display)] text-2xl leading-none text-[var(--foreground)] tabular-nums">
              {total}
              <span className="ml-2 font-[family-name:var(--font-sans)] text-xs font-normal text-[var(--muted)]">
                {total === 1 ? "game" : "games"}
              </span>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
