export type LiveView = "groups" | "bracket" | "settings" | "teams";

export function isLiveView(value: string): value is LiveView {
  return (
    value === "groups" ||
    value === "bracket" ||
    value === "settings" ||
    value === "teams"
  );
}

/** Settings and Teams stay open in either live phase. Other picks follow the draw. */
export function resolveLiveView(
  phase: "setup" | "groups" | "bracket",
  picked: LiveView | null,
): LiveView {
  if (picked === "settings" || picked === "teams") return picked;
  if (phase === "bracket") {
    if (picked === "groups" || picked === "bracket") return picked;
    return "bracket";
  }
  return "groups";
}

export function liveTeamsTabLabel(format: "singles" | "doubles"): string {
  return format === "singles" ? "Players" : "Teams";
}

/** Keep this screen on its category when another device updates the draw. */
export function resolveDeskCategoryId(
  categoryIds: readonly string[],
  selectedId: string,
  fallbackId: string,
): string {
  if (categoryIds.includes(selectedId)) return selectedId;
  if (categoryIds.includes(fallbackId)) return fallbackId;
  return categoryIds[0] ?? selectedId;
}
