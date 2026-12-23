import { describe, expect, it } from "vitest";
import {
  DASHBOARD_SETTINGS_HREF,
  dashboardTabFromSearch,
} from "@/lib/dashboard-tab";

describe("dashboardTabFromSearch", () => {
  it("opens Settings when the courts helper links there", () => {
    expect(DASHBOARD_SETTINGS_HREF).toBe("/dashboard?tab=settings#courts");
    expect(dashboardTabFromSearch("settings", true, true)).toBe("settings");
  });

  it("keeps the usual dashboard tab when the query is missing or unknown", () => {
    expect(dashboardTabFromSearch(undefined, true, true)).toBe("play");
    expect(dashboardTabFromSearch("nope", true, false)).toBe("play");
    expect(dashboardTabFromSearch(undefined, false, true)).toBe("bookings");
    expect(dashboardTabFromSearch(undefined, false, false)).toBe("settings");
  });

  it("ignores a bookings or play tab the plan does not include", () => {
    expect(dashboardTabFromSearch("bookings", true, false)).toBe("play");
    expect(dashboardTabFromSearch("play", false, true)).toBe("bookings");
  });
});
