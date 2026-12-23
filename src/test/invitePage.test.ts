import { afterEach, describe, expect, it, vi } from "vitest";

import handler, { endedCopy, fetchPass, formatCountdown, invitePage, passCode, readPass, safeAvatarUrl, UNKNOWN_PASS } from "../../api/invite.js";
import {
  inviteCard,
  passCode as cardPassCode,
  pillSize,
  readPass as cardReadPass,
  safeAvatarUrl as cardSafeAvatarUrl,
  sizedAvatar,
} from "../../supabase/functions/share-card/invite";
import vercel from "../../vercel.json";

// The invite-only pass link: mgp-analytics.com/i/<code> (api/invite.js) and its preview picture
// (share-card ?invite=<code>). get_pass isn't live yet, so every lookup here is mocked.
const CODE = "k7m2pq9xzr";
const NOW = Date.parse("2026-12-23T12:00:00Z");
const RAW = {
  status: "open",
  first_name: "Jerry",
  short_name: "Jerry V",
  initials: "JV",
  avatar_url: "https://lh3.googleusercontent.com/a/ACg8ocK=s96-c",
  expires_at: new Date(NOW + (23 * 3600 + 41 * 60 + 8) * 1000).toISOString(),
};
const DASHES = [0x2212, 0x2013, 0x2014].map((c) => String.fromCharCode(c));
const visibleText = (html: string) =>
  html.replace(/<head>[\s\S]*<\/head>/, "").replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "\n").split("\n").map((s) => s.trim()).filter(Boolean);
const allText = (el: unknown): string => {
  if (typeof el === "string") return el;
  if (!el || typeof el !== "object") return "";
  const kids = (el as { props?: { children?: unknown } }).props?.children;
  return Array.isArray(kids) ? kids.map(allText).join(" ") : allText(kids);
};

const ALLOWED = [
  "https://vwezujtftfccamoduglp.supabase.co/storage/v1/object/public/avatars/1b2c/photo.jpg",
  "https://lh3.googleusercontent.com/a/ACg8ocK=s96-c",
  "https://lh5.googleusercontent.com/-abc/photo.jpg",
  "https://www.mgp-analytics.com/avatars/hoops-legend.png",
];
const BLOCKED = [
  "http://lh3.googleusercontent.com/a/x",
  "https://evil.example.com/x.png",
  "https://googleusercontent.com.evil.com/x.png",
  "https://evilgoogleusercontent.com/x.png",
  "https://lh3.googleusercontent.com@evil.com/x.png",
  "https://vwezujtftfccamoduglp.supabase.co/storage/v1/object/public/other/x.png",
  "https://vwezujtftfccamoduglp.supabase.co/storage/v1/object/public/avatars/../secrets/x.png",
  "https://vwezujtftfccamoduglp.supabase.co/storage/v1/object/public/avatars/",
  "https://mgp-analytics.com/avatars/x.png",
  "https://www.mgp-analytics.com/invite/fan-1200.jpg",
  "https://lh3.googleusercontent.com:8443/a/x",
  "javascript:alert(1)",
  "data:image/png;base64,AAAA",
  "",
  null,
  42,
];

