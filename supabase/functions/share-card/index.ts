// share-card (D-128): the picture a shared game link shows in iMessage, X and the rest. Public, no
// sign-in: GET ?sport=nfl&id=401873081&d=2026-11-26 returns a 1200x630 PNG of the game card (card.ts),
// read from the same app-feed the app uses. A game that can't be found gets the plain MGP card.
// The share page (api/share.js on the website, mgp-analytics.com/g/...) points its og:image here.
//
// GET ?invite=<code> returns the 1200x1200 pass card instead (invite.ts): who sent the pass, on the
// foil tickets. The pass page (api/invite.js, mgp-analytics.com/i/...) points its og:image here.

import { ImageResponse } from "https://deno.land/x/og_edge@0.0.6/mod.ts";
import { type CardGame, fallbackCard, HEIGHT, shareCard, WIDTH } from "./card.ts";
import { WORDMARK } from "./wordmark.ts";
import { INVITE_SIZE, inviteCard, type InvitePass, passCode, readPass, sizedAvatar } from "./invite.ts";

const SITE = "https://www.mgp-analytics.com";
const FEED = `${Deno.env.get("SUPABASE_URL")}/functions/v1/app-feed`;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SPORTS = new Set(["NFL", "NCAAF", "NBA", "NCAAB", "MLB"]);

// Geist (OFL), from the website's public/fonts, or the same files from the npm package the app uses;
// loaded once per instance
const NPM = "https://cdn.jsdelivr.net/npm/@expo-google-fonts";
const FONT_FILES = [
  { name: "Geist", file: "Geist_400Regular.ttf", npm: `${NPM}/geist@0.4.2/400Regular`, weight: 400, style: "normal" },
  { name: "Geist", file: "Geist_400Regular_Italic.ttf", npm: `${NPM}/geist@0.4.2/400Regular_Italic`, weight: 400, style: "italic" },
  { name: "Geist", file: "Geist_600SemiBold.ttf", npm: `${NPM}/geist@0.4.2/600SemiBold`, weight: 600, style: "normal" },
  { name: "Geist", file: "Geist_700Bold.ttf", npm: `${NPM}/geist@0.4.2/700Bold`, weight: 700, style: "normal" },
  { name: "Geist Mono", file: "GeistMono_500Medium.ttf", npm: `${NPM}/geist-mono@0.4.3/500Medium`, weight: 500, style: "normal" },
] as const;

/** A TrueType font's first bytes, so an HTML page served in its place is never taken for one */
const isFont = (b: ArrayBuffer) => {
  const v = new DataView(b);
  return b.byteLength > 1000 && (v.getUint32(0) === 0x00010000 || v.getUint32(0) === 0x74727565 || v.getUint32(0) === 0x4f54544f);
};

async function fontBytes(urls: string[]): Promise<ArrayBuffer> {
  for (const u of urls) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const b = await res.arrayBuffer();
      if (isFont(b)) return b;
    } catch {
      // the next source
    }
  }
  throw new Error(`no font at ${urls.join(", ")}`);
}
type Font = { name: string; data: ArrayBuffer; weight: number; style: string };
type FontFile = { name: string; file: string; npm: string; weight: number; style: string };
async function loadFont(f: FontFile): Promise<Font> {
  const data = await fontBytes([`${SITE}/fonts/${f.file}`, `${f.npm}/${f.file}`]);
  return { name: f.name, data, weight: f.weight, style: f.style };
}
let fonts: Promise<Font[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all(FONT_FILES.map(loadFont)).catch((e) => {
    fonts = null; // try again on the next request
    throw e;
  });
  return fonts;
}

// Anton (OFL) for the pass card's name and MGP mark, loaded only for that card, so the game card
// never waits on it. Without it the card still renders, in Geist.
const ANTON: FontFile = { name: "Anton", file: "Anton_400Regular.ttf", npm: `${NPM}/anton@0.4.2/400Regular`, weight: 400, style: "normal" };
let anton: Promise<Font> | null = null;
function loadAnton(): Promise<Font | null> {
  anton ??= loadFont(ANTON).catch((e) => {
    anton = null;
    throw e;
  });
  return anton.catch((e) => {
    console.error("[share-card] anton", e instanceof Error ? e.message : e);
    return null;
  });
}

