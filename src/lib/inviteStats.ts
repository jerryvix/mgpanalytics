// The admin panel's Invites numbers: the shape public.admin_invite_stats() returns (migration
// 20261223060000_invite_passes.sql) and the helpers the section uses. Passes sent and accepted by
// message (the A/B test between the two texts), who sends passes, the waitlist, and how people got in.
// Shared links (share passes, migration 20261223070000_share_passes.sql): how many were made and how
// many people they let in.

/** The React Query key for admin_invite_stats (Traction's Refresh refreshes it too) */
export const INVITE_STATS_KEY = ["admin-invite-stats"] as const;

export type InviteVariant = "thank_me_later" | "get_this_money";

export interface InviteVariantStats {
  variant: InviteVariant;
  label: string;
  sent: number;
  accepted: number;
}

export interface InviteStats {
  generated_at: string;
  variants: InviteVariantStats[];
  senders: number;
  sent_5: number;
  waitlisted_now: number;
  admitted_via: { pass: number; sent_5: number; waitlist: number; device: number };
  share_links: { made: number; people_in: number };
}

/** The two messages a pass goes out with, in the order the section lists them */
export const VARIANT_LABEL: Record<InviteVariant, string> = {
  thank_me_later: "Thank Me Later 🫡",
  get_this_money: "Let's Get This Money",
};

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Reads the RPC's jsonb defensively: both messages always listed, missing numbers 0 */
export function parseInviteStats(raw: unknown): InviteStats | null {
  const r = obj(raw);
  if (!Object.keys(r).length) return null;
  const rows = (Array.isArray(r.variants) ? r.variants : []).map(obj);
  const via = obj(r.admitted_via);
  const shared = obj(r.share_links);
  return {
    generated_at: String(r.generated_at ?? ""),
    variants: (Object.keys(VARIANT_LABEL) as InviteVariant[]).map((variant) => {
      const row = rows.find((x) => x.variant === variant) ?? {};
      return { variant, label: VARIANT_LABEL[variant], sent: num(row.sent), accepted: num(row.accepted) };
    }),
    senders: num(r.senders),
    sent_5: num(r.sent_5),
    waitlisted_now: num(r.waitlisted_now),
    admitted_via: { pass: num(via.pass), sent_5: num(via.sent_5), waitlist: num(via.waitlist), device: num(via.device) },
    share_links: { made: num(shared.made), people_in: num(shared.people_in) },
  };
}

/** "42%" of sent passes accepted, or "-" before any went out */
export function acceptRate(sent: number, accepted: number): string {
  return sent > 0 ? `${Math.round((accepted / sent) * 100)}%` : "-";
}
