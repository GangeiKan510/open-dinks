import { formatCheckoutPesos } from "@/lib/discounts";
import {
  OPEN_PLAY_PRICE_CENTAVOS,
  TOURNAMENT_DAY_PHP,
  TOURNAMENT_VOLUME_MIN_DAYS,
  tournamentDayRatePhp,
  type SubscriptionKind,
} from "@/lib/entitlements";

/** One open play month, with the price the amount column will show. */
export function clubCheckoutBase(
  clubCentavos: number = OPEN_PLAY_PRICE_CENTAVOS,
): string {
  return `Picklrz open play month: open play and booking, ${formatCheckoutPesos(clubCentavos)}.`;
}

export function subscriptionCheckoutBase(
  kind: SubscriptionKind,
  centavos: number,
): string {
  if (kind === "club") return clubCheckoutBase(centavos);
  if (kind === "club_year") {
    return `Picklrz open play year: open play and booking, ${formatCheckoutPesos(centavos)}.`;
  }
  if (kind === "events") {
    return `Picklrz club month: open play, booking, and 9 tournament days, ${formatCheckoutPesos(centavos)}.`;
  }
  return `Picklrz club year: open play, booking, and 9 tournament days each month, ${formatCheckoutPesos(centavos)}.`;
}

/** Days times the rate, then the dates. Volume rate says what the shorter rate was. */
export function tournamentCheckoutBase(
  dates: readonly string[],
  dayPhp: number = TOURNAMENT_DAY_PHP,
  tier: "mini" | "major" = "major",
): string {
  const count = dates.length;
  const rate = formatCheckoutPesos(dayPhp * 100);
  const dayWord = count === 1 ? "day" : "days";
  const shortRate = tournamentDayRatePhp(1);
  const volume =
    tier === "major" && tournamentDayRatePhp(count) < shortRate
      ? ` (${formatCheckoutPesos(TOURNAMENT_DAY_PHP * 100)} a day through ${TOURNAMENT_VOLUME_MIN_DAYS - 1})`
      : "";
  const label = tier === "mini" ? "mini tournament" : "tournament";
  return `Picklrz ${label}: ${count} ${dayWord} × ${rate}${volume} on ${dates.join(", ")}.`;
}

export function miniUpgradeCheckoutBase(
  dates: readonly string[],
  differencePhp: number,
): string {
  const count = dates.length;
  const dayWord = count === 1 ? "day" : "days";
  return `Picklrz mini upgrade: ${count} ${dayWord} × ${formatCheckoutPesos(differencePhp * 100)} on ${dates.join(", ")}.`;
}
