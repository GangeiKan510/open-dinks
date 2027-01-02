import { describe, expect, it } from "vitest";
import { checkoutDescription } from "./discounts";
import {
  clubCheckoutBase,
  miniUpgradeCheckoutBase,
  subscriptionCheckoutBase,
  tournamentCheckoutBase,
} from "./checkout-copy";
import { CLUB_ANNUAL_CENTAVOS, CLUB_PRICE_CENTAVOS } from "./entitlements";

describe("checkout breakdown", () => {
  it("names the open play month and the peso amount", () => {
    expect(clubCheckoutBase()).toBe(
      "Picklrz open play month: open play and booking, ₱699.",
    );
  });

  it("names the club month and club year with the catalog peso amounts", () => {
    expect(subscriptionCheckoutBase("events", CLUB_PRICE_CENTAVOS)).toBe(
      "Picklrz club month: open play, booking, and 9 tournament days, ₱4,999.",
    );
    expect(subscriptionCheckoutBase("events_year", CLUB_ANNUAL_CENTAVOS)).toBe(
      "Picklrz club year: open play, booking, and 9 tournament days each month, ₱45,000.",
    );
  });

  it("names a mini day with the mini rate", () => {
    expect(tournamentCheckoutBase(["2026-11-20"], 499, "mini")).toBe(
      "Picklrz mini tournament: 1 day × ₱499 on 2026-11-20.",
    );
  });

  it("names a mini upgrade with the day difference", () => {
    expect(miniUpgradeCheckoutBase(["2026-11-20", "2026-11-22"], 1300)).toBe(
      "Picklrz mini upgrade: 2 days × ₱1,300 on 2026-11-20, 2026-11-22.",
    );
  });

  it("shows the day rate and each date", () => {
    expect(tournamentCheckoutBase(["2026-11-20"])).toBe(
      "Picklrz tournament: 1 day × ₱1,799 on 2026-11-20.",
    );
    expect(
      tournamentCheckoutBase(["2026-11-20", "2026-11-22", "2026-11-25"]),
    ).toBe(
      "Picklrz tournament: 3 days × ₱1,799 on 2026-11-20, 2026-11-22, 2026-11-25.",
    );
  });

  it("keeps the same day rate for a four-day purchase", () => {
    expect(
      tournamentCheckoutBase([
        "2026-11-20",
        "2026-11-21",
        "2026-11-22",
        "2026-11-23",
      ]),
    ).toBe(
      "Picklrz tournament: 4 days × ₱1,799 on 2026-11-20, 2026-11-21, 2026-11-22, 2026-11-23.",
    );
  });

  it("keeps the list price in the description when a code lowers the charge", () => {
    const base = tournamentCheckoutBase([
      "2026-11-20",
      "2026-11-22",
      "2026-11-25",
    ]);
    expect(
      checkoutDescription({
        base,
        listCentavos: 539700,
        dueCentavos: 485730,
        code: "EARLY",
      }),
    ).toBe(
      "Picklrz tournament: 3 days × ₱1,799 on 2026-11-20, 2026-11-22, 2026-11-25. ₱5,397 less ₱539.70 with EARLY.",
    );
  });
});
