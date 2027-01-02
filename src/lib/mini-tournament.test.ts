import { describe, expect, it } from "vitest";
import { createTournamentEvent, addCategory } from "@/engine/tournament";
import {
  miniOnlyPasses,
  miniSaveIssue,
  miniUpgradeCentavos,
} from "./mini-tournament";

describe("mini tournament", () => {
  it("treats a club as mini-only when every owned pass is a mini day", () => {
    expect(
      miniOnlyPasses([
        { source: "paid", tier: "mini" },
        { source: "paid", tier: "mini" },
      ]),
    ).toBe(true);
    expect(
      miniOnlyPasses([
        { source: "paid", tier: "mini" },
        { source: "club", tier: "major" },
      ]),
    ).toBe(false);
    expect(miniOnlyPasses([{ source: "paid", tier: "major" }])).toBe(false);
    expect(miniOnlyPasses([])).toBe(false);
  });

  it("charges the major-minus-mini difference for each mini date", () => {
    expect(miniUpgradeCentavos(2, 1799, 499)).toBe(260000);
  });

  it("refuses a mini save that adds a 7th used category", () => {
    let previous = createTournamentEvent({ name: "Mini cup" });
    for (const name of [
      "Beginner men",
      "Beginner women",
      "Beginner mixed",
      "Novice men",
      "Novice women",
    ]) {
      previous = addCategory(previous, name, { mini: true });
    }
    const next = {
      ...previous,
      categories: [
        ...previous.categories,
        { ...previous.categories[0]!, id: "category-extra", division: "Open" },
      ],
    };
    expect(miniSaveIssue(previous, next)).toMatch(/6 categories/i);
    expect(miniSaveIssue(previous, previous)).toBeNull();
  });
});
