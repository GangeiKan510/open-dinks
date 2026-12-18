import { umpirePaySheet, type TournamentEvent } from "@/engine/tournament";

export function UmpirePaySheet({ event }: { event: TournamentEvent }) {
  const lines = umpirePaySheet(event);
  const total = lines.reduce((sum, line) => sum + line.games.length, 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-4 py-3">
        <h2 className="font-[family-name:var(--font-display)] text-2xl">
          Umpire pay
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Finished games, grouped by umpire.
        </p>
      </div>
      {lines.length === 0 ? (
        <p className="px-4 py-6 text-sm text-[var(--muted)]">
          No finished games yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <thead className="text-xs tracking-[0.14em] text-[var(--muted)] uppercase">
              <tr>
                <th className="px-3 py-2 font-medium" scope="col">
                  Umpire
                </th>
                <th className="px-3 py-2 font-medium" scope="col">
                  Category
                </th>
                <th className="px-3 py-2 font-medium" scope="col">
                  Match
                </th>
                <th className="px-3 py-2 text-right font-medium" scope="col">
                  Game
                </th>
                <th className="px-3 py-2 text-right font-medium" scope="col">
                  Score
                </th>
              </tr>
            </thead>
            {lines.map((line) => (
              <tbody key={line.name.toLocaleLowerCase()}>
                {line.games.map((game, index) => (
                  <tr
                    key={`${line.name}:${index}:${game.matchNumber}:${game.gameNumber}`}
                    className="border-t border-[var(--border)]"
                  >
                    {index === 0 ? (
                      <th
                        className="px-3 py-2 align-top font-medium text-[var(--foreground)]"
                        rowSpan={line.games.length}
                        scope="rowgroup"
                      >
                        {line.name}
                        <span className="mt-0.5 block text-xs font-normal tracking-normal text-[var(--muted)] normal-case">
                          {line.games.length}{" "}
                          {line.games.length === 1 ? "game" : "games"}
                        </span>
                      </th>
                    ) : null}
                    <td
                      className="max-w-[16rem] truncate px-3 py-2 text-[var(--foreground)]"
                      title={game.division}
                    >
                      {game.division}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--foreground)]">
                      M{game.matchNumber}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap text-[var(--foreground)] tabular-nums">
                      {game.gameNumber}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap text-[var(--foreground)] tabular-nums">
                      {game.scoreLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
            <tfoot>
              <tr className="border-t border-[var(--border)]">
                <th
                  className="px-3 py-2 text-left font-medium text-[var(--foreground)]"
                  scope="row"
                >
                  Total
                </th>
                <td
                  className="px-3 py-2 text-right font-medium text-[var(--foreground)] tabular-nums"
                  colSpan={4}
                >
                  {total} {total === 1 ? "game" : "games"}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
