import { describe, expect, it } from "vitest";
import {
  commitCategory,
  createTournament,
  createTournamentEvent,
  setCategoryFormat,
  setDrawSettings,
} from "@/engine/tournament";
import { mergeDirectorSave } from "@/lib/director-merge";
import { followDirectorSave } from "@/lib/director-save-queue";

function setupEvent(format: "doubles" | "singles" = "singles") {
  const category = {
    ...createTournament({ division: "Smoke Test Category" }),
    format,
  };
  return {
    ...createTournamentEvent({ name: "LGU Mayor's Cup" }),
    categories: [category],
    activeCategoryId: category.id,
  };
}

describe("followDirectorSave", () => {
  it("shows the saved tournament when nothing newer is waiting", () => {
    const saved = setupEvent("doubles");
    expect(followDirectorSave(saved, null)).toEqual({
      display: saved,
      pendingBase: null,
    });
  });

  it("keeps a newer setup edit on screen and rebases it onto the save that landed", () => {
    const saved = setupEvent("doubles");
    const pending = commitCategory(
      saved,
      saved.activeCategoryId,
      setCategoryFormat(saved.categories[0]!, "singles"),
    );

    expect(followDirectorSave(saved, pending)).toEqual({
      display: pending,
      pendingBase: saved,
    });
  });
});

describe("setup merge after an in-flight save", () => {
  it("drops a revert when the queued save still uses the original base", () => {
    const original = setupEvent("singles");
    const withWild = commitCategory(
      original,
      original.activeCategoryId,
      setDrawSettings(original.categories[0]!, { knockoutFill: "wildcard" }),
    );
    const reverted = commitCategory(
      withWild,
      withWild.activeCategoryId,
      setDrawSettings(withWild.categories[0]!, { knockoutFill: "bye" }),
    );

    const merged = mergeDirectorSave(original, reverted, withWild);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.knockoutFill).toBe("wildcard");
  });

  it("keeps the latest format click when the base is the save that just landed", () => {
    const saved = setupEvent("doubles");
    const local = commitCategory(
      saved,
      saved.activeCategoryId,
      setCategoryFormat(saved.categories[0]!, "singles"),
    );

    const merged = mergeDirectorSave(saved, local, saved);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.format).toBe("singles");
  });

  it("keeps the latest open-spot click when the base is the save that just landed", () => {
    const saved = setupEvent("singles");
    const withWild = commitCategory(
      saved,
      saved.activeCategoryId,
      setDrawSettings(saved.categories[0]!, { knockoutFill: "wildcard" }),
    );
    const local = commitCategory(
      withWild,
      withWild.activeCategoryId,
      setDrawSettings(withWild.categories[0]!, { knockoutFill: "bye" }),
    );

    const merged = mergeDirectorSave(withWild, local, withWild);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.event.categories[0]!.knockoutFill).toBe("bye");
  });
});