describe("pass codes and avatars", () => {
  it("takes 10-character codes from the pass alphabet only", () => {
    for (const check of [passCode, cardPassCode]) {
      expect(check(CODE)).toBe(CODE);
      expect(check(" K7M2PQ9XZR ")).toBe(CODE);
      expect(check("k7m2pq9xz")).toBeNull();
      expect(check("k7m2pq9xzr1")).toBeNull();
      expect(check("k7m2pq9xz0")).toBeNull(); // no 0, 1, i, l or o
      expect(check("k7m2pq9xzl")).toBeNull();
      expect(check("<script>ab")).toBeNull();
      expect(check(undefined)).toBeNull();
    }
  });

  it("allows only MGP's avatars bucket, Google photos and MGP's preset avatars, the same on the page and the card", () => {
    for (const check of [safeAvatarUrl, cardSafeAvatarUrl]) {
      for (const u of ALLOWED) expect(check(u)).toBe(u);
      for (const u of BLOCKED) expect(check(u)).toBeNull();
    }
  });

  it("asks Google for a photo big enough for the card", () => {
    expect(sizedAvatar("https://lh3.googleusercontent.com/a/ACg8ocK=s96-c", 400)).toBe("https://lh3.googleusercontent.com/a/ACg8ocK=s400-c");
    expect(sizedAvatar(ALLOWED[0], 400)).toBe(ALLOWED[0]);
  });

  it("reads get_pass defensively", () => {
    expect(readPass(RAW)).toEqual({
      status: "open", firstName: "Jerry", shortName: "Jerry V", initials: "JV",
      avatarUrl: RAW.avatar_url, expiresAt: Date.parse(RAW.expires_at), kind: "pass",
    });
    expect(readPass({ ...RAW, avatar_url: "https://evil.example.com/x.png" })?.avatarUrl).toBeNull();
    expect(readPass({ status: "not_found" })).toEqual({ ...UNKNOWN_PASS, status: "not_found" });
    expect(readPass({ status: "open", first_name: "Ana" })?.initials).toBe("A");
    expect(readPass({ message: "function not found" })).toBeNull();
    expect(readPass(null)).toBeNull();
    expect(cardReadPass(RAW)).toEqual({ status: "open", firstName: "Jerry", shortName: "Jerry V", initials: "JV", avatarUrl: RAW.avatar_url });
    expect(cardReadPass([])).toBeNull();
  });

  it("counts down in hours, minutes and seconds", () => {
    expect(formatCountdown((23 * 3600 + 41 * 60 + 8) * 1000 + 500)).toBe("23:41:08");
    expect(formatCountdown(5_000)).toBe("00:00:05");
    expect(formatCountdown(-1)).toBe("00:00:00");
  });
});

