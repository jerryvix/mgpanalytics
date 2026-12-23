// The pass card: the picture a pass link (mgp-analytics.com/i/<code>, api/invite.js) shows in
// iMessage and the rest. 1200x1200, the look of the approved "Invite in iMessage" mockup: the foil
// tickets full bleed, a dark scrim at the bottom, the sender's photo (or initials) big in a white
// ring, their short name on a white pill in Anton ("JERRY V"), "got you a pass to MGP" under it and a
// small green MGP. Built as a satori element tree, no Deno or Node APIs, so the same code renders in
// the edge function and in a local check (like card.ts).

export const INVITE_SIZE = 1200;

export interface InvitePass {
  status: "open" | "expired" | "used" | "not_found";
  firstName: string | null;
  shortName: string | null;
  initials: string | null;
  avatarUrl: string | null;
}

const C = { text: "#F5F5F7", ink: "#0A0A0B", ring: "#2A2A2D", brand: "#2FE38A" };
const PROJECT = "https://vwezujtftfccamoduglp.supabase.co";
const SITE = "https://www.mgp-analytics.com";

/** Pass codes: 10 characters from an alphabet without look-alikes; anything else is never looked up */
export function passCode(raw: string | null | undefined): string | null {
  const c = String(raw ?? "").trim().toLowerCase();
  return /^[23456789abcdefghjkmnpqrstuvwxyz]{10}$/.test(c) ? c : null;
}

// Photos a pass may show: the person's upload (the avatars bucket), their Google photo or one of
// MGP's preset sports avatars. avatar_url is written by users, so the card fetches nothing else.
// The same rule as api/invite.js.
const AVATAR_PREFIXES = [`${PROJECT}/storage/v1/object/public/avatars/`, `${SITE}/avatars/`];

export function safeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw || raw.length > 2048) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const href = u.href;
  if (AVATAR_PREFIXES.some((p) => href.startsWith(p) && href.length > p.length)) return href;
  if (u.hostname.endsWith(".googleusercontent.com")) return href;
  return null;
}

/** A Google photo at a size that stays sharp in the big circle ("...=s96-c" asks for 96 px) */
export function sizedAvatar(url: string, px: number): string {
  return new URL(url).hostname.endsWith(".googleusercontent.com") ? url.replace(/=s\d+(-c)?$/, `=s${px}-c`) : url;
}

const clip = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? Array.from(s).slice(0, max).join("") : null;
};

/** get_pass's JSON, read defensively; null when it isn't a pass answer */
export function readPass(raw: unknown): InvitePass | null {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const status = r?.status;
  if (!r || (status !== "open" && status !== "expired" && status !== "used" && status !== "not_found")) return null;
  const firstName = clip(r.first_name, 24);
  return {
    status,
    firstName,
    shortName: clip(r.short_name, 26) ?? firstName,
    initials: (clip(r.initials, 2) ?? (firstName ? Array.from(firstName)[0] : null))?.toUpperCase() ?? null,
    avatarUrl: safeAvatarUrl(r.avatar_url),
  };
}

type El = { type: string; props: Record<string, unknown> };
type Child = El | string | null | false | undefined;

// A div with flex on, since satori needs display set on every box with children
function box(style: Record<string, unknown>, ...children: Child[]): El {
  const kids = children.filter((c): c is El | string => !!c);
  return { type: "div", props: { style: { display: "flex", ...style }, children: kids.length === 1 ? kids[0] : kids } };
}
const text = (s: string, style: Record<string, unknown> = {}) => box(style, s);
const img = (src: string, w: number, h: number, style: Record<string, unknown> = {}): El =>
  ({ type: "img", props: { src, width: w, height: h, style: { width: w, height: h, objectFit: "cover", ...style } } });

/** The name pill's type size: long names step down so the pill stays inside the card */
export function pillSize(label: string): number {
  const n = Array.from(label).length;
  return n <= 8 ? 128 : n <= 11 ? 112 : n <= 14 ? 96 : 80;
}

const AVATAR = 400;
const RING = 14; // the white ring around the photo

/**
 * The card for a pass. `art` is the fanned-ticket picture and `avatar` the sender's photo, both as
 * data URLs the function fetched; either can be null (no art: black with a green floor; no photo:
 * initials, or the MGP mark when there's no name).
 */
export function inviteCard(pass: InvitePass | null, { art, avatar }: { art: string | null; avatar: string | null }): El {
  const p = pass ?? { status: "open" as const, firstName: null, shortName: null, initials: null, avatarUrl: null };
  const found = p.status !== "not_found";
  const named = found && !!p.shortName;
  const pill = (named ? p.shortName! : found ? "A friend" : "Invite only").toUpperCase();
  const line = found ? "got you a pass to MGP" : "The numbers behind every game";
  const inner = AVATAR - RING * 2;

  const face = found && avatar
    ? img(avatar, inner, inner, { borderRadius: inner / 2 })
    : named && p.initials
      ? text(p.initials, { fontSize: 150, fontWeight: 600, color: C.text, letterSpacing: -2 })
      : text("MGP", { fontFamily: "Anton", fontSize: 128, color: C.brand, letterSpacing: 4 });

  // Sizes never mix a width with padding or a border, so the card comes out the same whichever box
  // model the renderer uses: the ring is a white circle with the photo's circle inside it
  const fill = { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 };
  return box({ width: INVITE_SIZE, height: INVITE_SIZE, position: "relative", backgroundColor: "#000000", color: C.text, fontFamily: "Geist" },
    art
      ? img(art, INVITE_SIZE, INVITE_SIZE, { position: "absolute", left: 0, top: 0 })
      : box({ ...fill, backgroundImage: "linear-gradient(180deg, #000000 0%, #000000 30%, #06301C 68%, #000000 100%)" }),
    // The scrim: the art stays bright behind the photo and goes dark under the words
    box({ ...fill, backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.88) 80%, rgba(0,0,0,0.94) 100%)" }),
    box({ ...fill, flexDirection: "column", alignItems: "center", paddingTop: 150, paddingBottom: 92 },
      box({ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: C.text, alignItems: "center", justifyContent: "center",
        boxShadow: "0 30px 120px rgba(0,0,0,0.6)" },
        box({ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: named || avatar ? C.ring : "#000000", alignItems: "center", justifyContent: "center", overflow: "hidden" },
          face)),
      box({ marginTop: -64, maxWidth: 1040, backgroundColor: C.text, color: C.ink, borderRadius: 40, paddingLeft: 56, paddingRight: 56, paddingTop: 16, paddingBottom: 6,
        fontFamily: "Anton", fontSize: pillSize(pill), lineHeight: 1.2, letterSpacing: 2 }, pill),
      box({ flexGrow: 1 }),
      text(line, { fontSize: found ? 68 : 60, fontWeight: 600, letterSpacing: -1, color: C.text }),
      text("MGP", { marginTop: 28, fontFamily: "Anton", fontSize: 52, letterSpacing: 3, color: C.brand })),
  );
}
