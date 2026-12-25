// The share page for a game (D-128): mgp-analytics.com/g/<sport>/<id>?d=<date>, the link the app's
// Share button sends. vercel.json rewrites /g/... here.
//
// Link previews (iMessage, X, Slack and the rest) read this page's tags and show the game card
// image (Supabase share-card) with its title. A person who taps the link on an iPhone goes straight
// to the app download; anyone else sees the card and a button to get the app.
//
// Share links are invite links (migration 20261223070000_share_passes.sql): the app adds the
// sharer's share pass, /g/<sport>/<id>?d=<date>&p=<code>. While that pass is open the page shows
// the card, then who invited you, the countdown and Accept Your Pass: on an iPhone it copies the
// pass and opens the App Store (D-146); anywhere else it opens the game in the web app, with the pass. A share pass lets up to 5 people in within 48 hours, so
// one card sent to a group chat works for each of them. Once it's used up or expired, the page
// works as it does without a pass.

import { fetchPass, formatCountdown, passCode, safeAvatarUrl } from "./invite.js";

const SUPABASE = "https://vwezujtftfccamoduglp.supabase.co/functions/v1";
const SITE = "https://www.mgp-analytics.com";
const SPORTS = new Set(["nfl", "ncaaf", "nba", "ncaab", "mlb"]);
const SPORT_LABEL = { nfl: "NFL", ncaaf: "College Football", nba: "NBA", ncaab: "College Basketball", mlb: "MLB" };
const APP_STORE_ID = "6838568637";

/**
 * Where an iPhone goes: the TestFlight public link (testflight.apple.com/join/...) during the beta,
 * the App Store (https://apps.apple.com/app/id6838568637) once it's live. MGP_DOWNLOAD_URL on Vercel
 * overrides it. Empty until Apple approves the beta and the public link exists (owner, Nov 26): until
 * then the page doesn't redirect, and its button opens the website, which works for anyone today.
 */
export const DOWNLOAD_URL = process.env.MGP_DOWNLOAD_URL || "";

export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
const STORE_CHECK_MS = 10 * 60 * 1000;
let storeCheck = { at: 0, live: false };

/**
 * The download link for this request (D-138). MGP_DOWNLOAD_URL wins when it's set. Otherwise the
 * App Store, as soon as Apple's public lookup lists MGP (checked at most every 10 minutes), so
 * invites switch to the App Store by themselves on launch day with nothing to change. Until then,
 * or if Apple doesn't answer within 1.5 seconds, "" (every phone uses the web app).
 */
export async function resolveDownload({ fetcher = fetch, now = Date.now() } = {}) {
  if (DOWNLOAD_URL) return DOWNLOAD_URL;
  if (now - storeCheck.at < STORE_CHECK_MS) return storeCheck.live ? APP_STORE_URL : "";
  let live = storeCheck.live;
  try {
    const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(1500) : undefined;
    const r = await fetcher(`https://itunes.apple.com/lookup?id=${APP_STORE_ID}&country=us`, { signal });
    if (r.ok) live = Number((await r.json())?.resultCount) > 0;
  } catch {
    // keep the last answer; ask again next time
    storeCheck = { at: now - STORE_CHECK_MS + 60 * 1000, live };
    return live ? APP_STORE_URL : "";
  }
  storeCheck = { at: now, live };
  return live ? APP_STORE_URL : "";
}

/** Tests only: forget the last App Store check */
export function resetStoreCheck() {
  storeCheck = { at: 0, live: false };
}