describe("the pass page", () => {
  it("on an iPhone with a download link, copies the pass and opens the download", () => {
    const dl = "https://testflight.apple.com/join/AbCdEf12";
    const html = invitePage({ code: CODE, pass: readPass(RAW), now: NOW, download: dl });
    expect(html).toContain(`href="mgp://pass/${CODE}"`);
    expect(html).toContain("Already have MGP? Open It");
    expect(html).toContain(JSON.stringify(dl));
    expect(html).toContain(`"https://www.mgp-analytics.com/i/${CODE}"`);
    expect(html).toContain("navigator.clipboard.writeText");
    // Everyone else (and every phone until the download exists) takes the pass in the web app
    expect(html).toContain(`href="/app/?pass=${CODE}"`);
  });

  it("without a download link, sends every phone to the web app", () => {
    const html = invitePage({ code: CODE, pass: readPass(RAW), now: NOW, download: "" });
    expect(html).toContain(`href="/app/?pass=${CODE}"`);
    expect(html).not.toContain("navigator.clipboard");
  });

  it("an open pass shows who sent it, the countdown and Accept Your Pass", () => {
    const html = invitePage({ code: CODE, pass: readPass(RAW), now: NOW });
    expect(html).toContain("<h1>The numbers behind every game</h1>");
    expect(html).toContain("MGP is Early Access");
    expect(html).toContain(">Jerry invited you<");
    expect(html).toContain("PASS EXPIRES IN 23:41:08");
    expect(html).toContain(`<a class="go" id="go" href="/app/?pass=${CODE}">Accept Your Pass</a>`);
    expect(html).toContain('<img src="https://lh3.googleusercontent.com/a/ACg8ocK=s96-c"');
    expect(html).toContain("<span>Invite Only</span><");
    expect(html).toContain("MGP does not take bets or hold your money");
    expect(html).toContain(`var end = ${Date.parse(RAW.expires_at)}`);
  });

  it("gives previews the pass card, a title with the sender's first name and a large image card", () => {
    const html = invitePage({ code: CODE, pass: readPass(RAW), now: NOW });
    expect(html).toContain("<title>Jerry got you a pass to MGP</title>");
    expect(html).toContain('<meta property="og:title" content="Jerry got you a pass to MGP">');
    expect(html).toContain('<meta property="og:description" content="Expires in 24 hours">');
    expect(html).toContain(`<meta property="og:image" content="https://vwezujtftfccamoduglp.supabase.co/functions/v1/share-card?invite=${CODE}">`);
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="1200">');
    expect(html).toContain(`<meta property="og:url" content="https://www.mgp-analytics.com/i/${CODE}">`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain('<meta name="theme-color" content="#000000">');
  });

  it("without a name: a friend, the MGP mark and a title for you", () => {
    const html = invitePage({ code: CODE, pass: readPass({ ...RAW, first_name: null, short_name: null, initials: null, avatar_url: null }), now: NOW });
    expect(html).toContain(">A friend invited you<");
    expect(html).toContain('<div class="av mgp" aria-hidden="true">MGP</div>');
    expect(html).toContain('<meta property="og:title" content="You got a pass to MGP">');
  });

  it("a photo MGP doesn't allow never reaches the page: initials instead", () => {
    const html = invitePage({ code: CODE, pass: readPass({ ...RAW, avatar_url: "https://evil.example.com/track.png" }), now: NOW });
    expect(html).not.toContain("evil.example.com");
    expect(html).toContain('<div class="av" aria-hidden="true">JV</div>');
  });

  it("an expired, used or unknown pass says so and offers Join the List", () => {
    const cases = [
      ["expired", "This pass expired", "Passes last 24 hours. Ask Jerry for a new one or get on the list"],
      ["used", "This pass was used", "Each pass gets one person in. Ask Jerry for another or get on the list"],
      ["not_found", "We couldn't find this pass", "Ask your friend to send it again, or get on the list"],
    ] as const;
    for (const [status, headline, body] of cases) {
      const raw = status === "not_found" ? { status } : { ...RAW, status };
      const html = invitePage({ code: CODE, pass: readPass(raw), now: NOW });
      expect(html).toContain(`<h1>${headline}</h1>`);
      expect(html).toContain(`<p class="body">${body}</p>`);
      expect(html).toContain('<a class="go" href="/app/">Join the List</a>');
      expect(html).toContain('<meta property="og:description" content="MGP is invite only">');
      expect(html).not.toContain("Accept Your Pass");
      expect(html).not.toContain("<script>");
    }
    expect(endedCopy("expired", null).body).toBe("Passes last 24 hours. Ask a friend for a new one or get on the list");
    expect(endedCopy("used", null).body).toBe("Each pass gets one person in. Ask a friend for another or get on the list");
    expect(endedCopy("used", "Jerry", "share")).toEqual({ headline: "This pass is full", body: "Every spot on it was claimed. Ask Jerry for another or get on the list" });
    expect(endedCopy("expired", null, "share").body).toBe("Passes last 48 hours. Ask a friend for a new one or get on the list");
  });

  it("escapes names", () => {
    const html = invitePage({ code: CODE, pass: readPass({ ...RAW, first_name: '<img src=x onerror="a">', short_name: "<b>", initials: "<" }), now: NOW });
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;img src=x onerror=&quot;a&quot;&gt; invited you");
    expect(html).toContain('<div class="av" aria-hidden="true">&lt;<img');
  });

  it("uses no em or en dashes and no period at the end of its text", () => {
    for (const raw of [RAW, { ...RAW, status: "expired" }, { ...RAW, status: "used" }, { status: "not_found" }]) {
      const html = invitePage({ code: CODE, pass: readPass(raw), now: NOW });
      expect(DASHES.some((d) => html.includes(d))).toBe(false);
      for (const line of visibleText(html)) expect(line).not.toMatch(/\.$/);
    }
  });
});

describe("the /i/<code> handler", () => {
  afterEach(() => vi.unstubAllGlobals());
  const call = async (code: unknown, method = "GET") => {
    const headers: Record<string, string> = {};
    let status = 0;
    let body = "";
    const res = {
      setHeader: (k: string, v: string) => (headers[k] = v),
      status(s: number) { status = s; return this; },
      send(s: string) { body = s; },
    };
    await handler({ method, query: { code } }, res);
    return { headers, status, body };
  };

  it("looks the pass up with get_pass and the publishable key", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(RAW), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { status, headers, body } = await call(CODE.toUpperCase());
    expect(status).toBe(200);
    expect(fetchMock.mock.calls.filter(([u]) => !String(u).includes("itunes.apple.com"))).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://vwezujtftfccamoduglp.supabase.co/rest/v1/rpc/get_pass");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ apikey: "sb_publishable_zYMfs9g0myTf6pmh2Y-oJQ_qNkvxNLF", "Content-Type": "application/json" });
    expect(JSON.parse(String(init.body))).toEqual({ p_code: CODE });
    expect(headers["Content-Type"]).toBe("text/html; charset=utf-8");
    expect(headers["Cache-Control"]).toBe("public, max-age=0, s-maxage=30");
    expect(body).toContain(">Jerry invited you<");
  });

  it("never looks up a code that can't be a pass", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { body } = await call("../../etc");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(body).toContain("<h1>We couldn't find this pass</h1>");
    expect(body).toContain("share-card?invite=none");
  });

  it("if the lookup fails, still shows the open pass without a name", async () => {
    for (const fail of [
      async () => { throw new Error("timeout"); },
      async () => new Response("{}", { status: 404 }),
      async () => new Response('{"code":"PGRST202","message":"Could not find the function"}', { status: 200 }),
    ]) {
      vi.stubGlobal("fetch", vi.fn(fail));
      const { status, body, headers } = await call(CODE);
      expect(status).toBe(200);
      expect(body).toContain(">A friend invited you<");
      expect(body).toContain("PASSES LAST 24 HOURS");
      expect(body).toContain(`href="/app/?pass=${CODE}">Accept Your Pass</a>`);
      expect(headers["Cache-Control"]).toBe("public, max-age=0, s-maxage=5");
    }
  });

  it("gives up on a slow lookup", async () => {
    let aborted = false;
    const hang = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) =>
      init.signal?.addEventListener("abort", () => { aborted = true; reject(new Error("aborted")); })));
    expect(await fetchPass(CODE, { fetchImpl: hang, timeoutMs: 20 })).toBeNull();
    expect(hang).toHaveBeenCalledTimes(1);
    expect(aborted).toBe(true);
  });

  it("answers only GET and HEAD", async () => {
    const { status, headers } = await call(CODE, "POST");
    expect(status).toBe(405);
    expect(headers.Allow).toBe("GET, HEAD");
  });

  it("routes /i/<code> here, before the website's catch-all", () => {
    const sources = vercel.rewrites.map((r) => r.source);
    const i = sources.indexOf("/i/:code");
    expect(vercel.rewrites[i]).toEqual({ source: "/i/:code", destination: "/api/invite?code=:code" });
    expect(i).toBeLessThan(sources.indexOf("/((?!api/).*)"));
  });
});

