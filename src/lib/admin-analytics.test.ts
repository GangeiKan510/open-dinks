import { describe, expect, it } from "vitest";
import {
  ANALYTICS_MONTHS,
  barPercent,
  buildAdminAnalytics,
  formatPhpAmount,
  formatPhpNet,
} from "@/lib/admin-analytics";
import type { ExpenseRecord } from "@/lib/admin-expenses";
import type { SaleRecord } from "@/lib/admin-sales";

const NOW = new Date("2026-12-18T02:00:00.000Z");

function sale(overrides: Partial<SaleRecord>): SaleRecord {
  return {
    checkoutId: "cs_1",
    facilityName: "PicklePlace",
    kind: "club",
    amountCentavos: 79900,
    createdAt: "2026-12-03T02:00:00.000Z",
    ...overrides,
  };
}

function expense(overrides: Partial<ExpenseRecord>): ExpenseRecord {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    vendor: "Supabase",
    amountMinor: 2500,
    currency: "USD",
    paidOn: "2026-12-03",
    note: "Pro plan",
    ...overrides,
  };
}

describe("buildAdminAnalytics", () => {
  it("fills the last six Manila months and keeps pesos apart from dollars", () => {
    const analytics = buildAdminAnalytics(
      [
        sale({
          checkoutId: "club-dec",
          kind: "club",
          amountCentavos: 79900,
          createdAt: "2026-12-03T02:00:00.000Z",
        }),
        sale({
          checkoutId: "day-nov",
          kind: "day",
          amountCentavos: 200000,
          createdAt: "2026-11-10T02:00:00.000Z",
        }),
        sale({
          checkoutId: "old",
          kind: "weekend",
          amountCentavos: 400000,
          createdAt: "2026-06-15T02:00:00.000Z",
        }),
        sale({
          checkoutId: "manila-dec",
          kind: "club",
          amountCentavos: 79900,
          createdAt: "2026-11-30T16:30:00.000Z",
        }),
        sale({
          checkoutId: "bad-date",
          kind: "day",
          amountCentavos: 200000,
          createdAt: "not-a-date",
        }),
      ],
      [
        expense({
          id: "php-dec",
          vendor: "Domain",
          amountMinor: 145000,
          currency: "PHP",
          paidOn: "2026-12-10",
        }),
        expense({
          id: "usd-dec",
          amountMinor: 2500,
          currency: "USD",
          paidOn: "2026-12-03",
        }),
        expense({
          id: "php-oct",
          vendor: "Vercel",
          amountMinor: 200000,
          currency: "PHP",
          paidOn: "2026-10-01",
        }),
        expense({
          id: "old-php",
          vendor: "Old host",
          amountMinor: 99000,
          currency: "PHP",
          paidOn: "2026-06-01",
        }),
        expense({
          id: "bad-day",
          amountMinor: 1000,
          currency: "PHP",
          paidOn: "2026-02-30",
        }),
      ],
      NOW,
    );

    expect(ANALYTICS_MONTHS).toBe(6);
    expect(analytics.months.map((month) => month.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(analytics.months.map((month) => month.label)).toEqual([
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);

    const december = analytics.months[5]!;
    const november = analytics.months[4]!;
    const october = analytics.months[3]!;
    expect(december.salesCentavos).toBe(159800);
    expect(december.paymentCount).toBe(2);
    expect(december.expensePhpMinor).toBe(145000);
    expect(december.expenseUsdMinor).toBe(2500);
    expect(november.salesCentavos).toBe(200000);
    expect(november.paymentCount).toBe(1);
    expect(october.expensePhpMinor).toBe(200000);
    expect(analytics.months[0]!.salesCentavos).toBe(0);

    expect(analytics.windowSalesCentavos).toBe(359800);
    expect(analytics.windowPaymentCount).toBe(3);
    expect(analytics.windowExpensePhpMinor).toBe(345000);
    expect(analytics.windowExpenseUsdMinor).toBe(2500);
    expect(analytics.monthSalesCentavos).toBe(159800);
    expect(analytics.monthExpensePhpMinor).toBe(145000);
    expect(analytics.monthNetPhpCentavos).toBe(14800);
    expect(analytics.salesByKind.club).toEqual({ count: 2, centavos: 159800 });
    expect(analytics.salesByKind.day).toEqual({ count: 1, centavos: 200000 });
    expect(analytics.salesByKind.weekend).toEqual({ count: 0, centavos: 0 });
    expect(analytics.hasUsdExpenses).toBe(true);
    expect(analytics.peakSalesMonth).toBe("2026-11");
  });

  it("reports a negative peso net when PHP expenses exceed sales", () => {
    const analytics = buildAdminAnalytics(
      [sale({ amountCentavos: 79900 })],
      [
        expense({
          amountMinor: 200000,
          currency: "PHP",
          paidOn: "2026-12-04",
        }),
      ],
      NOW,
    );

    expect(analytics.monthNetPhpCentavos).toBe(-120100);
    expect(formatPhpNet(analytics.monthNetPhpCentavos)).toBe("−₱1,201");
    expect(formatPhpNet(14800)).toBe("₱148");
    expect(formatPhpNet(0)).toBe("₱0");
    expect(formatPhpNet(66405 - 145050)).toBe("−₱786.45");
    expect(formatPhpAmount(66405)).toBe("₱664.05");
  });

  it("scales bars against the tallest month and keeps a zero bar flat", () => {
    expect(barPercent(0, 200000)).toBe(0);
    expect(barPercent(100000, 200000)).toBe(50);
    expect(barPercent(200000, 200000)).toBe(100);
    expect(barPercent(50, 0)).toBe(0);
  });
});
