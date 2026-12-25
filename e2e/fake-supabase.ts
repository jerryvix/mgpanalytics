/**
 * A stand-in for Supabase, answered inside the browser with page.route, so the onboarding tests
 * never reach the real project (D-143). It covers sign-in (guest, email sign-up and sign-in,
 * updating a guest into an account) and the door functions (get_pass, accept_pass, my_access,
 * set_my_card, create_pass, mark_pass_sent), with the server's rules: the 5th pass sent lets you in.
 * Built from the QA testers' harnesses (D-142).
 */
import type { Page, Route } from "@playwright/test";

const GUEST_ID = "00000000-0000-4000-8000-0000000000a1";
const MEMBER_ID = "00000000-0000-4000-8000-0000000000b2";
const AVATAR = "https://www.mgp-analytics.com/avatars/high-flyer.jpg";

export const OPEN_PASS = {
  status: "open",
  kind: "pass",
  first_name: "Jerry",
  short_name: "Jerry V",
  initials: "JV",
  avatar_url: AVATAR,
  expires_at: new Date(Date.now() + 864e5).toISOString(),
  seats_left: 1,
};

type User = { id: string; is_anonymous: boolean; email: string };
type AuthError = { status: number; code: string; message: string };

export type FakeOptions = {
  /** What get_pass answers for the link's code */
  pass?: Record<string, unknown>;
  /** An existing member: email sign-in lands as admitted */
  member?: boolean;
  /** Answers for successive PUT /user calls (a guest adding email, then password); null = ok */
  updates?: (AuthError | null)[];
  /** Answers for successive mark_pass_sent calls; "fail" = a 500 */
  marks?: ("ok" | "fail")[];
  /** Extra delay on every answer, in ms */
  latency?: number;
  /** my_access answers this many ms late, or not at all with "fail" (a 500) */
  access?: number | "fail";
};

