import { describe, expect, it } from "vitest";
import {
  publicBoardThemeRequest,
  shouldRefreshAuthSession,
  shouldSyncVisitorTheme,
} from "./middleware-paths";

describe("publicBoardThemeRequest", () => {
  it("reads the token from shared session and tournament boards", () => {
    expect(publicBoardThemeRequest("/s/abc")).toEqual({
      kind: "session",
      token: "abc",
    });
    expect(publicBoardThemeRequest("/s/abc/board")).toEqual({
      kind: "session",
      token: "abc",
    });
    expect(publicBoardThemeRequest("/s/abc/host")).toEqual({
      kind: "session",
      token: "abc",
    });
    expect(publicBoardThemeRequest("/tournament/board/xyz")).toEqual({
      kind: "tournament-board",
      token: "xyz",
    });
    expect(publicBoardThemeRequest("/tournament/umpire/xyz")).toEqual({
      kind: "tournament-umpire",
      token: "xyz",
    });
  });

  it("leaves account pages on the visitor theme cookie", () => {
    expect(publicBoardThemeRequest("/dashboard")).toBeNull();
    expect(publicBoardThemeRequest("/tournament/board")).toBeNull();
    expect(publicBoardThemeRequest("/s/abc/board/extra")).toBeNull();
  });
});

describe("shouldSyncVisitorTheme", () => {
  it("stores the signed-in theme on account pages and the host console", () => {
    expect(shouldSyncVisitorTheme("/dashboard")).toBe(true);
    expect(shouldSyncVisitorTheme("/s/abc/host")).toBe(true);
  });

  it("does not store the host theme on a public board", () => {
    expect(shouldSyncVisitorTheme("/s/abc")).toBe(false);
    expect(shouldSyncVisitorTheme("/s/abc/board")).toBe(false);
    expect(shouldSyncVisitorTheme("/tournament/board/xyz")).toBe(false);
    expect(shouldSyncVisitorTheme("/tournament/umpire/xyz")).toBe(false);
  });
});

describe("shouldRefreshAuthSession", () => {
  it("skips the marketing home page and public boards", () => {
    expect(shouldRefreshAuthSession("/")).toBe(false);
    expect(shouldRefreshAuthSession("/tournament/board")).toBe(false);
    expect(shouldRefreshAuthSession("/tournament/board/abc")).toBe(false);
    expect(shouldRefreshAuthSession("/tournament/umpire")).toBe(false);
    expect(shouldRefreshAuthSession("/tournament/umpire/abc")).toBe(false);
    expect(shouldRefreshAuthSession("/s/abc")).toBe(false);
    expect(shouldRefreshAuthSession("/s/abc/board")).toBe(false);
    expect(shouldRefreshAuthSession("/robots.txt")).toBe(false);
    expect(shouldRefreshAuthSession("/sitemap.xml")).toBe(false);
  });

  it("refreshes cookies on signed-in and booking routes", () => {
    expect(shouldRefreshAuthSession("/tournament")).toBe(true);
    expect(shouldRefreshAuthSession("/dashboard")).toBe(true);
    expect(shouldRefreshAuthSession("/login")).toBe(true);
    expect(shouldRefreshAuthSession("/book/pickle-grounds")).toBe(true);
    expect(shouldRefreshAuthSession("/s/abc/host")).toBe(true);
  });
});
