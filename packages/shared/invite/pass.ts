/**
 * Invite passes (D-131): the link a pass travels as, the two messages it can carry (an A/B test,
 * owner Dec 23), the sports avatars people can pick instead of a photo (D-132), and the names a
 * pass card shows. Pure: used by the app and the website.
 */

export const SITE = 'https://www.mgp-analytics.com';

/** 10 characters from 31 that can't be misread (no 0, o, 1, l, i); see new_pass_code() */
export const PASS_CODE_RE = /^[2-9a-hjkmnp-z]{10}$/;

export const isPassCode = (s: string | null | undefined): s is string => !!s && PASS_CODE_RE.test(s);

/** The link a pass is sent as */
export const passUrl = (code: string) => `${SITE}/i/${code}`;

/**
 * A pass code from what someone pasted or opened: a pass link (mgp-analytics.com/i/<code>), the web
 * app with ?pass=<code>, an mgp://pass/<code> link, or the bare code. Null when there isn't one.
 */
export function passCodeFrom(text: string | null | undefined): string | null {
  const s = String(text ?? '').trim();
  if (!s) return null;
  const m = s.match(/(?:\/i\/|\/pass\/|[?&]pass=)([2-9a-hjkmnp-z]{10})(?![a-z0-9])/i);
  const code = (m ? m[1] : s).toLowerCase();
  return isPassCode(code) ? code : null;
}

export type PassVariant = 'thank_me_later' | 'get_this_money';

/** The text that goes with the link, picked at random per pass by create_pass() */
export const PASS_MESSAGES: Record<PassVariant, string> = {
  thank_me_later: 'Thank me later 🫡',
  get_this_money: "Let's get this money",
};

export const passMessage = (variant: string | null | undefined) =>
  PASS_MESSAGES[(variant as PassVariant) in PASS_MESSAGES ? (variant as PassVariant) : 'thank_me_later'];

/**
 * Sports avatars (D-132): original characters, not real players (owner asked for lookalikes of
 * famous athletes; likenesses of real people stay out for right of publicity and App Review).
 * The pictures live on the website at /avatars/<id>.jpg and ship in the app.
 */
export const AVATARS = [
  { id: 'high-flyer', label: 'High Flyer' },
  { id: 'big-man', label: 'Big Man' },
  { id: 'point-guard', label: 'Point Guard' },
  { id: 'logo-shooter', label: 'Logo Shooter' },
  { id: 'veteran-qb', label: 'Veteran QB' },
  { id: 'lineman', label: 'Lineman' },
  { id: 'slugger', label: 'Slugger' },
  { id: 'ace', label: 'Ace' },
  { id: 'golf-pro', label: 'Golf Pro' },
  { id: 'coach', label: 'Coach' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

export const avatarUrl = (id: AvatarId) => `${SITE}/avatars/${id}.jpg`;

/** The avatar a picture URL points at, or null for a photo */
export function avatarIdFrom(url: string | null | undefined): AvatarId | null {
  const m = String(url ?? '').match(/^https:\/\/www\.mgp-analytics\.com\/avatars\/([a-z0-9-]+)\.jpg$/);
  const hit = m ? AVATARS.find((a) => a.id === m[1]) : undefined;
  return hit ? hit.id : null;
}

/** "Jerry Vixamar" -> first "Jerry", short "Jerry V", initials "JV" (same as pass_names() in SQL) */
export function passNames(name: string | null | undefined): { first: string; short: string; initials: string } | null {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : '';
  // Array.from keeps an emoji whole instead of splitting it in half (QA, Dec 23)
  const lastInitial = last ? Array.from(last)[0].toUpperCase() : '';
  return {
    first,
    short: lastInitial ? `${first} ${lastInitial}` : first,
    initials: Array.from(first)[0].toUpperCase() + lastInitial,
  };
}

/** A name is good for a pass card: 1 to 40 characters once trimmed */
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 40);