export type Fake = {
  calls: string[];
  state: { sent: number; out: number; admitted: boolean; name: string | null; avatar_url: string | null };
};

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (u: User) =>
  `${b64({ alg: "HS256" })}.${b64({ sub: u.id, role: "authenticated", aud: "authenticated", is_anonymous: u.is_anonymous, email: u.email, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const userJson = (u: User) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  is_anonymous: u.is_anonymous,
  email: u.email,
  phone: "",
  app_metadata: { provider: u.is_anonymous ? "anonymous" : "email", providers: u.is_anonymous ? [] : ["email"] },
  user_metadata: {},
  identities: u.is_anonymous ? [] : [{ id: u.id, identity_id: `${u.id}-i`, user_id: u.id, provider: "email", identity_data: { email: u.email, sub: u.id } }],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});
const session = (u: User) => ({ access_token: jwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `r-${u.id.slice(-2)}`, user: userJson(u) });

export async function fakeSupabase(page: Page, opts: FakeOptions = {}): Promise<Fake> {
  let user: User | null = null;
  const fake: Fake = { calls: [], state: { sent: 0, out: 0, admitted: !!opts.member, name: opts.member ? "Pat Lee" : null, avatar_url: opts.member ? AVATAR : null } };
  const updates = [...(opts.updates ?? [])];
  const marks = [...(opts.marks ?? [])];

  const reply = async (route: Route, body: unknown, status = 200) => {
    if (opts.latency) await new Promise((r) => setTimeout(r, opts.latency));
    return route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  };
  const authError = (route: Route, e: AuthError) => reply(route, { code: e.code, error_code: e.code, msg: e.message, message: e.message }, e.status);

  const access = () => {
    if (!user) return { signed_out: true, admitted: false };
    if (user.is_anonymous) return { admitted: false, guest: true, sent: 0, out: 0, accepted: 0, invited_by: null };
    return { guest: false, accepted: 0, invited_by: null, ...fake.state };
  };

  // Anything not answered below is answered empty: nothing ever reaches the real project
  await page.route(/supabase\.co/, (route) => reply(route, route.request().method() === "GET" ? [] : {}));
  // The app feed with no games, the way it looks on a quiet day
  const sports = [{ key: "NFL" }, { key: "NBA" }];
  await page.route(/supabase\.co\/functions\/v1\//, (route) =>
    reply(route, route.request().url().includes("view=pulse") ? { mostMoney: [], biggestSplits: [], mostBets: [], lines: [], takes: [], trends: [], sports } : { games: [], sports }),
  );
  await page.route(/supabase\.co\/storage\/v1\//, (route) => reply(route, { Key: "avatars/x.jpg", Id: "1" }));
  await page.route(/supabase\.co\/rest\/v1\/(?!rpc)/, (route) => reply(route, route.request().method() === "GET" ? [] : {}));

  await page.route(/supabase\.co\/auth\/v1\//, async (route) => {
    const r = route.request();
    const url = new URL(r.url());
    const path = url.pathname.replace("/auth/v1", "");
    let body: { email?: string; password?: string } = {};
    try {
      body = r.postDataJSON() ?? {};
    } catch {
      body = {};
    }
    fake.calls.push(`auth ${r.method()} ${path}${body.email ? " email" : ""}${body.password ? " password" : ""}`);
    if (r.method() === "POST" && path === "/signup" && !body.email) {
      user = { id: GUEST_ID, is_anonymous: true, email: "" };
      return reply(route, session(user));
    }
    if (r.method() === "POST" && path === "/signup") {
      user = { id: MEMBER_ID, is_anonymous: false, email: body.email ?? "" };
      return reply(route, session(user));
    }
    if (r.method() === "POST" && path === "/token" && url.searchParams.get("grant_type") === "password") {
      user = { id: MEMBER_ID, is_anonymous: false, email: body.email ?? "" };
      return reply(route, session(user));
    }
    if (r.method() === "POST" && path === "/token") {
      return user ? reply(route, session(user)) : authError(route, { status: 400, code: "refresh_token_not_found", message: "Invalid Refresh Token" });
    }
    if (r.method() === "PUT" && path === "/user") {
      const e = updates.shift();
      if (e) return authError(route, e);
      if (user && body.email) user = { ...user, email: body.email, is_anonymous: false };
      return reply(route, user ? userJson(user) : {});
    }
    if (r.method() === "GET" && path === "/user") return user ? reply(route, userJson(user)) : reply(route, {}, 401);
    if (path === "/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    return reply(route, {});
  });

  await page.route(/supabase\.co\/rest\/v1\/rpc\//, (route) => {
    const r = route.request();
    const fn = r.url().split("/rpc/")[1].split("?")[0];
    let body: Record<string, unknown> = {};
    try {
      body = r.postDataJSON() ?? {};
    } catch {
      body = {};
    }
    fake.calls.push(`rpc ${fn}`);
    if (fn === "get_pass") return reply(route, opts.pass ?? OPEN_PASS);
    if (fn === "accept_pass") {
      if (!user || user.is_anonymous) return reply(route, { status: "signed_out" });
      return reply(route, { status: fake.state.admitted ? "already_in" : "accepted", first_name: "Jerry", short_name: "Jerry V", initials: "JV" });
    }
    if (fn === "my_access") {
      if (opts.access === "fail") return reply(route, { message: "boom" }, 500);
      if (opts.access) return new Promise<void>((done) => setTimeout(() => done(reply(route, access())), opts.access as number));
      return reply(route, access());
    }
    if (fn === "set_my_card") {
      fake.state.name = String(body.p_name ?? "");
      fake.state.avatar_url = String(body.p_avatar_url ?? "");
      return reply(route, access());
    }
    if (fn === "create_pass") {
      const n = fake.calls.filter((c) => c === "rpc create_pass").length;
      return reply(route, { code: `abcdefghj${"kmnpqrstuv"[n % 10]}`, variant: "thank_me_later" });
    }
    if (fn === "mark_pass_sent") {
      if (marks.shift() === "fail") return reply(route, { message: "boom" }, 500);
      fake.state.sent += 1;
      fake.state.out = Math.min(5, fake.state.out + 1);
      if (fake.state.sent >= 5) fake.state.admitted = true;
      return reply(route, access());
    }
    return reply(route, {});
  });

  return fake;
}
