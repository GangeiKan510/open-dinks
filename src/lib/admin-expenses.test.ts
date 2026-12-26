import { describe, expect, it } from "vitest";
import {
  EXPENSE_ERROR_MESSAGES,
  formatExpenseAmount,
  formatExpenseMonthTotals,
  parseExpenseDraft,
  summarizeExpenses,
  type ExpenseRecord,
} from "@/lib/admin-expenses";

const NOW = new Date("2026-12-18T02:00:00.000Z");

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

describe("parseExpenseDraft", () => {
  it("accepts a vendor, amount, currency, date, and optional note", () => {
    expect(
      parseExpenseDraft({
        vendor: "  Supabase  ",
        amount: "25.00",
        currency: "USD",
        paidOn: "2026-12-03",
        note: "  Pro plan  ",
      }),
    ).toEqual({
      ok: true,
      draft: {
        vendor: "Supabase",
        amountMinor: 2500,
        currency: "USD",
        paidOn: "2026-12-03",
        note: "Pro plan",
      },
    });
  });

  it("stores pesos as centavos and drops a blank note", () => {
    expect(
      parseExpenseDraft({
        vendor: "Vercel",
        amount: "1,450.50",
        currency: "PHP",
        paidOn: "2026-12-01",
        note: "   ",
      }),
    ).toEqual({
      ok: true,
      draft: {
        vendor: "Vercel",
        amountMinor: 145050,
        currency: "PHP",
        paidOn: "2026-12-01",
        note: null,
      },
    });
  });

  it("rejects a blank vendor, a zero amount, and an overflow date", () => {
    expect(
      parseExpenseDraft({
        vendor: "  ",
        amount: "25",
        currency: "USD",
        paidOn: "2026-12-03",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.vendor });
    expect(
      parseExpenseDraft({
        vendor: "Supabase",
        amount: "0",
        currency: "USD",
        paidOn: "2026-12-03",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.amount });
    expect(
      parseExpenseDraft({
        vendor: "Supabase",
        amount: "25.999",
        currency: "USD",
        paidOn: "2026-12-03",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.amount });
    expect(
      parseExpenseDraft({
        vendor: "Supabase",
        amount: "25,50",
        currency: "USD",
        paidOn: "2026-12-03",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.amount });
    expect(
      parseExpenseDraft({
        vendor: "Supabase",
        amount: "25",
        currency: "EUR",
        paidOn: "2026-12-03",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.currency });
    expect(
      parseExpenseDraft({
        vendor: "Supabase",
        amount: "25",
        currency: "USD",
        paidOn: "2026-02-30",
        note: "",
      }),
    ).toEqual({ ok: false, error: EXPENSE_ERROR_MESSAGES.paidOn });
  });
});

describe("summarizeExpenses", () => {
  it("keeps peso and dollar totals apart and isolates the Manila month", () => {
    const summary = summarizeExpenses(
      [
        expense({ amountMinor: 2500, currency: "USD", paidOn: "2026-12-03" }),
        expense({
          id: "22222222-2222-4222-8222-222222222222",
          vendor: "Domain",
          amountMinor: 145000,
          currency: "PHP",
          paidOn: "2026-12-10",
          note: null,
        }),
        expense({
          id: "33333333-3333-4333-8333-333333333333",
          amountMinor: 2500,
          currency: "USD",
          paidOn: "2026-11-03",
        }),
      ],
      NOW,
    );

    expect(summary.month).toEqual({ PHP: 145000, USD: 2500 });
    expect(summary.total).toEqual({ PHP: 145000, USD: 5000 });
    expect(formatExpenseAmount(2500, "USD")).toBe("$25");
    expect(formatExpenseAmount(2550, "USD")).toBe("$25.50");
    expect(formatExpenseAmount(145000, "PHP")).toBe("₱1,450");
    expect(formatExpenseAmount(145050, "PHP")).toBe("₱1,450.50");
    expect(formatExpenseMonthTotals(summary.month)).toBe("₱1,450 · $25");
    expect(formatExpenseMonthTotals({ PHP: 0, USD: 0 })).toBe("₱0");
  });
});
