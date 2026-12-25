import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { destination } from "../../api/get.js";
import shareHandler, { acceptUrl, DOWNLOAD_URL, endedLine, parseShareParams, sharePage, shareTitle } from "../../api/share.js";
import { shareCard, fallbackCard } from "../../supabase/functions/share-card/card";
import vercel from "../../vercel.json";

// D-128: a shared game link previews as the game card with MGP along the bottom, and on an
// iPhone it goes straight to the app download.
const game = {
  id: "401873081", sport: "NFL", start: "2026-11-26T18:00Z", state: "pre" as const, status: "11/26 - 1:00 PM EST", tv: "CBS", neutral: false,
  home: { abbr: "DET", name: "Lions", logo: "https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/det.png", record: "8-2" },
  away: { abbr: "CHI", name: "Bears", logo: "https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/chi.png", record: "8-2" },
  line: "CHI -1.5", total: 55.5,
  splits: { spread: { away: { bets: 46, money: 50, line: -1.5 }, home: { bets: 54, money: 50, line: 1.5 } } },
  publicBets: { pct: 54, team: "DET", line: 1.5 }, publicMoney: { pct: 50, team: "CHI", line: -1.5 },
  oneLine: { text: "The over is 32-19 in Dan Campbell's games at home since 2021", record: "32-19" },
  splitsAsOf: "2026-11-26T02:00:31.671+00:00",
};
const params = { sport: "nfl", id: "401873081", date: "2026-11-26" };
const allText = (el: unknown): string => {
  if (typeof el === "string") return el;
  if (!el || typeof el !== "object") return "";
  const kids = (el as { props?: { children?: unknown } }).props?.children;
  return Array.isArray(kids) ? kids.map(allText).join(" ") : allText(kids);
};
const DASHES = [0x2212, 0x2013, 0x2014].map((c) => String.fromCharCode(c));

describe("share links", () => {
  it("accepts a sport, a numeric id and an optional date", () => {
    expect(parseShareParams({ sport: "NFL", id: "401873081", d: "2026-11-26" })).toEqual(params);
    expect(parseShareParams({ sport: "nfl", id: "401873081" })).toEqual({ ...params, date: null });
    expect(parseShareParams({ sport: "nfl", id: "401873081", d: "<x>" })).toEqual({ ...params, date: null });
    expect(parseShareParams({ sport: "soccer", id: "1" })).toBeNull();
    expect(parseShareParams({ sport: "nfl", id: "1;drop" })).toBeNull();
  });

  it("gives previews the card image, the matchup and a large image card", () => {
    const html = sharePage({ params, game, download: "https://testflight.apple.com/join/ABC" });
    expect(shareTitle(game)).toBe("Bears at Lions · CHI -1.5 · O/U 55.5");
    expect(html).toContain('<meta property="og:title" content="Bears at Lions · CHI -1.5 · O/U 55.5">');
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/vwezujtftfccamoduglp\.supabase\.co\/functions\/v1\/share-card\?sport=nfl&amp;id=401873081&amp;d=2026-11-26&amp;v=\d+">/);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain("The over is 32-19 in Dan Campbell&#39;s games at home since 2021");
    expect(html).toContain('location.replace("https://testflight.apple.com/join/ABC")');
    expect(html).toContain(">Get the App</a>");
    expect(DASHES.some((d) => html.includes(d))).toBe(false);
  });

  it("still works without the game", () => {
    const html = sharePage({ params, game: null, download: "https://testflight.apple.com/join/ABC" });
    expect(html).toContain('<meta property="og:title" content="MGP Analytics">');
    expect(html).toContain("https://testflight.apple.com/join/ABC");
  });

  it("before the public beta link exists, phones open the game in the web app (D-130)", () => {
    expect(DOWNLOAD_URL).toBe("");
    const html = sharePage({ params, game, download: "" });
    expect(html).toContain('<a class="get" href="https://www.mgp-analytics.com/app/game/401873081?sport=NFL&amp;date=2026-11-26">Open in MGP</a>');
    expect(html).toContain('location.replace("https://www.mgp-analytics.com/app/game/401873081?sport=NFL&date=2026-11-26")');
    expect(html).not.toContain('location.replace("")');
  });

  it("/get sends iPhones to the download once there is one, everyone else to the web app", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)";
    expect(destination(iphone, "")).toBe("/app/");
    expect(destination(iphone, "https://testflight.apple.com/join/ABC")).toBe("https://testflight.apple.com/join/ABC");
    expect(destination("Mozilla/5.0 (Linux; Android 15)", "https://testflight.apple.com/join/ABC")).toBe("/app/");
  });

  it("escapes what it puts in the page", () => {
    const html = sharePage({ params, game: { ...game, home: { ...game.home, name: '<script>"x"' } } });
    expect(html).not.toContain('<script>"x"');
  });

  it("routes /g/, /get and the web app before the website's catch-all", () => {
    expect(vercel.rewrites[0]).toEqual({ source: "/g/:sport/:id", destination: "/api/share?sport=:sport&id=:id" });
    const sources = vercel.rewrites.map((r) => r.source);
    expect(sources.indexOf("/get")).toBeGreaterThan(-1);
    expect(sources.indexOf("/app/:path*")).toBeLessThan(sources.indexOf("/((?!api/).*)"));
    expect(vercel.rewrites[vercel.rewrites.length - 1].source).toBe("/((?!api/).*)");
  });

  it("draws the one line, then the splits, then the matchup, with only MGP named", () => {
    const card = shareCard(game, "https://www.mgp-analytics.com/logos/mgp-wordmark.png");
    const t = allText(card);
    for (const s of ["32-19", "BETS", "DET +1.5", "54%", "MONEY", "50%", "Bears", "Lions", "CHI -1.5 · O/U 55.5", "mgp-analytics.com"]) {
      expect(t).toContain(s);
    }
    // Owner, Nov 26: the one line first, the splits next, the matchup after
    expect(t.indexOf("32-19")).toBeLessThan(t.indexOf("BETS"));
    expect(t.indexOf("MONEY")).toBeLessThan(t.indexOf("Bears"));
    expect(JSON.stringify(card)).not.toMatch(/DraftKings/i);
    expect(JSON.stringify(card)).toContain("mgp-wordmark.png");
    expect(DASHES.some((d) => JSON.stringify(card).includes(d))).toBe(false);
    expect(allText(fallbackCard("w"))).toContain("The numbers behind every game");
  });
});

