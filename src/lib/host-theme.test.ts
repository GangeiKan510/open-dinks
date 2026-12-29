import { describe, expect, it } from "vitest";
import {
  hostThemeInlineScript,
  hostThemeScriptType,
  restoreVisitorTheme,
} from "@/lib/host-theme";

describe("hostThemeInlineScript", () => {
  it("sets the host theme on the document element", () => {
    expect(hostThemeInlineScript("red")).toBe(
      'document.documentElement.dataset.theme="red";',
    );
  });
});

describe("hostThemeScriptType", () => {
  it("runs the paint script only from server HTML", () => {
    expect(hostThemeScriptType(true)).toBe("text/javascript");
    expect(hostThemeScriptType(false)).toBe("text/plain");
  });
});

describe("restoreVisitorTheme", () => {
  it("keeps the signed-in theme that was on screen when the cookie is missing", () => {
    expect(
      restoreVisitorTheme({
        stored: null,
        captured: "red",
      }),
    ).toBe("red");
  });

  it("prefers the cookie, then a stored choice, over the board theme", () => {
    expect(
      restoreVisitorTheme({
        cookie: "blue",
        stored: "red",
        captured: "court",
      }),
    ).toBe("blue");
    expect(
      restoreVisitorTheme({
        stored: "mono",
        captured: "red",
      }),
    ).toBe("mono");
  });
});
