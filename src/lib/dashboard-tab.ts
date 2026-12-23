export const DASHBOARD_SETTINGS_HREF = "/dashboard?tab=settings#courts";

export type DashboardTab = "play" | "bookings" | "settings";

/** Open Settings from a deep link; otherwise keep the usual first tab. */
export function dashboardTabFromSearch(
  tab: string | undefined,
  showOpenPlay: boolean,
  showBooking: boolean,
): DashboardTab {
  if (tab === "settings") return "settings";
  if (tab === "bookings" && showBooking) return "bookings";
  if (tab === "play" && showOpenPlay) return "play";
  if (showOpenPlay) return "play";
  if (showBooking) return "bookings";
  return "settings";
}
