import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_THEME,
  parseTheme,
  resolveTheme,
  THEME_COOKIE,
  type ThemeId,
} from "@/lib/theme";

/** Cookie wins; a signed-in profile fills in when the cookie is missing. */
export async function loadSignedInTheme(): Promise<ThemeId> {
  const cookie = (await cookies()).get(THEME_COOKIE)?.value;
  if (typeof cookie === "string" && cookie.length > 0) {
    return resolveTheme(cookie);
  }
  if (!isSupabaseConfigured()) return DEFAULT_THEME;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return DEFAULT_THEME;

  const { data } = await supabase
    .from("profiles")
    .select("theme")
    .eq("id", user.id)
    .maybeSingle();
  return parseTheme(data?.theme);
}
