import { describe, expect, it } from "vitest";
import { SOCIAL_LINKS } from "@/lib/social-links";

describe("SOCIAL_LINKS", () => {
  it("includes the Picklrz Facebook page", () => {
    expect(SOCIAL_LINKS).toEqual([
      {
        id: "facebook",
        label: "Facebook",
        href: "https://www.facebook.com/profile.php?id=61596753304909",
      },
    ]);
  });
});
