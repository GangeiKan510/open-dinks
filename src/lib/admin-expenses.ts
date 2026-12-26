import { isCalendarDate, localDateISO } from "@/lib/entitlements";

export const EXPENSE_CURRENCIES = ["PHP", "USD"] as const;
export type ExpenseCurrency = (typeof EXPENSE_CURRENCIES)[number];

export const EXPENSE_ERROR_MESSAGES = {
  vendor: "Enter who you paid.",
  vendorLong: "Keep the vendor under 80 characters.",
  amount: "Enter an amount greater than zero, with up to two decimals.",
  currency: "Choose pesos or dollars.",
  paidOn: "Enter a real payment date.",
  noteLong: "Keep the note under 200 characters.",
  save: "Could not save that expense. Try again.",
  remove: "Could not remove that expense. Try again.",
  load: "Could not load expenses.",
} as const;

export type ExpenseDraft = {
  vendor: string;
  amountMinor: number;
  currency: ExpenseCurrency;
  paidOn: string;
  note: string | null;
};

export type ExpenseRecord = ExpenseDraft & { id: string };

export type ExpenseTotals = Record<ExpenseCurrency, number>;

export type ExpenseSummary = {
  month: ExpenseTotals;
  total: ExpenseTotals;
};

const MAX_AMOUNT_MINOR = 1_000_000_000;

function emptyTotals(): ExpenseTotals {
  return { PHP: 0, USD: 0 };
}

export function isExpenseCurrency(value: unknown): value is ExpenseCurrency {
  return value === "PHP" || value === "USD";
}

function parseAmountMinor(raw: string): number | null {
  const trimmed = raw.trim();
  const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/;
  const plain = /^\d+(\.\d{1,2})?$/;
  if (!grouped.test(trimmed) && !plain.test(trimmed)) return null;
  const cleaned = trimmed.replace(/,/g, "");
  const [majorText, fraction = ""] = cleaned.split(".");
  const major = Number(majorText);
  const minor = major * 100 + Number((fraction + "00").slice(0, 2));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_AMOUNT_MINOR) {
    return null;
  }
  return minor;
}

export function parseExpenseDraft(input: {
  vendor: unknown;
  amount: unknown;
  currency: unknown;
  paidOn: unknown;
  note: unknown;
}): { ok: true; draft: ExpenseDraft } | { ok: false; error: string } {
  const vendor = String(input.vendor ?? "").trim();
  if (!vendor) return { ok: false, error: EXPENSE_ERROR_MESSAGES.vendor };
  if (vendor.length > 80) {
    return { ok: false, error: EXPENSE_ERROR_MESSAGES.vendorLong };
  }

  const amountMinor = parseAmountMinor(String(input.amount ?? ""));
  if (amountMinor == null) {
    return { ok: false, error: EXPENSE_ERROR_MESSAGES.amount };
  }

  if (!isExpenseCurrency(input.currency)) {
    return { ok: false, error: EXPENSE_ERROR_MESSAGES.currency };
  }

  const paidOn = String(input.paidOn ?? "").trim();
  if (!isCalendarDate(paidOn)) {
    return { ok: false, error: EXPENSE_ERROR_MESSAGES.paidOn };
  }

  const note = String(input.note ?? "").trim();
  if (note.length > 200) {
    return { ok: false, error: EXPENSE_ERROR_MESSAGES.noteLong };
  }

  return {
    ok: true,
    draft: {
      vendor,
      amountMinor,
      currency: input.currency,
      paidOn,
      note: note || null,
    },
  };
}

export function formatExpenseAmount(
  amountMinor: number,
  currency: ExpenseCurrency,
): string {
  const major = amountMinor / 100;
  const fractionDigits = amountMinor % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(currency === "PHP" ? "en-PH" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(major);
}

export function formatExpenseMonthTotals(totals: ExpenseTotals): string {
  const parts = EXPENSE_CURRENCIES.filter(
    (currency) => totals[currency] > 0,
  ).map((currency) => formatExpenseAmount(totals[currency], currency));
  return parts.length > 0 ? parts.join(" · ") : formatExpenseAmount(0, "PHP");
}

export function formatExpenseDay(paidOn: string): string {
  if (!isCalendarDate(paidOn)) return "Unknown date";
  const [year, month, day] = paidOn.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

export function summarizeExpenses(
  expenses: ExpenseRecord[],
  now: Date,
  timeZone = "Asia/Manila",
): ExpenseSummary {
  const month = localDateISO(timeZone, now).slice(0, 7);
  const summary: ExpenseSummary = {
    month: emptyTotals(),
    total: emptyTotals(),
  };

  for (const expense of expenses) {
    summary.total[expense.currency] += expense.amountMinor;
    if (expense.paidOn.slice(0, 7) === month) {
      summary.month[expense.currency] += expense.amountMinor;
    }
  }

  return summary;
}
