/** Forwarded so the root layout can paint a shared board with the host theme. */
export const PATHNAME_HEADER = "x-picklrz-pathname";

export type PublicBoardThemeRequest =
  | { kind: "session"; token: string }
  | { kind: "tournament-board"; token: string }
  | { kind: "tournament-umpire"; token: string };

/** Shared boards follow the host account, not the visitor theme cookie. */
export function publicBoardThemeRequest(
  pathname: string,
): PublicBoardThemeRequest | null {
  const session = pathname.match(/^\/s\/([^/]+)(?:\/(?:board|host))?$/);
  if (session?.[1]) return { kind: "session", token: session[1] };

  const board = pathname.match(/^\/tournament\/board\/([^/]+)$/);
  if (board?.[1]) return { kind: "tournament-board", token: board[1] };

  const umpire = pathname.match(/^\/tournament\/umpire\/([^/]+)$/);
  if (umpire?.[1]) return { kind: "tournament-umpire", token: umpire[1] };

  return null;
}

/** Host console is the signed-in owner, so the painted theme is theirs to keep. */
export function shouldSyncVisitorTheme(pathname: string): boolean {
  const board = publicBoardThemeRequest(pathname);
  if (!board) return true;
  return board.kind === "session" && /\/host$/.test(pathname);
}

/** Paths that do not need a Supabase auth cookie refresh on every request. */
export function shouldRefreshAuthSession(pathname: string): boolean {
  if (pathname === "/") return false;
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") return false;
  if (
    pathname === "/tournament/board" ||
    pathname.startsWith("/tournament/board/")
  ) {
    return false;
  }
  if (
    pathname === "/tournament/umpire" ||
    pathname.startsWith("/tournament/umpire/")
  ) {
    return false;
  }
  // Public open-play views. The host console still refreshes the session.
  if (/^\/s\/[^/]+$/.test(pathname)) return false;
  if (/^\/s\/[^/]+\/board$/.test(pathname)) return false;
  return true;
}
