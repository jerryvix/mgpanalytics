// The pass page (invite only): mgp-analytics.com/i/<code>, the link a person texts a friend from
// their own Messages app. vercel.json rewrites /i/... here.
//
// Link previews (iMessage and the rest) read this page's tags and show the pass card (Supabase
// share-card ?invite=<code>): the sender's photo and name on the foil tickets. Tapping the link lands
// here. An open pass shows who sent it, a live countdown and Accept Your Pass, which opens the web
// app at /app/?pass=<code> (the app takes the pass there). A pass that expired, was used or can't be
// found shows how to get in another way: Join the List.
//
// On an iPhone, once the download link exists (DOWNLOAD_URL in share.js: TestFlight, then the App
// Store), Accept Your Pass copies the pass link and opens the download; the app finds the pass on the
// clipboard the first time it opens (mobile/src/lib/access.tsx), so a new person never types a
// code. "Already have MGP?" opens the app with the pass (mgp://pass/<code>). Until the download
// exists, every phone takes the pass in the web app.
//
// Who sent it comes from public.get_pass (migration 20261223060000_invite_passes.sql), which anyone
// with the link may call. If that lookup fails, the page still works: the open pass without a name.

import { DOWNLOAD_URL, resolveDownload } from "./share.js";

const PROJECT = "https://vwezujtftfccamoduglp.supabase.co";
const SITE = "https://www.mgp-analytics.com";
// The project's publishable key: public by design, the app ships the same one (mobile/src/lib/supabase.ts)
const PUBLISHABLE_KEY = "sb_publishable_zYMfs9g0myTf6pmh2Y-oJQ_qNkvxNLF";

/** Pass codes: 10 characters from an alphabet without look-alikes (no 0, 1, i, l, o) */
const CODE_RE = /^[23456789abcdefghjkmnpqrstuvwxyz]{10}$/;
const STATUSES = new Set(["open", "expired", "used", "not_found"]);

/** The code from the link, lowercased, or null when it can't be a pass code (never looked up) */
export function passCode(raw) {
  const c = String(raw ?? "").trim().toLowerCase();
  return CODE_RE.test(c) ? c : null;
}

// Photos people can have on their pass: their own upload (the avatars bucket), their Google photo,
// or one of MGP's preset sports avatars. avatar_url is written by users, so nothing else is ever
// put in the page or the card.
const AVATAR_PREFIXES = [`${PROJECT}/storage/v1/object/public/avatars/`, `${SITE}/avatars/`];

/** The avatar address when it's one MGP allows, normalized, or null (then the page shows initials) */
export function safeAvatarUrl(raw) {
  if (typeof raw !== "string" || !raw || raw.length > 2048) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  // The parsed address, so "/avatars/../" and the like can't step out of the folder
  const href = u.href;
  if (AVATAR_PREFIXES.some((p) => href.startsWith(p) && href.length > p.length)) return href;
  if (u.hostname.endsWith(".googleusercontent.com")) return href;
  return null;
}

const clip = (v, max) => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? Array.from(s).slice(0, max).join("") : null;
};

/** get_pass's JSON, read defensively; null when it isn't a pass answer at all */
export function readPass(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null;
  if (!r || !STATUSES.has(r.status)) return null;
  const firstName = clip(r.first_name, 24);
  const expires = typeof r.expires_at === "string" ? Date.parse(r.expires_at) : NaN;
  return {
    status: r.status,
    firstName,
    shortName: clip(r.short_name, 26) ?? firstName,
    initials: (clip(r.initials, 2) ?? (firstName ? Array.from(firstName)[0] : null))?.toUpperCase() ?? null,
    avatarUrl: safeAvatarUrl(r.avatar_url),
    expiresAt: Number.isFinite(expires) ? expires : null,
    // A share pass (D-136) lasts 48 hours and holds 5 people; a sent pass is 24 hours and one person
    kind: r.kind === "share" ? "share" : "pass",
  };
}

