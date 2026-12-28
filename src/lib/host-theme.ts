import {
  DEFAULT_THEME,
  isThemeId,
  resolveTheme,
  type ThemeId,
} from "@/lib/theme";

/** Paints `<html data-theme>` before first paint on a full page load. */
export function hostThemeInlineScript(theme: ThemeId): string {
  return `document.documentElement.dataset.theme=${JSON.stringify(theme)};`;
}

/**
 * React 19 warns when a client render inserts an executable script.
 * Keep the tag in the tree for hydration, but only run it from server HTML.
 */
export function hostThemeScriptType(
  renderOnServer: boolean,
): "text/javascript" | "text/plain" {
  return renderOnServer ? "text/javascript" : "text/plain";
}

/**
 * Theme to put back after a shared board. Cookie wins, then a stored choice,
 * then the theme that was already on screen before the board opened.
 */
export function restoreVisitorTheme(input: {
  cookie?: string;
  stored?: string | null;
  captured?: string;
}): ThemeId {
  if (typeof input.cookie === "string" && input.cookie.length > 0) {
    return resolveTheme(input.cookie);
  }
  if (isThemeId(input.stored)) return input.stored;
  if (isThemeId(input.captured)) return input.captured;
  return DEFAULT_THEME;
}
