import type { SupabaseClient } from "@supabase/supabase-js";
import { sessionBookingWindow } from "@/lib/bookings";
import {
  bookingsFromPublicBusyRanges,
  isBookingReadDenied,
} from "@/lib/public-session-holds";
import type { Database } from "@/lib/supabase/database.types";

export type AppSupabaseClient = SupabaseClient<Database>;

type SessionPlayerRow = Database["public"]["Tables"]["session_players"]["Row"];
type MatchRow = Database["public"]["Tables"]["matches"]["Row"];
type CourtRow = Database["public"]["Tables"]["courts"]["Row"];
type PairingRow = Database["public"]["Tables"]["pairing_history"]["Row"];
type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];
type CoachingBookingRow =
  Database["public"]["Tables"]["coaching_bookings"]["Row"];

export type SessionLiveRows = {
  players: SessionPlayerRow[];
  matches: MatchRow[];
  courts: CourtRow[];
  pairings: PairingRow[];
  bookings: BookingRow[];
  coachingBookings: CoachingBookingRow[];
  playersFresh: boolean;
  matchesFresh: boolean;
  courtsFresh: boolean;
  pairingsFresh: boolean;
  bookingsFresh: boolean;
  coachingBookingsFresh: boolean;
};

export function liveRowsAreFresh(
  rows: Pick<
    SessionLiveRows,
    | "playersFresh"
    | "matchesFresh"
    | "courtsFresh"
    | "pairingsFresh"
    | "bookingsFresh"
    | "coachingBookingsFresh"
  >,
): boolean {
  return (
    rows.playersFresh &&
    rows.matchesFresh &&
    rows.courtsFresh &&
    rows.pairingsFresh &&
    rows.bookingsFresh &&
    rows.coachingBookingsFresh
  );
}

/** Keep the last good roster when a poll or realtime read fails. */
export function mergeLiveSessionRefresh<
  T extends {
    players: SessionPlayerRow[];
    matches: MatchRow[];
    courts: CourtRow[];
    pairings: PairingRow[];
    bookings: BookingRow[];
    coachingBookings: CoachingBookingRow[];
  },
>(
  prev: T,
  rows: SessionLiveRows,
): Pick<
  T,
  | "players"
  | "matches"
  | "courts"
  | "pairings"
  | "bookings"
  | "coachingBookings"
> {
  return {
    players: rows.playersFresh ? rows.players : prev.players,
    matches: rows.matchesFresh ? rows.matches : prev.matches,
    // A signed-out refresh cannot see court rows until the public policy
    // is applied. Keep the names the server already loaded.
    courts:
      rows.courtsFresh && rows.courts.length > 0 ? rows.courts : prev.courts,
    pairings: rows.pairingsFresh ? rows.pairings : prev.pairings,
    // A failed bookings read must not replace the host's names with "Reserved".
    bookings: rows.bookingsFresh ? rows.bookings : prev.bookings,
    coachingBookings: rows.coachingBookingsFresh
      ? rows.coachingBookings
      : prev.coachingBookings,
  };
}

export async function loadSessionLiveRows(
  supabase: AppSupabaseClient,
  session: { id: string; venue_id: string },
  options?: { blockCourtsOnBookingError?: boolean },
): Promise<SessionLiveRows> {
  const bookingWindow = sessionBookingWindow();
  const [
    playersResult,
    matchesResult,
    courtsResult,
    pairingsResult,
    bookingsResult,
    coachingResult,
  ] = await Promise.all([
    supabase.from("session_players").select("*").eq("session_id", session.id),
    supabase.from("matches").select("*").eq("session_id", session.id),
    supabase
      .from("courts")
      .select("*")
      .eq("venue_id", session.venue_id)
      .order("sort_order"),
    supabase.from("pairing_history").select("*").eq("session_id", session.id),
    supabase
      .from("bookings")
      .select("*")
      .eq("venue_id", session.venue_id)
      .eq("status", "confirmed")
      .gt("ends_at", bookingWindow.from)
      .lt("starts_at", bookingWindow.to)
      .order("starts_at"),
    supabase
      .from("coaching_bookings")
      .select("*")
      .eq("venue_id", session.venue_id)
      .eq("status", "confirmed")
      .gt("ends_at", bookingWindow.from)
      .lt("starts_at", bookingWindow.to)
      .order("starts_at"),
  ]);

  // A missing grant is the signed-out case: show the court as reserved without
  // the booker's name. Any other failure stays stale so a host refresh does
  // not replace real names with "Reserved". The host save path can still block
  // the court from those public times.
  const denied =
    bookingsResult.error != null && isBookingReadDenied(bookingsResult.error);
  const blockOnError =
    bookingsResult.error != null && options?.blockCourtsOnBookingError;
  const fallbackHolds =
    denied || blockOnError
      ? await publicCourtHolds(supabase, session.venue_id, bookingWindow)
      : null;
  const bookings = fallbackHolds
    ? fallbackHolds.holds
    : (bookingsResult.data ?? []);

  return {
    players: playersResult.data ?? [],
    matches: matchesResult.data ?? [],
    courts: courtsResult.data ?? [],
    pairings: pairingsResult.data ?? [],
    bookings,
    coachingBookings: coachingResult.error ? [] : (coachingResult.data ?? []),
    playersFresh: playersResult.error == null,
    matchesFresh: matchesResult.error == null,
    courtsFresh: courtsResult.error == null,
    pairingsFresh: pairingsResult.error == null,
    bookingsFresh: fallbackHolds
      ? fallbackHolds.fresh
      : bookingsResult.error == null,
    coachingBookingsFresh: coachingResult.error == null,
  };
}

async function publicCourtHolds(
  supabase: AppSupabaseClient,
  venueId: string,
  bookingWindow: { from: string; to: string },
): Promise<{
  holds: SessionLiveRows["bookings"];
  fresh: boolean;
}> {
  const { data, error } = await supabase.rpc("get_court_busy_ranges", {
    p_venue_id: venueId,
    p_from: bookingWindow.from,
    p_to: bookingWindow.to,
  });
  if (error) return { holds: [], fresh: false };
  return {
    holds: bookingsFromPublicBusyRanges(venueId, data ?? []),
    fresh: true,
  };
}
