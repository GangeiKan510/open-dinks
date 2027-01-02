import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLAN_CATALOG,
  clubPriceCentavos,
  parsePlanPricePhp,
  planCatalogFromRow,
} from "./platform-catalog";

describe("plan prices", () => {
  it("accepts a whole peso amount inside the cap", () => {
    expect(parsePlanPricePhp("799")).toBe(799);
    expect(parsePlanPricePhp(2000)).toBe(2000);
    expect(parsePlanPricePhp("0")).toBeNull();
    expect(parsePlanPricePhp("100001")).toBeNull();
    expect(parsePlanPricePhp("12.5")).toBeNull();
    expect(parsePlanPricePhp("")).toBeNull();
  });

  it("keeps a valid price and falls back when a column is missing", () => {
    expect(
      planCatalogFromRow({
        open_play_monthly_php: 699,
        open_play_annual_php: 6990,
        club_monthly_php: 4500,
        club_annual_php: 45000,
        tournament_day_php: null,
        show_open_play: true,
        show_booking: true,
        show_tournament: false,
      }),
    ).toEqual({
      openPlayMonthlyPhp: 699,
      openPlayAnnualPhp: 6990,
      clubMonthlyPhp: 4500,
      clubAnnualPhp: 45000,
      tournamentDayPhp: DEFAULT_PLAN_CATALOG.tournamentDayPhp,
      tournamentMiniDayPhp: DEFAULT_PLAN_CATALOG.tournamentMiniDayPhp,
      openPlay: true,
      booking: true,
      tournament: false,
    });
    expect(planCatalogFromRow(null)).toEqual(DEFAULT_PLAN_CATALOG);
    expect(clubPriceCentavos({ clubMonthlyPhp: 4999 })).toBe(499900);
    expect(DEFAULT_PLAN_CATALOG.openPlayMonthlyPhp).toBe(699);
    expect(DEFAULT_PLAN_CATALOG.clubMonthlyPhp).toBe(4999);
    expect(DEFAULT_PLAN_CATALOG.clubAnnualPhp).toBe(45000);
    expect(DEFAULT_PLAN_CATALOG.tournamentDayPhp).toBe(1799);
    expect(DEFAULT_PLAN_CATALOG.tournamentMiniDayPhp).toBe(499);
  });
});
