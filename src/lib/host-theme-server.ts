import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import {
  createServiceClient,
  isServiceRoleConfigured,
} from "@/lib/supabase/service";
import { resolvePublicTheme, type ThemeId } from "@/lib/theme";

type ThemeRpc =
  | "tournament_public_theme"
  | "tournament_umpire_theme"
  | "session_public_theme";

async function themeFromOwnerId(
  ownerId: string | null | undefined,
): Promise<ThemeId> {
  if (!ownerId || !isServiceRoleConfigured()) return resolvePublicTheme(null);
  const service = createServiceClient();
  const { data, error } = await service
    .from("profiles")
    .select("theme")
    .eq("id", ownerId)
    .maybeSingle();
  if (error) {
    console.error("[theme] host profile theme failed", error.code);
    return resolvePublicTheme(null);
  }
  return resolvePublicTheme(data?.theme);
}

async function themeFromService(
  rpc: ThemeRpc,
  token: string,
): Promise<ThemeId> {
  if (!isServiceRoleConfigured()) return resolvePublicTheme(null);
  const service = createServiceClient();

  if (rpc === "tournament_public_theme") {
    const { data, error } = await service
      .from("tournaments")
      .select("created_by")
      .eq("public_token", token)
      .maybeSingle();
    if (error) {
      console.error("[theme] tournament owner failed", error.code);
      return resolvePublicTheme(null);
    }
    return themeFromOwnerId(data?.created_by);
  }

  if (rpc === "tournament_umpire_theme") {
    const { data: loaded, error: loadError } = await service.rpc(
      "umpire_load_tournament",
      { p_token: token },
    );
    const tournamentId = loaded?.[0]?.id;
    if (loadError || !tournamentId) {
      if (loadError) {
        console.error("[theme] umpire tournament failed", loadError.code);
      }
      return resolvePublicTheme(null);
    }
    const { data, error } = await service
      .from("tournaments")
      .select("created_by")
      .eq("id", tournamentId)
      .maybeSingle();
    if (error) {
      console.error("[theme] umpire tournament owner failed", error.code);
      return resolvePublicTheme(null);
    }
    return themeFromOwnerId(data?.created_by);
  }

  const { data: session, error: sessionError } = await service
    .from("sessions")
    .select("venue_id")
    .eq("public_token", token)
    .maybeSingle();
  if (sessionError || !session) {
    if (sessionError) {
      console.error("[theme] session owner failed", sessionError.code);
    }
    return resolvePublicTheme(null);
  }
  const { data: venue, error: venueError } = await service
    .from("venues")
    .select("created_by")
    .eq("id", session.venue_id)
    .maybeSingle();
  if (venueError) {
    console.error("[theme] venue owner failed", venueError.code);
    return resolvePublicTheme(null);
  }
  return themeFromOwnerId(venue?.created_by);
}

async function themeFromRpc(rpc: ThemeRpc, token: string): Promise<ThemeId> {
  if (!isSupabaseConfigured() || !token.trim()) {
    return resolvePublicTheme(null);
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(rpc, { p_token: token });
  if (!error) return resolvePublicTheme(data);
  if (isMissingSchemaError(error)) return themeFromService(rpc, token);
  console.error("[theme] public host theme failed", error.code);
  return resolvePublicTheme(null);
}

export function loadTournamentBoardTheme(token: string): Promise<ThemeId> {
  return themeFromRpc("tournament_public_theme", token);
}

export function loadUmpireBoardTheme(token: string): Promise<ThemeId> {
  return themeFromRpc("tournament_umpire_theme", token);
}

export function loadSessionBoardTheme(token: string): Promise<ThemeId> {
  return themeFromRpc("session_public_theme", token);
}

export function loadPublicBoardTheme(request: {
  kind: "session" | "tournament-board" | "tournament-umpire";
  token: string;
}): Promise<ThemeId> {
  if (request.kind === "tournament-board") {
    return loadTournamentBoardTheme(request.token);
  }
  if (request.kind === "tournament-umpire") {
    return loadUmpireBoardTheme(request.token);
  }
  return loadSessionBoardTheme(request.token);
}
