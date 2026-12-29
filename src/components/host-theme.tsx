"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  hostThemeInlineScript,
  hostThemeScriptType,
  restoreVisitorTheme,
} from "@/lib/host-theme";
import { THEME_COOKIE, THEME_STORAGE_KEY, type ThemeId } from "@/lib/theme";

function cookieTheme(): string | undefined {
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const [name, ...rest] = part.trim().split("=");
    if (name === THEME_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function storedTheme(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Paints a shared board with the host theme without saving it on the visitor. */
export function HostTheme({
  theme,
  children,
}: {
  theme: ThemeId;
  children: ReactNode;
}) {
  const capturedTheme = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (capturedTheme.current === undefined) {
      capturedTheme.current = root.dataset.theme;
    }
    root.dataset.theme = theme;
    return () => {
      root.dataset.theme = restoreVisitorTheme({
        cookie: cookieTheme(),
        stored: storedTheme(),
        captured: capturedTheme.current,
      });
    };
  }, [theme]);

  return (
    <>
      <script
        type={hostThemeScriptType(typeof window === "undefined")}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: hostThemeInlineScript(theme),
        }}
      />
      <div data-theme={theme} className="contents">
        {children}
      </div>
    </>
  );
}
