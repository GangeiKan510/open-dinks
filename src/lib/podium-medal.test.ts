import { describe, expect, it } from "vitest";
import { PODIUM_MEDAL_MARK } from "@/lib/podium-medal";

describe("PODIUM_MEDAL_MARK", () => {
  it("uses the gold, silver, and bronze medal emojis", () => {
    expect(PODIUM_MEDAL_MARK.gold).toEqual({
      emoji: "🥇",
      label: "Gold medal",
    });
    expect(PODIUM_MEDAL_MARK.silver).toEqual({
      emoji: "🥈",
      label: "Silver medal",
    });
    expect(PODIUM_MEDAL_MARK.bronze).toEqual({
      emoji: "🥉",
      label: "Bronze medal",
    });
  });
});
