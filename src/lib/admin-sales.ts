import {
  CLUB_ANNUAL_CENTAVOS,
  CLUB_PRICE_CENTAVOS,
  OPEN_PLAY_ANNUAL_CENTAVOS,
  OPEN_PLAY_PRICE_CENTAVOS,
  MINI_TOURNAMENT_DAY_CENTAVOS,
  MINI_TOURNAMENT_DAY_PHP,
  TOURNAMENT_DAY_CENTAVOS,
  TOURNAMENT_DAY_PHP,
  TOURNAMENT_WEEKEND_CENTAVOS,
  localDateISO,
} from "@/lib/entitlements";

export const SALE_KINDS = [
  "club",
  "club_year",
  "events",
  "events_year",
  "day",
  "mini",
  "mini_upgrade",
  "weekend",
] as const;

export type SaleKind = (typeof SALE_KINDS)[number];

export type SaleRecord = {
  checkoutId: string;
  facilityName: string;
  kind: SaleKind;
  amountCentavos: number | null;
  createdAt: string;
};

export type SalesSummary = {
  totalCentavos: number;
  monthCentavos: number;
  byKind: Record<SaleKind, { count: number; centavos: number }>;
};

const KIND_CENTAVOS: Record<SaleKind, number> = {
  club: OPEN_PLAY_PRICE_CENTAVOS,
  club_year: OPEN_PLAY_ANNUAL_CENTAVOS,
  events: CLUB_PRICE_CENTAVOS,
  events_year: CLUB_ANNUAL_CENTAVOS,
  day: TOURNAMENT_DAY_CENTAVOS,
  mini: MINI_TOURNAMENT_DAY_CENTAVOS,
  mini_upgrade: (TOURNAMENT_DAY_PHP - MINI_TOURNAMENT_DAY_PHP) * 100,
  weekend: TOURNAMENT_WEEKEND_CENTAVOS,
};

export function isSaleKind(value: string): value is SaleKind {
  return (SALE_KINDS as readonly string[]).includes(value);
}

export function isSubscriptionSale(kind: SaleKind): boolean {
  return (
    kind !== "day" &&
    kind !== "mini" &&
    kind !== "mini_upgrade" &&
    kind !== "weekend"
  );
}

export function catalogCentavos(kind: SaleKind): number {
  return KIND_CENTAVOS[kind];
}

/** Stored centavos win. Older rows fall back to the catalog price for that kind. */
export function paymentAmountCentavos(sale: {
  kind: SaleKind;
  amountCentavos: number | null;
}): number {
  if (
    typeof sale.amountCentavos === "number" &&
    Number.isFinite(sale.amountCentavos) &&
    sale.amountCentavos >= 0
  ) {
    return sale.amountCentavos;
  }
  return catalogCentavos(sale.kind);
}

export function formatCentavos(centavos: number): string {
  const rounded = Math.round(centavos);
  const fractionDigits = rounded % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(rounded / 100);
}

export function saleKindLabel(kind: SaleKind): string {
  if (kind === "club") return "Open play month";
  if (kind === "club_year") return "Open play year";
  if (kind === "events") return "Club month";
  if (kind === "events_year") return "Club year";
  if (kind === "day") return "Tournament day";
  if (kind === "mini") return "Mini day";
  if (kind === "mini_upgrade") return "Mini upgrade";
  return "Four tournament days";
}

function emptyKindTotals(): SalesSummary["byKind"] {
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

export function summarizeSales(
  sales: SaleRecord[],
  now: Date,
  timeZone = "Asia/Manila",
): SalesSummary {
  const month = localDateISO(timeZone, now).slice(0, 7);
  const summary: SalesSummary = {
    totalCentavos: 0,
    monthCentavos: 0,
    byKind: emptyKindTotals(),
  };

  for (const sale of sales) {
    const amount = paymentAmountCentavos(sale);
    const created = new Date(sale.createdAt);
    summary.totalCentavos += amount;
    summary.byKind[sale.kind].count += 1;
    summary.byKind[sale.kind].centavos += amount;
    if (
      !Number.isNaN(created.getTime()) &&
      localDateISO(timeZone, created).slice(0, 7) === month
    ) {
      summary.monthCentavos += amount;
    }
  }

  return summary;
}
