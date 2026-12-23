import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { compactNumber } from "@/lib/traction";
import { acceptRate, INVITE_STATS_KEY, parseInviteStats, type InviteStats } from "@/lib/inviteStats";

// Invites (the invite-only pass flow), under Traction: passes sent and accepted by message,
// who sends them, the waitlist, how people got in, and shared links (share passes). From public.admin_invite_stats (admins
// only; the RPC checks the role too). If the RPC isn't there or fails, the section stays out of
// the way and Traction shows as before.

async function fetchInviteStats(): Promise<InviteStats | null> {
  const { data, error } = await supabase.rpc("admin_invite_stats");
  if (error) throw new Error(error.message);
  return parseInviteStats(data);
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border bg-muted/20 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold text-foreground leading-tight tabular-nums">{compactNumber(value)}</div>
    </div>
  );
}

export function InvitesView({ s }: { s: InviteStats }) {
  const via = [
    { label: "Pass", value: s.admitted_via.pass },
    { label: "Sent 5", value: s.admitted_via.sent_5 },
    { label: "Waitlist", value: s.admitted_via.waitlist },
    { label: "Device", value: s.admitted_via.device },
  ];
  return (
    <section className="space-y-3" aria-label="Invites">
      <h3 className="text-xs font-medium text-foreground">Invites</h3>

      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-1 pr-2 text-left font-normal">Message</th>
              <th className="px-2 py-1 text-right font-normal">Sent</th>
              <th className="px-2 py-1 text-right font-normal">Accepted</th>
              <th className="py-1 pl-2 text-right font-normal whitespace-nowrap">Accept Rate</th>
            </tr>
          </thead>
          <tbody>
            {s.variants.map((v) => (
              <tr key={v.variant} className="border-b border-border/50">
                <td className="py-1 pr-2 text-foreground whitespace-nowrap">{v.label}</td>
                <td className="px-2 py-1 text-right tabular-nums text-foreground">{compactNumber(v.sent)}</td>
                <td className="px-2 py-1 text-right tabular-nums text-foreground">{compactNumber(v.accepted)}</td>
                <td className="py-1 pl-2 text-right tabular-nums text-foreground">{acceptRate(v.sent, v.accepted)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Tile label="People Who Sent Passes" value={s.senders} />
        <Tile label="People Who Sent 5" value={s.sent_5} />
        <Tile label="On the Waitlist Now" value={s.waitlisted_now} />
      </div>

      <div>
        <h4 className="mb-1 text-[11px] text-muted-foreground">How People Got In</h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {via.map((x) => (
            <Tile key={x.label} label={x.label} value={x.value} />
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground tabular-nums">
          Shared links: {compactNumber(s.share_links.made)} made, {compactNumber(s.share_links.people_in)} people in
        </p>
      </div>
    </section>
  );
}

/** The Invites section, or nothing while it loads or if the RPC errors */
export function InvitesSection() {
  const { data, error } = useQuery({
    queryKey: INVITE_STATS_KEY,
    queryFn: fetchInviteStats,
    staleTime: 60_000,
    retry: false,
  });
  if (error || !data) return null;
  return (
    <div className="mt-4 border-t border-border pt-4">
      <InvitesView s={data} />
    </div>
  );
}