// Share links are invite links (migration 20261223070000_share_passes.sql): /g/...?p=<code> carries
// the sharer's share pass. get_pass isn't live yet, so every lookup here is mocked.
describe("share links that carry a pass", () => {
  afterEach(() => vi.unstubAllGlobals());
  // jsdom's AbortSignal has no timeout(), which the handler's game lookup uses (Node has it)
  const sig = AbortSignal as unknown as { timeout?: (ms: number) => AbortSignal };
  const hadTimeout = typeof sig.timeout === "function";
  beforeAll(() => {
    if (!hadTimeout) sig.timeout = () => new AbortController().signal;
  });
  afterAll(() => {
    if (!hadTimeout) delete sig.timeout;
  });
  const CODE = "k7m2pq9xzr";
  const NOW = Date.parse("2026-12-23T12:00:00Z");
  const RAW = {
    status: "open", kind: "share", seats_left: 4,
    first_name: "Jerry", short_name: "Jerry V", initials: "JV",
    avatar_url: "https://lh3.googleusercontent.com/a/ACg8ocK=s96-c",
    expires_at: new Date(NOW + (47 * 3600 + 5 * 60 + 9) * 1000).toISOString(),
  };
  const GET_PASS = "https://vwezujtftfccamoduglp.supabase.co/rest/v1/rpc/get_pass";
  const ACCEPT = "https://www.mgp-analytics.com/app/game/401873081?sport=NFL&amp;date=2026-11-26&amp;pass=k7m2pq9xzr";
  const visible = (html: string) =>
    html.replace(/<head>[\s\S]*<\/head>/, "").replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "\n").split("\n").map((t) => t.trim()).filter(Boolean);

  // Answers app-feed with the game and get_pass with `pass` (or fails it)
  const mockFetch = (pass: unknown, opts: { passFails?: boolean } = {}) => {
    const fn = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === GET_PASS) {
        if (opts.passFails) throw new Error("timeout");
        return new Response(JSON.stringify(pass), { status: 200 });
      }
      return new Response(JSON.stringify({ game }), { status: 200 });
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  };
  const call = async (query: Record<string, unknown>) => {
    const headers: Record<string, string> = {};
    let status = 0;
    let body = "";
    const res = {
      setHeader: (k: string, v: string) => (headers[k] = v),
      status(s: number) { status = s; return this; },
      send(s: string) { body = s; },
      redirect(s: number) { status = s; },
    };
    await shareHandler({ method: "GET", query: { sport: "nfl", id: "401873081", d: "2026-11-26", ...query } }, res);
    return { headers, status, body };
  };

  it("an open pass keeps the game card, then shows who invited you, the countdown and Accept Your Pass", () => {
    const pass = { status: "open", firstName: "Jerry", shortName: "Jerry V", initials: "JV", avatarUrl: RAW.avatar_url, expiresAt: Date.parse(RAW.expires_at) };
    const html = sharePage({ params, game, download: "", code: CODE, pass, now: NOW });
    // Previews: the same game card and title; the page address carries the pass
    expect(html).toContain('<meta property="og:title" content="Bears at Lions · CHI -1.5 · O/U 55.5">');
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/vwezujtftfccamoduglp\.supabase\.co\/functions\/v1\/share-card\?sport=nfl&amp;id=401873081&amp;d=2026-11-26&amp;v=\d+">/);
    expect(html).toContain('<meta property="og:url" content="https://www.mgp-analytics.com/g/nfl/401873081?d=2026-11-26&amp;p=k7m2pq9xzr">');
    expect(html).toContain('<img class="card" src="https://vwezujtftfccamoduglp.supabase.co/functions/v1/share-card?sport=nfl');
    const text = visible(html);
    expect(text).toEqual(["JV", "Jerry invited you", "PASS EXPIRES IN 47:05:09", "Accept Your Pass", "Free, on any phone. Betting Splits, trends and Capper Picks for every game"]);
    expect(html).toContain(`<a class="go" id="go" href="${ACCEPT}">Accept Your Pass</a>`);
    expect(html).toContain(`<img src="${RAW.avatar_url}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`);
    // The person stays to see the content and the way in: no redirect, no other button
    expect(html).not.toContain("location.replace");
    expect(html).not.toContain('class="get"');
    expect(html).toContain('left.textContent = "THIS PASS EXPIRED"');
    expect(DASHES.some((d) => html.includes(d))).toBe(false);
    expect(acceptUrl(params, CODE)).toBe(ACCEPT.replace(/&amp;/g, "&"));
  });

  it("an open pass stays on the page even once there's a download link", () => {
    const html = sharePage({ params, game, download: "https://testflight.apple.com/join/ABC", code: CODE, pass: { ...UNKNOWN, status: "open" }, now: NOW });
    expect(html).not.toContain("location.replace");
    expect(html).toContain(">Accept Your Pass</a>");
  });

  it("on an iPhone, Accept Your Pass copies the pass and opens the App Store (D-146)", () => {
    const store = "https://apps.apple.com/app/id6838568637";
    const html = sharePage({ params, game, download: store, code: CODE, pass: { ...UNKNOWN, status: "open" }, now: NOW });
    expect(html).toContain("if (!/iPhone|iPod/.test(navigator.userAgent)) return;");
    expect(html).toContain(`var link = "https://www.mgp-analytics.com/i/${CODE}", dl = "${store}";`);
    expect(html).toContain("navigator.clipboard.writeText(link)");
    expect(html).toContain(`<p id="have" hidden><a href="mgp://pass/${CODE}"`);
    // The link everyone else follows is still the game in the web app
    expect(html).toContain(`<a class="go" id="go" href="${ACCEPT}">Accept Your Pass</a>`);
    // No download link yet: no App Store script
    const none = sharePage({ params, game, download: "", code: CODE, pass: { ...UNKNOWN, status: "open" }, now: NOW });
    expect(none).not.toContain("navigator.clipboard");
    expect(none).not.toContain('id="have"');
  });

  it("a used or expired pass falls back to today's page and says so", () => {
    for (const status of ["used", "expired"] as const) {
      const html = sharePage({ params, game, download: "", code: CODE, pass: { ...UNKNOWN, firstName: "Jerry", status } });
      expect(html).not.toContain("Accept Your Pass");
      expect(html).not.toContain("invited you");
      expect(html).toContain('location.replace("https://www.mgp-analytics.com/app/game/401873081?sport=NFL&date=2026-11-26")');
      expect(html).toContain(">Join the List</a>");
      expect(html).toContain(`<p>${endedLine(status)}</p>`);
      expect(html).not.toContain("pass=k7m2pq9xzr");
    }
    expect(endedLine("used")).toBe("This pass was used. Join the list to get in");
    const notFound = sharePage({ params, game, download: "", code: CODE, pass: { ...UNKNOWN, status: "not_found" } });
    expect(notFound).not.toContain("Accept Your Pass");
    expect(notFound).toContain(">Open in MGP</a>");
    expect(notFound).toContain("Free, on any phone. Betting Splits");
  });

  it("looks the pass up with get_pass alongside the game, and keeps the page briefly", async () => {
    const fetchMock = mockFetch(RAW);
    const { status, headers, body } = await call({ p: CODE.toUpperCase() });
    expect(status).toBe(200);
    // The game, the pass, and Apple's listing (for the download link, D-138)
    expect(fetchMock.mock.calls.filter(([u]) => !String(u).includes("itunes.apple.com"))).toHaveLength(2);
    const passCall = fetchMock.mock.calls.find(([u]) => u === GET_PASS) as unknown as [string, RequestInit];
    expect(JSON.parse(String(passCall[1].body))).toEqual({ p_code: CODE });
    expect(passCall[1].headers).toMatchObject({ apikey: "sb_publishable_zYMfs9g0myTf6pmh2Y-oJQ_qNkvxNLF" });
    expect(headers["Cache-Control"]).toBe("public, max-age=0, s-maxage=30");
    expect(body).toContain(">Jerry invited you<");
    expect(body).toContain('content="Bears at Lions · CHI -1.5 · O/U 55.5"');
    expect(body).toContain(`href="${ACCEPT}">Accept Your Pass</a>`);
  });

  it("works for each new person until the seats run out", async () => {
    mockFetch({ ...RAW, seats_left: 1 });
    expect((await call({ p: CODE })).body).toContain("Accept Your Pass");
    mockFetch({ ...RAW, status: "used", seats_left: 0 });
    const full = await call({ p: CODE });
    expect(full.body).not.toContain("Accept Your Pass");
    expect(full.body).toContain("This pass was used");
  });

  it("if the lookup fails, still shows the way in without a name", async () => {
    mockFetch(null, { passFails: true });
    const { body, headers } = await call({ p: CODE });
    expect(body).toContain(">A friend invited you<");
    expect(body).toContain("MGP IS INVITE ONLY");
    expect(body).toContain(`href="${ACCEPT}">Accept Your Pass</a>`);
    expect(body).not.toContain("location.replace");
    expect(headers["Cache-Control"]).toBe("public, max-age=0, s-maxage=5");
  });

  it("ignores a p that can't be a pass code, and works as before without one", async () => {
    for (const p of [undefined, "../../etc", "k7m2pq9xz0", "<script>ab"]) {
      const fetchMock = mockFetch(RAW);
      const { body, headers } = await call(p === undefined ? {} : { p });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toContain("/functions/v1/app-feed?");
      expect(headers["Cache-Control"]).toBe("public, s-maxage=300, stale-while-revalidate=600");
      expect(body).not.toContain("Accept Your Pass");
      expect(body).toContain('<meta property="og:url" content="https://www.mgp-analytics.com/g/nfl/401873081?d=2026-11-26">');
      expect(body).toContain('location.replace("https://www.mgp-analytics.com/app/game/401873081?sport=NFL&date=2026-11-26")');
    }
  });

  it("escapes the sharer's name and drops photos MGP doesn't allow", () => {
    const html = sharePage({ params, game, download: "", code: CODE, pass: { ...UNKNOWN, status: "open", firstName: '<b>"x"', initials: "<", avatarUrl: "https://evil.example.com/x.png" } });
    expect(html).not.toContain('<b>"x"');
    expect(html).toContain("&lt;b&gt;&quot;x&quot; invited you");
    expect(html).not.toContain("evil.example.com");
  });
});

const UNKNOWN = { status: "open", firstName: null, shortName: null, initials: null, avatarUrl: null, expiresAt: null } as {
  status: string; firstName: string | null; shortName: string | null; initials: string | null; avatarUrl: string | null; expiresAt: number | null;
};
