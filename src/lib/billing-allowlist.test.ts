import { describe, expect, it } from "vitest";
import { ADMIN_ERROR_MESSAGES } from "@/lib/admin-messages";
import { parseAllowlistEmail } from "@/lib/billing-allowlist";
import {
  resolveFeatureAccess,
  withBillingAllowlist,
  type BillingSnapshot,
} from "@/lib/entitlements";

const NOW = new Date("2026-11-18T06:00:00.000Z");

function locked(): BillingSnapshot {
  return {
    now: NOW,
    timeZone: "Asia/Manila",
    trialEndsAt: null,
    clubStatus: "none",
    clubPeriodEnd: null,
    passes: [],
    choiceMade: false,
  };
}

describe("parseAllowlistEmail", () => {
  it("stores a trimmed lowercase email", () => {
    expect(parseAllowlistEmail("  Host@Club.com ")).toEqual({
      ok: true,
      email: "host@club.com",
    });
  });

  it("rejects a blank or incomplete email", () => {
    expect(parseAllowlistEmail("  ")).toEqual({
      ok: false,
      error: ADMIN_ERROR_MESSAGES.email,
    });
    expect(parseAllowlistEmail("host@club")).toEqual({
      ok: false,
      error: ADMIN_ERROR_MESSAGES.email,
    });
  });
});

describe("withBillingAllowlist", () => {
  it("opens club and tournament use without a payment or a plan choice", () => {
    const access = withBillingAllowlist(resolveFeatureAccess(locked()));

    expect(access.comped).toBe(true);
    expect(access.awaitingPlanChoice).toBe(false);
    expect(access.openPlay).toBe(true);
    expect(access.booking).toBe(true);
    expect(access.tournament).toBe(true);
    expect(access.tournamentSetup).toBe(true);
    expect(access.phase).toBe("active");
    expect(access.ownedTournamentDates).toEqual([]);
    expect(access.clubPeriodEnd).toBeNull();
  });

  it("leaves a normal account locked", () => {
    const access = resolveFeatureAccess(locked());
    expect(access.comped).toBe(false);
    expect(access.awaitingPlanChoice).toBe(true);
    expect(access.openPlay).toBe(false);
    expect(access.tournament).toBe(false);
  });
});