/** Returns { sport, id, date } for a valid request, or null. */
export function parseShareParams(query) {
  const sport = String(query.sport ?? "").toLowerCase();
  const id = String(query.id ?? "");
  const d = String(query.d ?? "");
  if (!SPORTS.has(sport) || !/^\d{1,20}$/.test(id)) return null;
  return { sport, id, date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** "Bears at Lions · CHI -1.5 · O/U 55.5" */
export function shareTitle(game) {
  if (!game) return "MGP Analytics";
  const matchup = `${game.away.name} ${game.neutral ? "vs" : "at"} ${game.home.name}`;
  if (game.state === "post" && game.home.score && game.away.score) {
    return `${game.away.name} ${game.away.score}, ${game.home.name} ${game.home.score} · Final`;
  }
  return [matchup, game.line, game.total ? `O/U ${game.total}` : null].filter(Boolean).join(" · ");
}

export function shareDescription(game) {
  return game?.oneLine?.text || "Betting Splits, trends and Capper Picks for every matchup";
}

/** The game in the web app (D-130): mgp-analytics.com/app/game/<id>?sport=NFL&date=... */
export function webGameUrl(params) {
  const q = new URLSearchParams({ sport: params.sport.toUpperCase(), ...(params.date ? { date: params.date } : {}) });
  return `${SITE}/app/game/${params.id}?${q}`;
}

/** The game in the web app with the pass, so the person lands on what was shared and gets in */
export function acceptUrl(params, code) {
  return `${webGameUrl(params)}&pass=${code}`;
}

/** The line under the button when the link's pass no longer works, or null to keep today's line */
export function endedLine(status) {
  if (status === "expired") return "This pass expired. Join the list to get in";
  if (status === "used") return "This pass was used. Join the list to get in";
  return null;
}

/** The sharer's photo, or their initials under it, or the MGP mark when there's no name */
function inviteAvatar(pass) {
  const label = pass.initials ? escapeHtml(pass.initials) : "MGP";
  const src = safeAvatarUrl(pass.avatarUrl);
  const photo = src ? `<img src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  return `<div class="av${pass.initials ? "" : " mgp"}" aria-hidden="true">${label}${photo}</div>`;
}

/** The invite box under the card, the same look as the pass page's (api/invite.js) */
function inviteBox(code, pass, params, now, download = "") {
  const name = pass.firstName ? `${escapeHtml(pass.firstName)} invited you` : "A friend invited you";
  const left = pass.expiresAt === null ? "MGP IS INVITE ONLY" : `PASS EXPIRES IN ${formatCountdown(pass.expiresAt - now)}`;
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
      go.setAttribute("href", ${JSON.stringify(webGameUrl(params))});
      return;
    }
    left.textContent = "PASS EXPIRES IN " + pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
  }
  timer = setInterval(tick, 1000);
  tick();
})();
</script>`;
  return `<div class="invite">
  <div class="who">
    ${inviteAvatar(pass)}
    <div class="lines">
      <div class="name">${name}</div>
      <div class="left" id="left">${left}</div>
    </div>
  </div>
  <a class="go" id="go" href="${escapeHtml(acceptUrl(params, code))}">Accept Your Pass</a>
</div>
<p>Free, on any phone. Betting Splits, trends and Capper Picks for every game</p>${download ? `
<p id="have" hidden><a href="${escapeHtml(`mgp://pass/${code}`)}" style="color:#A1A1A6">Already have MGP? Open It</a></p>` : ""}${script}${download ? iphoneToStore(code, download) : ""}`;
}

/**
 * An iPhone goes to the App Store (owner, Dec 25: "I want to funnel people to the App Store"): Accept
 * Your Pass copies the pass, then opens the download, and the app reads the pass on first open
 * (D-135), the same as the pass page (api/invite.js). Android and computers keep the web app. D-146.
 */
function iphoneToStore(code, download) {
  return `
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
</script>`;
}

const INVITE_STYLE = `
  .invite { width: 100%; max-width: 430px; background: rgba(22,22,24,0.92); border: 1px solid #2A2A2D; border-radius: 24px; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
  .who { display: flex; align-items: center; gap: 14px; }
  .av { position: relative; flex-shrink: 0; width: 54px; height: 54px; border-radius: 50%; overflow: hidden; background: #3A3A3D; border: 2px solid #F5F5F7;
        display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 600; }
  .av img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .av.mgp { background: #000; color: #2FE38A; font-family: Anton, Impact, sans-serif; font-weight: 400; font-size: 16px; letter-spacing: 0.5px; }
  .lines { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .name { font-size: 18px; font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
  .left { font-family: "Geist Mono", ui-monospace, monospace; font-size: clamp(11px, 3.6vw, 13px); line-height: 1.4; color: #A1A1A6; white-space: nowrap; }
  .go { display: block; background: #2FE38A; color: #04140B; border-radius: 26px; padding: 15px 0; text-align: center; font-size: 17px; font-weight: 700; line-height: 1.3; text-decoration: none; }
  .go:hover, .go:focus-visible { background: #4BEA9C; }
  .go:focus-visible { outline: 2px solid #F5F5F7; outline-offset: 3px; }
`;

/**
 * The page. With `pass` (a share pass code and its get_pass answer, or null answer when the lookup
 * failed) an open pass adds the invite box and keeps phones on the page; an ended one changes only
 * the button and the line under it.
 */
export function sharePage({ params, game, download = DOWNLOAD_URL, code = null, pass = null, now = Date.now() }) {
  const web = webGameUrl(params);
  // A pass code whose lookup failed still shows the box: the app checks the pass when it's accepted
  const invite = code && (!pass || pass.status === "open") ? pass ?? { status: "open", firstName: null, initials: null, avatarUrl: null, expiresAt: null } : null;
  const ended = code && !invite ? endedLine(pass?.status) : null;
  const button = download ? { href: download, label: "Get the App" } : { href: web, label: ended ? "Join the List" : "Open in MGP" };
  const q = new URLSearchParams({ sport: params.sport, id: params.id, ...(params.date ? { d: params.date } : {}) });
  // A new image address when the splits move, so previews don't keep an old card
  if (game?.splitsAsOf) q.set("v", String(Date.parse(game.splitsAsOf) || ""));
  const image = `${SUPABASE}/share-card?${q}`;
  const pageQ = new URLSearchParams({ ...(params.date ? { d: params.date } : {}), ...(code ? { p: code } : {}) });
  const pageUrl = `${SITE}/g/${params.sport}/${params.id}${String(pageQ) ? `?${pageQ}` : ""}`;
  const title = escapeHtml(shareTitle(game));
  const description = escapeHtml(shareDescription(game));
  const sport = escapeHtml(SPORT_LABEL[params.sport] ?? "");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | MGP</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MGP Analytics">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${escapeHtml(pageUrl)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}${sport ? `, ${sport}` : ""}, on MGP">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}">
<link rel="icon" href="/favicon.svg">${invite ? `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Geist:wght@400;600;700&family=Geist+Mono:wght@500&display=swap">` : ""}
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: #000; color: #F5F5F7; font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
         display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px 16px; gap: 20px; }
  img.card { width: 100%; max-width: 720px; height: auto; border-radius: 16px; border: 1px solid #1C1C1F; }
  a.get { display: inline-block; background: #2FE38A; color: #04140B; font-weight: 700; font-size: 17px; text-decoration: none; padding: 14px 28px; border-radius: 999px; }
  p { margin: 0; color: #A1A1A6; font-size: 15px; text-align: center; }${invite ? `
  body { font-family: Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; }${INVITE_STYLE}` : ""}
</style>
</head>
<body>
<img class="card" src="${escapeHtml(image)}" width="1200" height="630" alt="${title}">
${invite ? inviteBox(code, invite, params, now, download) : `<a class="get" href="${escapeHtml(button.href)}">${button.label}</a>
<p>${ended ?? `${download ? "Free on iPhone. " : "Free, on any phone. "}Betting Splits, trends and Capper Picks for every game`}</p>
<script>
  // On a phone, the link goes straight in: the download on an iPhone once there is one,
  // otherwise this game in the web app (D-130)
  ${download ? `if (/iPhone|iPod/.test(navigator.userAgent)) location.replace(${JSON.stringify(download)});
  else ` : ""}if (/iPhone|iPod|Android/.test(navigator.userAgent)) location.replace(${JSON.stringify(web)});
</script>`}
</body>
</html>`;
}

async function fetchGame(params) {
  try {
    const q = new URLSearchParams({ view: "game", id: params.id, sport: params.sport.toUpperCase(), ...(params.date ? { date: params.date } : {}) });
    const r = await fetch(`${SUPABASE}/app-feed?${q}`, { signal: AbortSignal.timeout(8000) });
    if (r.ok) return (await r.json())?.game ?? null;
  } catch {
    // The page still works without the game: the plain MGP card and the download button
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.status(405).send("Method not allowed");
    return;
  }
  const params = parseShareParams(req.query ?? {});
  if (!params) {
    res.redirect(302, "/");
    return;
  }
  const code = passCode(req.query?.p);
  // The game and the pass load at the same time
  const [game, pass] = await Promise.all([fetchGame(params), code ? fetchPass(code) : null]);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // A pass changes (seats taken, expired), so a page with one is kept briefly; a failed lookup even less
  res.setHeader("Cache-Control", code ? `public, max-age=0, s-maxage=${pass ? 30 : 5}` : "public, s-maxage=300, stale-while-revalidate=600");
  res.status(200).send(sharePage({ params, game, code, pass, download: await resolveDownload() }));
}