describe("the pass card", () => {
  const art = "data:image/jpeg;base64,AAAA";
  it("puts the short name on the pill and the line under it", () => {
    const card = inviteCard(cardReadPass(RAW), { art, avatar: null });
    const t = allText(card);
    expect(t).toContain("JERRY V");
    expect(t).toContain("JV");
    expect(t).toContain("got you a pass to MGP");
    expect(t.indexOf("JERRY V")).toBeLessThan(t.indexOf("got you a pass to MGP"));
    expect(JSON.stringify(card)).toContain(art);
    expect(DASHES.some((d) => JSON.stringify(card).includes(d))).toBe(false);
  });

  it("uses the photo when there is one, A Friend and the MGP mark without a name", () => {
    expect(JSON.stringify(inviteCard(cardReadPass(RAW), { art, avatar: "data:image/png;base64,BBBB" }))).toContain("data:image/png;base64,BBBB");
    const t = allText(inviteCard(cardReadPass({ status: "open" }), { art: null, avatar: null }));
    expect(t).toContain("A FRIEND");
    expect(t).toContain("MGP");
    expect(allText(inviteCard(null, { art: null, avatar: null }))).toContain("A FRIEND");
    expect(allText(inviteCard(cardReadPass({ status: "not_found" }), { art, avatar: null }))).toContain("INVITE ONLY");
  });

  it("steps long names down so the pill fits", () => {
    expect(pillSize("JERRY V")).toBe(128);
    expect(pillSize("MAXIMILIANA W")).toBe(96);
    expect(pillSize("BARTHOLOMEW-JONES Q")).toBe(80);
  });
});
