// The one link to share (D-130): mgp-analytics.com/get. An iPhone goes to the download once the
// TestFlight public link (or the App Store) is set as DOWNLOAD_URL in share.js; everyone else, and
// every iPhone until then, opens the web app at /app/.
import { DOWNLOAD_URL, resolveDownload } from "./share.js";

export function destination(userAgent, download = DOWNLOAD_URL) {
  return download && /iPhone|iPod/.test(String(userAgent ?? "")) ? download : "/app/";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, destination(req.headers?.["user-agent"], await resolveDownload()));
}