/** A data URL for a PNG or JPEG (what the renderer draws), or null for anything else */
async function imageData(url: string, timeoutMs = 4000): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "image/png,image/jpeg" } });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 100 || bytes.length > 5_000_000) return null;
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!png && !jpeg) return null;
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:image/${png ? "png" : "jpeg"};base64,${btoa(s)}`;
  } catch {
    return null;
  }
}

// The fanned-ticket art from the website, kept per instance once it loads
let art: Promise<string | null> | null = null;
function loadArt() {
  art ??= imageData(`${SITE}/invite/fan-1200.jpg`).then((d) => {
    if (!d) art = null; // try again on the next request; this card is drawn on black
    return d;
  });
  return art;
}

/** The pass from public.get_pass; null when the lookup fails */
async function fetchPass(code: string): Promise<InvitePass | null> {
  try {
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/get_pass`, {
      method: "POST",
      headers: {
        apikey: ANON_KEY,
        ...(ANON_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${ANON_KEY}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_code: code }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return readPass(await res.json());
  } catch {
    return null;
  }
}

async function inviteResponse(raw: string): Promise<Response> {
  const code = passCode(raw);
  const pass = code ? await fetchPass(code) : readPass({ status: "not_found" });
  const [background, avatar, base, display] = await Promise.all([
    loadArt(),
    pass?.avatarUrl ? imageData(sizedAvatar(pass.avatarUrl, 400)) : Promise.resolve(null),
    loadFonts(),
    loadAnton(),
  ]);
  // Names and photos can change, so the card is kept a few minutes; one drawn without the pass or
  // the art only one
  const age = pass && background ? 300 : 60;
  // deno-lint-ignore no-explicit-any
  return new ImageResponse(inviteCard(pass, { art: background, avatar }) as any, {
    width: INVITE_SIZE,
    height: INVITE_SIZE,
    fonts: display ? [...base, display] : base,
    headers: { "Cache-Control": `public, max-age=${age}, s-maxage=${age}` },
  });
}

async function fetchGame(sport: string, id: string, date: string | null): Promise<CardGame | null> {
  const q = new URLSearchParams({ view: "game", id, sport, ...(date ? { date } : {}) });
  const res = await fetch(`${FEED}?${q}`, { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const body = await res.json().catch(() => null);
  return body?.game ?? null;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const invite = url.searchParams.get("invite");
  if (invite !== null) {
    try {
      return await inviteResponse(invite);
    } catch (e) {
      console.error("[share-card] invite", e instanceof Error ? e.message : e);
      return new Response("card unavailable", { status: 500 });
    }
  }
  const sport = (url.searchParams.get("sport") ?? "").toUpperCase();
  const id = url.searchParams.get("id") ?? "";
  const d = url.searchParams.get("d");
  const date = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  try {
    let game = SPORTS.has(sport) && /^\d{1,20}$/.test(id) ? await fetchGame(sport, id, date) : null;
    // A late game can sit on ESPN's previous day: without the date, look across the week
    if (!game && date && SPORTS.has(sport)) game = await fetchGame(sport, id, null);
    const element = game ? shareCard(game, WORDMARK) : fallbackCard(WORDMARK);
    // deno-lint-ignore no-explicit-any
    return new ImageResponse(element as any, {
      width: WIDTH,
      height: HEIGHT,
      fonts: await loadFonts(),
      headers: { "Cache-Control": `public, max-age=${game ? 600 : 60}, s-maxage=${game ? 600 : 60}` },
    });
  } catch (e) {
    console.error("[share-card]", e instanceof Error ? e.message : e);
    return new Response("card unavailable", { status: 500 });
  }
});
