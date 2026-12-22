"use client";

import { useEffect, type ReactNode } from "react";
import { THEME_COOKIE, resolveTheme, type ThemeId } from "@/lib/theme";

function cookieTheme(): string | undefined {
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const [name, ...rest] = part.trim().split("=");
    if (name === THEME_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

/** Paints a shared board with the host theme without saving it on the visitor. */
export function HostTheme({
  theme,
  children,
}: {
  theme: ThemeId;
  children: ReactNode;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    return () => {
      root.dataset.theme = resolveTheme(cookieTheme());
    };
  }, [theme]);

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `document.documentElement.dataset.theme=${JSON.stringify(theme)};`,
        }}
      />
      <div data-theme={theme} className="contents">
        {children}
      </div>
    </>
  );
}