/** The page when the lookup fails: the open pass without a name, so the link still works */
export const UNKNOWN_PASS = Object.freeze({ status: "open", firstName: null, shortName: null, initials: null, avatarUrl: null, expiresAt: null, kind: "pass" });
const NOT_FOUND = Object.freeze({ ...UNKNOWN_PASS, status: "not_found" });

/** Looks the pass up; null when the lookup fails or times out */
export async function fetchPass(code, { fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const r = await fetchImpl(`${PROJECT}/rest/v1/rpc/get_pass`, {
      method: "POST",
      headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_code: code }),
      signal: abort.signal,
    });
    if (!r.ok) return null;
    return readPass(await r.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** "23:41:08" for the time left, never below zero */
export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Title, description and image for link previews */
export function inviteMeta(code, pass) {
  const title = pass.firstName ? `${pass.firstName} got you a pass to MGP` : "You got a pass to MGP";
  return {
    title,
    description: pass.status !== "open" ? "MGP is invite only" : pass.kind === "share" ? "Expires soon" : "Expires in 24 hours",
    image: `${PROJECT}/functions/v1/share-card?invite=${code ?? "none"}`,
    imageAlt: pass.firstName ? `${pass.shortName ?? pass.firstName} got you a pass to MGP` : "A pass to MGP",
    url: code ? `${SITE}/i/${code}` : `${SITE}/`,
  };
}

/** Headline and sentence for a pass that no longer works */
export function endedCopy(status, firstName, kind = "pass") {
  const who = firstName ?? "a friend";
  const share = kind === "share";
  if (status === "expired") return { headline: "This pass expired", body: `Passes last ${share ? "48" : "24"} hours. Ask ${who} for a new one or get on the list` };
  if (status === "used") {
    return share
      ? { headline: "This pass is full", body: `Every spot on it was claimed. Ask ${who} for another or get on the list` }
      : { headline: "This pass was used", body: `Each pass gets one person in. Ask ${who} for another or get on the list` };
  }
  // An unknown code: they already opened the link, so don't tell them to open it (QA, Dec 23)
  return { headline: "We couldn't find this pass", body: "Ask your friend to send it again, or get on the list" };
}

/** The sender's photo, their initials, or the MGP mark when there's no name */
function avatar(pass, big) {
  const cls = `av${big ? " big" : ""}${pass.initials ? "" : " mgp"}`;
  const label = pass.initials ? escapeHtml(pass.initials) : "MGP";
  // The initials sit under the photo, so a photo that fails to load falls back to them
  const photo = pass.avatarUrl
    ? `<img src="${escapeHtml(pass.avatarUrl)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`
    : "";
  return `<div class="${cls}" aria-hidden="true">${label}${photo}</div>`;
}

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #000; }
  body { color: #F5F5F7; font-family: Geist, system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; -webkit-text-size-adjust: 100%; }
  a { text-decoration: none; }
  .page { position: relative; display: flex; flex-direction: column; max-width: 430px; min-height: 100vh; min-height: 100svh; margin: 0 auto; overflow: hidden;
          background: #000 url(/invite/lights.jpg) center -70px / 100% auto no-repeat; }
  .page.ended { background-position: center top; background-size: cover; }
  /* On a wide screen the phone-width column fades into the black around it */
  @media (min-width: 600px) {
    .page::before { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, #000 0%, rgba(0,0,0,0) 16%, rgba(0,0,0,0) 84%, #000 100%); }
  }
  .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.75) 62%, #000 100%); }
  .ended .shade { background: linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.75) 35%, #000 70%); }
  .wrap { position: relative; flex: 1; display: flex; flex-direction: column; padding: 40px 20px max(26px, env(safe-area-inset-bottom)); }
  .top { display: flex; justify-content: space-between; align-items: center; }
  .mark { font-family: Anton, Impact, sans-serif; font-size: 24px; line-height: 30px; letter-spacing: 1px; }
  /* Invite Only as a TV score bug (owner pick, Dec 23): slanted italic on a solid green chip */
  .pill { font-family: "Barlow Condensed", "Arial Narrow", sans-serif; font-style: italic; font-weight: 700; font-size: 16px; line-height: 20px;
    letter-spacing: 0.5px; text-transform: uppercase; color: #050607; background: #2FE38A; border-radius: 3px; padding: 3px 12px; transform: skewX(-12deg); }
  .pill span { display: inline-block; transform: skewX(12deg); }
  .grow { flex: 1; min-height: 56px; }
  h1 { margin: 0; font-family: Anton, Impact, sans-serif; font-weight: 400; text-transform: uppercase;
       font-size: clamp(56px, min(22vw, 10.6svh), 86px); line-height: 0.93; letter-spacing: -0.5px; }
  .ended h1 { margin-top: 18px; font-size: clamp(56px, min(20.5vw, 10svh), 80px); line-height: 0.95; letter-spacing: 0; }
  .sub { margin: 14px 0 0; font-size: 16px; color: #A1A1A6; }
  .card { margin-top: 22px; background: rgba(22,22,24,0.92); border: 1px solid #2A2A2D; border-radius: 24px; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
  .who { display: flex; align-items: center; gap: 14px; }
  .av { position: relative; flex-shrink: 0; width: 54px; height: 54px; border-radius: 50%; overflow: hidden; background: #3A3A3D; border: 2px solid #F5F5F7;
        display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 600; }
  .av img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .av.mgp { background: #000; color: #2FE38A; font-family: Anton, Impact, sans-serif; font-weight: 400; font-size: 16px; letter-spacing: 0.5px; }
  .av.big { width: 74px; height: 74px; background: #232326; border-color: #4A4A4E; font-size: 26px; color: #89898E; }
  .av.big.mgp { background: #000; color: #89898E; font-size: 22px; }
  .av.big img { filter: grayscale(1); opacity: 0.55; }
  .lines { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .name { font-size: 18px; font-weight: 700; overflow-wrap: anywhere; }
  .left { font-family: "Geist Mono", ui-monospace, monospace; font-size: clamp(11px, 3.6vw, 13px); color: #A1A1A6; white-space: nowrap; }
  .go { display: block; background: #2FE38A; color: #04140B; border-radius: 26px; padding: 15px 0; text-align: center; font-size: 17px; font-weight: 700; }
  .go:hover, .go:focus-visible { background: #4BEA9C; }
  .go:focus-visible { outline: 2px solid #F5F5F7; outline-offset: 3px; }
  .body { margin: 14px 0 0; max-width: 320px; font-size: 17px; line-height: 23px; color: #A1A1A6; }
  .ended .go { margin-top: 28px; }
  .foot { margin: 12px 0 0; text-align: center; font-size: 12px; color: #89898E; }
  .foot a { color: #F5F5F7; text-decoration: underline; font-size: 14px; }
  .foot[hidden] { display: none; }
`;

function openBody(code, pass, now, download = DOWNLOAD_URL) {
  const name = pass.firstName ? `${escapeHtml(pass.firstName)} invited you` : "A friend invited you";
  const left = pass.expiresAt === null ? "PASSES LAST 24 HOURS" : `PASS EXPIRES IN ${formatCountdown(pass.expiresAt - now)}`;
  const accept = code ? `/app/?pass=${code}` : "/app/";
  // The countdown ticks in the page; at zero the pass is done, so the button becomes Join the List
  const script = pass.expiresAt === null ? "" : `
<script>
(function () {
  var end = ${Number(pass.expiresAt)}, left = document.getElementById("left"), go = document.getElementById("go"), timer;
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function tick() {
    var s = Math.floor((end - Date.now()) / 1000);
    if (s <= 0) {
      clearInterval(timer);
      left.textContent = "THIS PASS EXPIRED";
      go.textContent = "Join the List";
      go.setAttribute("href", "/app/");
      return;
    }
    left.textContent = "PASS EXPIRES IN " + pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
  }
  timer = setInterval(tick, 1000);
  tick();
})();
</script>`;
  // iPhone with a download link: copy the pass, then go get the app (the app reads it on first open)
  const iphone = download && code ? `
<script>
(function () {
  if (!/iPhone|iPod/.test(navigator.userAgent)) return;
  var go = document.getElementById("go"), have = document.getElementById("have");
  var link = ${JSON.stringify(`${SITE}/i/${code}`)}, dl = ${JSON.stringify(download)};
  go.setAttribute("href", dl);
  have.hidden = false;
  go.addEventListener("click", function (e) {
    if (go.textContent !== "Accept Your Pass") return;
    e.preventDefault();
    var done = function () { location.href = dl; };
    try { navigator.clipboard.writeText(link).then(done, done); } catch (err) { done(); }
  });
})();
</script>` : "";
  return `<main class="page">
<div class="shade"></div>
<div class="wrap">
  <div class="top"><div class="mark">MGP</div><div class="pill"><span>Invite Only</span></div></div>
  <div class="grow"></div>
  <h1>The numbers behind every game</h1>
  <p class="sub">MGP is Early Access</p>
  <div class="card">
    <div class="who">
      ${avatar(pass, false)}
      <div class="lines">
        <div class="name">${name}</div>
        <div class="left" id="left">${left}</div>
      </div>
    </div>
    <a class="go" id="go" href="${escapeHtml(accept)}">Accept Your Pass</a>
  </div>
  <p class="foot" id="have" hidden><a href="${escapeHtml(code ? `mgp://pass/${code}` : "mgp://")}">Already have MGP? Open It</a></p>
  <p class="foot">MGP does not take bets or hold your money</p>
</div>
</main>${script}${iphone}`;
}

function endedBody(pass) {
  const copy = endedCopy(pass.status, pass.firstName ? escapeHtml(pass.firstName) : null, pass.kind);
  return `<main class="page ended">
<div class="shade"></div>
<div class="wrap">
  <div class="top"><div class="mark">MGP</div><div class="pill"><span>Invite Only</span></div></div>
  <div class="grow"></div>
  ${avatar(pass, true)}
  <h1>${copy.headline}</h1>
  <p class="body">${copy.body}</p>
  <a class="go" href="/app/">Join the List</a>
</div>
</main>`;
}

/** The whole page for a pass: open, or expired, used or not found */
export function invitePage({ code, pass, now = Date.now(), download = DOWNLOAD_URL }) {
  const p = pass ?? UNKNOWN_PASS;
  const meta = inviteMeta(code, p);
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const image = escapeHtml(meta.image);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${t}</title>
<meta name="description" content="${d}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#000000">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MGP">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${escapeHtml(meta.url)}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="1200">
<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${image}">
<link rel="icon" href="/favicon.svg">
<link rel="preload" as="image" href="/invite/lights.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;600;700&family=Geist+Mono:wght@500&family=Barlow+Condensed:ital,wght@1,700&display=swap">
<style>${STYLE}</style>
</head>
<body>
${p.status === "open" ? openBody(code, p, now, download) : endedBody(p)}
</body>
</html>`;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.status(405).send("Method not allowed");
    return;
  }
  const code = passCode(req.query?.code);
  const found = code ? await fetchPass(code) : NOT_FOUND;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // A pass changes (sent, used, expired), so the edge keeps the page briefly; a failed lookup even less
  res.setHeader("Cache-Control", `public, max-age=0, s-maxage=${found ? 30 : 5}`);
  res.setHeader("X-Robots-Tag", "noindex");
  res.status(200).send(invitePage({ code, pass: found ?? UNKNOWN_PASS, download: await resolveDownload() }));
}
