import { AdminStat } from "@/components/admin/panel";
import {
  barPercent,
  formatPhpAmount,
  formatPhpNet,
  type AdminAnalytics,
} from "@/lib/admin-analytics";
import { formatExpenseAmount } from "@/lib/admin-expenses";
import { saleKindLabel, type SaleKind } from "@/lib/admin-sales";

const KINDS: SaleKind[] = [
  "club",
  "club_year",
  "events",
  "events_year",
  "day",
  "mini",
  "mini_upgrade",
  "weekend",
];

function monthTitle(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year!, mon! - 1, 1)));
}

function Bar({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
}) {
  const height = barPercent(value, max);
  return (
    <div
      className="flex h-36 w-3 items-end rounded-sm bg-[var(--surface-2)] sm:w-4"
      title={label}
    >
      <div
        className="w-full rounded-sm"
        style={{
          height: `${height}%`,
          background: color,
          minHeight: value > 0 ? 4 : 0,
        }}
      />
    </div>
  );
}

export function OverviewAnalytics({
  analytics,
  salesReady,
  expensesReady,
}: {
  analytics: AdminAnalytics;
  salesReady: boolean;
  expensesReady: boolean;
}) {
  const phpMax = Math.max(
    0,
    ...analytics.months.flatMap((month) => [
      salesReady ? month.salesCentavos : 0,
      expensesReady ? month.expensePhpMinor : 0,
    ]),
  );
  const usdMax = Math.max(
    0,
    ...analytics.months.map((month) => month.expenseUsdMinor),
  );
  const kindMax = Math.max(
    0,
    ...KINDS.map((kind) => analytics.salesByKind[kind].centavos),
  );
  const peak = analytics.months.find(
    (month) => month.month === analytics.peakSalesMonth,
  );
  const emptyWindow =
    salesReady &&
    expensesReady &&
    analytics.windowSalesCentavos === 0 &&
    analytics.windowExpensePhpMinor === 0 &&
    analytics.windowExpenseUsdMinor === 0;

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Last 6 months</h2>
        <p className="max-w-2xl text-sm text-[var(--muted)]">
          Confirmed club and tournament payments against the bills you logged.
          Peso and dollar expenses stay on separate scales.
        </p>
      </div>

      {salesReady && expensesReady ? (
        <dl className="grid gap-3 sm:grid-cols-3">
          <AdminStat
            label="Left this month after peso expenses"
            value={formatPhpNet(analytics.monthNetPhpCentavos)}
          />
          <AdminStat
            label="Payments this month"
            value={String(analytics.monthPaymentCount)}
          />
          <AdminStat
            label="Best sales month"
            value={
              peak
                ? `${peak.label} · ${formatPhpAmount(peak.salesCentavos)}`
                : "—"
            }
          />
        </dl>
      ) : null}

      {emptyWindow ? (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--muted)]">
          No sales or expenses in the last 6 months.
        </p>
      ) : (
        <>
          <figure className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <figcaption className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">
                Sales and peso expenses
              </span>
              <ul className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">
                {salesReady ? (
                  <li className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 rounded-sm bg-[var(--accent)]"
                      aria-hidden
                    />
                    Sales
                  </li>
                ) : null}
                {expensesReady ? (
                  <li className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 rounded-sm bg-[var(--muted)]"
                      aria-hidden
                    />
                    Peso expenses
                  </li>
                ) : null}
              </ul>
            </figcaption>
            <div className="overflow-x-auto">
              <div className="flex min-w-[28rem] items-end justify-between gap-3 pt-2">
                {analytics.months.map((month) => (
                  <div
                    key={month.month}
                    className="flex flex-1 flex-col items-center gap-2"
                  >
                    <div className="flex items-end gap-1">
                      {salesReady ? (
                        <Bar
                          value={month.salesCentavos}
                          max={phpMax}
                          color="var(--accent)"
                          label={`${month.label} sales ${formatPhpAmount(month.salesCentavos)}`}
                        />
                      ) : null}
                      {expensesReady ? (
                        <Bar
                          value={month.expensePhpMinor}
                          max={phpMax}
                          color="var(--muted)"
                          label={`${month.label} peso expenses ${formatExpenseAmount(month.expensePhpMinor, "PHP")}`}
                        />
                      ) : null}
                    </div>
                    <span className="text-xs text-[var(--muted)]">
                      {month.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Sales and expenses for the last 6 months
              </caption>
              <thead className="uppercase tracking-[0.14em] text-[var(--muted)]">
                <tr>
                  <th className="py-1.5 font-medium">Month</th>
                  {salesReady ? (
                    <th className="py-1.5 font-medium">Sales</th>
                  ) : null}
                  {expensesReady ? (
                    <th className="py-1.5 font-medium">Peso expenses</th>
                  ) : null}
                  {salesReady && expensesReady ? (
                    <th className="py-1.5 font-medium">Left</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {analytics.months.map((month) => (
                  <tr
                    key={month.month}
                    className="border-t border-[var(--border)]"
                  >
                    <td className="py-1.5">{monthTitle(month.month)}</td>
                    {salesReady ? (
                      <td className="py-1.5 tabular-nums">
                        {formatPhpAmount(month.salesCentavos)}
                      </td>
                    ) : null}
                    {expensesReady ? (
                      <td className="py-1.5 tabular-nums">
                        {formatExpenseAmount(month.expensePhpMinor, "PHP")}
                      </td>
                    ) : null}
                    {salesReady && expensesReady ? (
                      <td className="py-1.5 tabular-nums">
                        {formatPhpNet(
                          month.salesCentavos - month.expensePhpMinor,
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>

          {salesReady ? (
            <figure className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <figcaption className="text-sm font-medium">
                Sales by plan
              </figcaption>
              <ul className="space-y-3">
                {KINDS.map((kind) => {
                  const row = analytics.salesByKind[kind];
                  return (
                    <li key={kind} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span>{saleKindLabel(kind)}</span>
                        <span className="tabular-nums text-[var(--muted)]">
                          {formatPhpAmount(row.centavos)} · {row.count}{" "}
                          {row.count === 1 ? "payment" : "payments"}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{
                            width: `${barPercent(row.centavos, kindMax)}%`,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </figure>
          ) : null}

          {expensesReady && analytics.hasUsdExpenses ? (
            <figure className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <figcaption className="text-sm font-medium">
                Dollar expenses
              </figcaption>
              <p className="text-sm text-[var(--muted)]">
                Dollar bills are not converted into pesos.
              </p>
              <div className="overflow-x-auto">
                <div className="flex min-w-[28rem] items-end justify-between gap-3 pt-2">
                  {analytics.months.map((month) => (
                    <div
                      key={month.month}
                      className="flex flex-1 flex-col items-center gap-2"
                    >
                      <Bar
                        value={month.expenseUsdMinor}
                        max={usdMax}
                        color="var(--muted)"
                        label={`${month.label} dollar expenses ${formatExpenseAmount(month.expenseUsdMinor, "USD")}`}
                      />
                      <span className="text-xs text-[var(--muted)]">
                        {month.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-sm tabular-nums">
                Last 6 months:{" "}
                {formatExpenseAmount(analytics.windowExpenseUsdMinor, "USD")}
              </p>
            </figure>
          ) : null}
        </>
      )}
    </section>
  );
}
