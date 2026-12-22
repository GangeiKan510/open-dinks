import { describe, expect, it } from "vitest";
import {
  isLiveView,
  liveTeamsTabLabel,
  resolveDeskCategoryId,
  resolveLiveView,
} from "@/lib/tournament-live-view";

describe("resolveLiveView", () => {
  it("keeps Teams open during groups and finals", () => {
    expect(resolveLiveView("groups", "teams")).toBe("teams");
    expect(resolveLiveView("bracket", "teams")).toBe("teams");
  });

  it("keeps Category Settings open during groups and finals", () => {
    expect(resolveLiveView("groups", "settings")).toBe("settings");
    expect(resolveLiveView("bracket", "settings")).toBe("settings");
  });

  it("opens Finals by default once the knockout starts", () => {
    expect(resolveLiveView("bracket", null)).toBe("bracket");
    expect(resolveLiveView("groups", null)).toBe("groups");
  });
});

describe("liveTeamsTabLabel", () => {
  it("names the tab Teams for doubles and Players for singles", () => {
    expect(liveTeamsTabLabel("doubles")).toBe("Teams");
    expect(liveTeamsTabLabel("singles")).toBe("Players");
  });
});

describe("resolveDeskCategoryId", () => {
  it("keeps this screen on its category when the draw updates", () => {
    expect(resolveDeskCategoryId(["open", "mixed"], "mixed", "open")).toBe(
      "mixed",
    );
  });

  it("falls back when the selected category was removed", () => {
    expect(resolveDeskCategoryId(["open"], "mixed", "open")).toBe("open");
    expect(resolveDeskCategoryId(["mixed"], "gone", "also-gone")).toBe("mixed");
  });
});

describe("isLiveView", () => {
  it("accepts the four live desk tabs", () => {
    expect(isLiveView("teams")).toBe(true);
    expect(isLiveView("settings")).toBe(true);
    expect(isLiveView("roster")).toBe(false);
  });
});
