import { formatExpenseAmount, type ExpenseRecord } from "@/lib/admin-expenses";
import {
  paymentAmountCentavos,
  type SaleKind,
  type SaleRecord,
} from "@/lib/admin-sales";
import { isCalendarDate, localDateISO } from "@/lib/entitlements";

export const ANALYTICS_MONTHS = 6;

export type AnalyticsMonth = {
  month: string;
  label: string;
  salesCentavos: number;
  paymentCount: number;
  expensePhpMinor: number;
  expenseUsdMinor: number;
};

export type KindTotals = Record<SaleKind, { count: number; centavos: number }>;

export type AdminAnalytics = {
  months: AnalyticsMonth[];
  windowSalesCentavos: number;
  windowPaymentCount: number;
  windowExpensePhpMinor: number;
  windowExpenseUsdMinor: number;
  monthSalesCentavos: number;
  monthPaymentCount: number;
  monthExpensePhpMinor: number;
  monthExpenseUsdMinor: number;
  monthNetPhpCentavos: number;
  salesByKind: KindTotals;
  hasUsdExpenses: boolean;
  peakSalesMonth: string | null;
};

function emptyKindTotals(): KindTotals {
  return {
    club: { count: 0, centavos: 0 },
    club_year: { count: 0, centavos: 0 },
    events: { count: 0, centavos: 0 },
    events_year: { count: 0, centavos: 0 },
    day: { count: 0, centavos: 0 },
    mini: { count: 0, centavos: 0 },
    mini_upgrade: { count: 0, centavos: 0 },
    weekend: { count: 0, centavos: 0 },
  };
}

function shiftMonth(yyyyMm: string, delta: number): string {
  const [year, month] = yyyyMm.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1 + delta, 1))
    .toISOString()
    .slice(0, 7);
}

function monthLabel(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "short",
  }).format(new Date(Date.UTC(year!, mon! - 1, 1)));
}

function recentMonths(now: Date, timeZone: string, count: number): string[] {
  const current = localDateISO(timeZone, now).slice(0, 7);
  return Array.from({ length: count }, (_, index) =>
    shiftMonth(current, index - (count - 1)),
  );
}

function saleMonth(createdAt: string, timeZone: string): string | null {
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return null;
  return localDateISO(timeZone, created).slice(0, 7);
}

export function formatPhpAmount(centavos: number): string {
  return formatExpenseAmount(centavos, "PHP");
}

export function formatPhpNet(centavos: number): string {
  if (centavos < 0) return `−${formatPhpAmount(Math.abs(centavos))}`;
  return formatPhpAmount(centavos);
}

export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return (value / max) * 100;
}

export function buildAdminAnalytics(
  sales: SaleRecord[],
  expenses: ExpenseRecord[],
  now: Date,
  timeZone = "Asia/Manila",
): AdminAnalytics {
  const monthKeys = recentMonths(now, timeZone, ANALYTICS_MONTHS);
  const months = new Map<string, AnalyticsMonth>(
    monthKeys.map((month) => [
      month,
      {
        month,
        label: monthLabel(month),
        salesCentavos: 0,
        paymentCount: 0,
        expensePhpMinor: 0,
        expenseUsdMinor: 0,
      },
    ]),
  );
  const salesByKind = emptyKindTotals();

  for (const sale of sales) {
    const month = saleMonth(sale.createdAt, timeZone);
    const bucket = month ? months.get(month) : undefined;
    if (!bucket) continue;
    const amount = paymentAmountCentavos(sale);
    bucket.salesCentavos += amount;
    bucket.paymentCount += 1;
    salesByKind[sale.kind].count += 1;
    salesByKind[sale.kind].centavos += amount;
  }

  for (const expense of expenses) {
    if (!isCalendarDate(expense.paidOn)) continue;
    const bucket = months.get(expense.paidOn.slice(0, 7));
    if (!bucket) continue;
    if (expense.currency === "PHP") {
      bucket.expensePhpMinor += expense.amountMinor;
    } else if (expense.currency === "USD") {
      bucket.expenseUsdMinor += expense.amountMinor;
    }
  }

  const rows = monthKeys.map((month) => months.get(month)!);
  const current = rows[rows.length - 1]!;
  const windowSalesCentavos = rows.reduce(
    (sum, row) => sum + row.salesCentavos,
    0,
  );
  const windowPaymentCount = rows.reduce(
    (sum, row) => sum + row.paymentCount,
    0,
  );
  const windowExpensePhpMinor = rows.reduce(
    (sum, row) => sum + row.expensePhpMinor,
    0,
  );
  const windowExpenseUsdMinor = rows.reduce(
    (sum, row) => sum + row.expenseUsdMinor,
    0,
  );

  let peakSalesMonth: string | null = null;
  let peakSales = 0;
  for (const row of rows) {
    if (row.salesCentavos > peakSales) {
      peakSales = row.salesCentavos;
      peakSalesMonth = row.month;
    }
  }

  return {
    months: rows,
    windowSalesCentavos,
    windowPaymentCount,
    windowExpensePhpMinor,
    windowExpenseUsdMinor,
    monthSalesCentavos: current.salesCentavos,
    monthPaymentCount: current.paymentCount,
    monthExpensePhpMinor: current.expensePhpMinor,
    monthExpenseUsdMinor: current.expenseUsdMinor,
    monthNetPhpCentavos: current.salesCentavos - current.expensePhpMinor,
    salesByKind,
    hasUsdExpenses: windowExpenseUsdMinor > 0,
    peakSalesMonth,
  };
}
