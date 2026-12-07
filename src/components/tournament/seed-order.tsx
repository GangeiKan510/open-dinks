import {
  firstRoundSeedMatchups,
  formatDiff,
  seededAdvancers,
  type SeededAdvancer,
  type TournamentState,
} from "@/engine/tournament";

export function SeedOrder({ state }: { state: TournamentState }) {
  const seeds = seededAdvancers(state);
  if (seeds.length === 0) return null;
  const sections = seedSections(seeds);
  const matchups = matchupSentence(firstRoundSeedMatchups(seeds.length));

  return (
    <section className="w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <h3 className="border-b border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-xl">
        How the final was seeded
      </h3>
      <div className="space-y-4 px-4 py-3 text-sm">
        <p className="text-[var(--muted)]">
          Place comes first, then point difference, then points scored. Every
          earlier place is ahead of the next one. A tied difference shows the
          points scored.
          {state.knockoutFill === "wildcard"
            ? " Wild cards are the lowest seeds, ranked by wins, then point difference, then points scored."
            : ""}
        </p>
        {matchups ? <p>{matchups}</p> : null}
        {sections.map((section) => (
          <div key={section.title} className="space-y-2">
            <h4 className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
              {section.title}
            </h4>
            <table className="w-full text-left">
              <tbody>
                {section.rows.map((row) => {
                  const showScored = section.rows.some(
                    (other) =>
                      other.teamId !== row.teamId && other.diff === row.diff,
                  );
                  return (
                    <tr
                      key={row.teamId}
                      className="border-t border-[var(--border)]"
                    >
                      <td className="w-8 py-2 pr-2 tabular-nums text-[var(--muted)]">
                        {row.seed}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-medium">{row.name}</span>
                        {row.groupName ? (
                          <span className="mt-0.5 block text-xs text-[var(--muted)]">
                            {row.groupName}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        <div>{formatDiff(row.diff)}</div>
                        {showScored ? (
                          <div className="text-xs text-[var(--muted)]">
                            {row.pointsFor} points scored
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}

function seedSections(
  seeds: SeededAdvancer[],
): Array<{ title: string; rows: SeededAdvancer[] }> {
  const sections: Array<{ title: string; rows: SeededAdvancer[] }> = [];
  for (const row of seeds) {
    const title = row.wildcard ? "Wild cards" : placeHeading(row.place);
    const last = sections[sections.length - 1];
    if (last && last.title === title) last.rows.push(row);
    else sections.push({ title, rows: [row] });
  }
  return sections;
}

function placeHeading(place: number): string {
  if (place === 1) return "Pool winners";
  if (place === 2) return "Runners-up";
  return `Place ${place}`;
}

function matchupSentence(
  pairs: Array<{ seed: number; opponentSeed: number | null }>,
): string {
  if (pairs.length === 0) return "";
  const parts = pairs.map((pair) =>
    pair.opponentSeed == null
      ? `seed ${pair.seed} has a bye`
      : `seed ${pair.seed} vs ${pair.opponentSeed}`,
  );
  if (parts.length === 1) return `The first knockout round is ${parts[0]}.`;
  const last = parts[parts.length - 1];
  return `The first knockout round is ${parts.slice(0, -1).join(", ")}, and ${last}.`;
}
