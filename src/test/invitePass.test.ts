import { describe, expect, it } from "vitest";

import {
  AVATARS,
  avatarIdFrom,
  avatarUrl,
  cleanName,
  isPassCode,
  passCodeFrom,
  passMessage,
  passNames,
  passUrl,
} from "../../packages/shared/invite/pass";

// Invite passes (docs/mobile/DECISIONS.md D-131, D-132)
describe("pass codes", () => {
  it("accepts only the 31-letter alphabet, 10 long", () => {
    expect(isPassCode("a2b3c4d5e6")).toBe(true);
    expect(isPassCode("a2b3c4d5e")).toBe(false);
    expect(isPassCode("a2b3c4d5e0")).toBe(false); // 0
    expect(isPassCode("a2b3c4d5el")).toBe(false); // l
    expect(isPassCode("A2B3C4D5E6")).toBe(false);
    expect(isPassCode(null)).toBe(false);
  });

  it("finds the code in a pass link, the web app address, an app link or on its own", () => {
    expect(passCodeFrom("Thank me later 🫡 https://www.mgp-analytics.com/i/a2b3c4d5e6")).toBe("a2b3c4d5e6");
    expect(passCodeFrom("https://mgp-analytics.com/i/A2B3C4D5E6?x=1")).toBe("a2b3c4d5e6");
    expect(passCodeFrom("https://www.mgp-analytics.com/app/?pass=a2b3c4d5e6")).toBe("a2b3c4d5e6");
    expect(passCodeFrom("mgp://pass/a2b3c4d5e6")).toBe("a2b3c4d5e6");
    expect(passCodeFrom("  a2b3c4d5e6 ")).toBe("a2b3c4d5e6");
    expect(passCodeFrom("https://www.mgp-analytics.com/i/a2b3c4d5e6x")).toBeNull();
    expect(passCodeFrom("hello")).toBeNull();
    expect(passCodeFrom("")).toBeNull();
  });

  it("builds the link on the website", () => {
    expect(passUrl("a2b3c4d5e6")).toBe("https://www.mgp-analytics.com/i/a2b3c4d5e6");
  });

  it("carries one of the two A/B messages", () => {
    expect(passMessage("thank_me_later")).toBe("Thank me later 🫡");
    expect(passMessage("get_this_money")).toBe("Let's get this money");
    expect(passMessage("other")).toBe("Thank me later 🫡");
  });
});

describe("pass card names", () => {
  it("shows the first name and last initial only", () => {
    expect(passNames("Jerry  Vixamar")).toEqual({ first: "Jerry", short: "Jerry V", initials: "JV" });
    expect(passNames("dre")).toEqual({ first: "dre", short: "dre", initials: "D" });
    expect(passNames("Mary Kate van der Berg")).toEqual({ first: "Mary", short: "Mary B", initials: "MB" });
    expect(passNames("  ")).toBeNull();
  });

  it("trims names to 40 characters", () => {
    expect(cleanName("  Jerry   V  ")).toBe("Jerry V");
    expect(cleanName("x".repeat(50))).toHaveLength(40);
  });
});

describe("sports avatars", () => {
  it("has 10, each with a picture on the website", () => {
    expect(AVATARS).toHaveLength(10);
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(10);
    for (const a of AVATARS) expect(avatarIdFrom(avatarUrl(a.id))).toBe(a.id);
  });

  it("tells an avatar from a photo", () => {
    expect(avatarIdFrom("https://www.mgp-analytics.com/avatars/coach.jpg")).toBe("coach");
    expect(avatarIdFrom("https://www.mgp-analytics.com/avatars/nobody.jpg")).toBeNull();
    expect(avatarIdFrom("https://lh3.googleusercontent.com/a/abc")).toBeNull();
    expect(avatarIdFrom(null)).toBeNull();
  });
});
