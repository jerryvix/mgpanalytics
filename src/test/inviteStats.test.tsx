import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { InvitesSection, InvitesView } from "@/components/dashboard/admin/InvitesSection";
import { acceptRate, INVITE_STATS_KEY, parseInviteStats, type InviteStats } from "@/lib/inviteStats";

// The admin panel's Invites section (admin_invite_stats), under Traction
const raw = {
  generated_at: "2026-12-23T18:00:00Z",
  variants: [
    { variant: "get_this_money", sent: 10, accepted: 6 },
    { variant: "thank_me_later", sent: "12", accepted: 5 },
    { variant: "something_else", sent: 99, accepted: 99 },
  ],
  senders: 7,
  sent_5: 2,
  waitlisted_now: 31,
  admitted_via: { pass: 11, waitlist: 4, device: 1, share: 6 },
  share_links: { made: 3, people_in: 6 },
};

describe("Invite stats (lib/inviteStats.ts)", () => {
  it("reads the RPC's jsonb defensively, both messages always listed", () => {
    expect(parseInviteStats(null)).toBeNull();
    expect(parseInviteStats([])).toBeNull();
    expect(parseInviteStats("nope")).toBeNull();
    const s = parseInviteStats(raw)!;
    expect(s.variants).toEqual([
      { variant: "thank_me_later", label: "Thank Me Later 🫡", sent: 12, accepted: 5 },
      { variant: "get_this_money", label: "Let's Get This Money", sent: 10, accepted: 6 },
    ]);
    expect(s.senders).toBe(7);
    expect(s.sent_5).toBe(2);
    expect(s.waitlisted_now).toBe(31);
    expect(s.admitted_via).toEqual({ pass: 11, sent_5: 0, waitlist: 4, device: 1 });
    const empty = parseInviteStats({ generated_at: "2026-12-23T18:00:00Z" })!;
    expect(empty.variants.map((v) => [v.sent, v.accepted])).toEqual([[0, 0], [0, 0]]);
    expect(empty.admitted_via).toEqual({ pass: 0, sent_5: 0, waitlist: 0, device: 0 });
    expect(s.share_links).toEqual({ made: 3, people_in: 6 });
    expect(empty.share_links).toEqual({ made: 0, people_in: 0 });
  });

  it("shows the accept rate as a whole percent, or a hyphen before any pass went out", () => {
    expect(acceptRate(12, 5)).toBe("42%");
    expect(acceptRate(10, 6)).toBe("60%");
    expect(acceptRate(0, 0)).toBe("-");
  });
});

describe("The admin panel's Invites section", () => {
  const s = parseInviteStats(raw) as InviteStats;

  it("lists each message with passes sent, accepted and the accept rate", () => {
    render(<InvitesView s={s} />);
    for (const label of ["Invites", "Message", "Sent", "Accepted", "Accept Rate", "Thank Me Later 🫡", "Let's Get This Money"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("Thank Me Later 🫡").closest("tr")).toHaveTextContent("Thank Me Later 🫡12542%");
    expect(screen.getByText("Let's Get This Money").closest("tr")).toHaveTextContent("Let's Get This Money10660%");
  });

  it("shows senders, the waitlist and how people got in, with Title Case labels", () => {
    render(<InvitesView s={s} />);
    for (const label of ["People Who Sent Passes", "People Who Sent 5", "On the Waitlist Now", "How People Got In", "Pass", "Sent 5", "Waitlist", "Device"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("Waitlist").parentElement).toHaveTextContent("Waitlist4");
    expect(screen.getByText("On the Waitlist Now").parentElement).toHaveTextContent("31");
  });

  it("shows shared links made and the people they let in", () => {
    const { container } = render(<InvitesView s={s} />);
    expect(container.textContent).toContain("Shared links: 3 made, 6 people in");
  });

  it("uses no em or en dashes and no trailing periods", () => {
    const { container } = render(<InvitesView s={s} />);
    const text = container.textContent ?? "";
    for (const d of [String.fromCharCode(0x2013), String.fromCharCode(0x2014)]) expect(text.includes(d)).toBe(false);
    for (const el of Array.from(container.querySelectorAll("div, span, p, th, td, h3, h4"))) {
      if (el.children.length === 0) expect(el.textContent?.trim()).not.toMatch(/\.$/);
    }
  });

  const renderSection = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return { client, ...render(<QueryClientProvider client={client}><InvitesSection /></QueryClientProvider>) };
  };

  it("shows the section from admin_invite_stats", async () => {
    rpc.mockReset();
    rpc.mockResolvedValue({ data: raw, error: null });
    renderSection();
    expect(await screen.findByText("Thank Me Later 🫡")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("admin_invite_stats");
  });

  it("shows nothing if the RPC errors (it isn't live yet)", async () => {
    rpc.mockReset();
    rpc.mockResolvedValue({ data: null, error: { message: "Could not find the function public.admin_invite_stats" } });
    const { client, container } = renderSection();
    await waitFor(() => expect(client.getQueryState(INVITE_STATS_KEY)?.status).toBe("error"));
    expect(container).toBeEmptyDOMElement();
  });
});
