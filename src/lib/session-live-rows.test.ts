import { describe, expect, it } from "vitest";
import {
  liveRowsAreFresh,
  mergeLiveSessionRefresh,
  type SessionLiveRows,
} from "@/lib/session-live-rows";

const player = { id: "p1" } as unknown as SessionLiveRows["players"][number];
const match = { id: "m1" } as unknown as SessionLiveRows["matches"][number];
const court = { id: "c1" } as unknown as SessionLiveRows["courts"][number];
const pairing = {
  session_id: "s1",
} as unknown as SessionLiveRows["pairings"][number];
const booking = { id: "b1" } as unknown as SessionLiveRows["bookings"][number];
const coaching = {
  id: "k1",
} as unknown as SessionLiveRows["coachingBookings"][number];

const previous = {
  players: [player],
  matches: [match],
  courts: [court],
  pairings: [pairing],
  bookings: [booking],
  coachingBookings: [coaching],
};

function rows(overrides: Partial<SessionLiveRows> = {}): SessionLiveRows {
  return {
    players: [],
    matches: [],
    courts: [],
    pairings: [],
    bookings: [],
    coachingBookings: [],
    playersFresh: true,
    matchesFresh: true,
    courtsFresh: true,
    pairingsFresh: true,
    bookingsFresh: true,
    coachingBookingsFresh: true,
    ...overrides,
  };
}

describe("mergeLiveSessionRefresh", () => {
  it("keeps the live roster when a players or matches read fails", () => {
    expect(
      mergeLiveSessionRefresh(
        previous,
        rows({ playersFresh: false, matchesFresh: false }),
      ),
    ).toMatchObject({
      players: previous.players,
      matches: previous.matches,
    });
  });

  it("keeps bookings when that read fails", () => {
    expect(
      mergeLiveSessionRefresh(previous, rows({ bookingsFresh: false }))
        .bookings,
    ).toEqual(previous.bookings);
  });

  it("keeps coaching holds when that read fails", () => {
    expect(
      mergeLiveSessionRefresh(previous, rows({ coachingBookingsFresh: false }))
        .coachingBookings,
    ).toEqual(previous.coachingBookings);
  });

  it("replaces the roster when the reads succeed, including an empty session", () => {
    expect(mergeLiveSessionRefresh(previous, rows())).toEqual({
      players: [],
      matches: [],
      courts: previous.courts,
      pairings: [],
      bookings: [],
      coachingBookings: [],
    });
  });
});

describe("liveRowsAreFresh", () => {
  it("rejects a persist read that lost players or matches", () => {
    expect(liveRowsAreFresh(rows({ playersFresh: false }))).toBe(false);
    expect(liveRowsAreFresh(rows({ matchesFresh: false }))).toBe(false);
    expect(liveRowsAreFresh(rows({ coachingBookingsFresh: false }))).toBe(
      false,
    );
    expect(liveRowsAreFresh(rows())).toBe(true);
  });
});
