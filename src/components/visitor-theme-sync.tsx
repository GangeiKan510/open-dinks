"use client";

import { useLayoutEffect } from "react";
import { THEME_COOKIE, THEME_STORAGE_KEY, type ThemeId } from "@/lib/theme";

function hasThemeCookie(): boolean {
  return document.cookie
    .split(";")
    .some((part) => part.trim().startsWith(`${THEME_COOKIE}=`));
}

/** Keep the painted account theme available after a shared board closes. */
export function VisitorThemeSync({ theme }: { theme: ThemeId }) {
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (hasThemeCookie()) return;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Private mode can reject storage. The next page still paints from SSR.
    }
  }, [theme]);

  return null;
}
