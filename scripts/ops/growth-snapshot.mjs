#!/usr/bin/env node
// Growth snapshot for the owner's MGP Growth dashboard (D-149). Writes three JSON files of rows:
//   people.json   one row per account: when they joined, got in or waitlisted, how they signed in
//   activity.json one row per person per US Eastern day they opened MGP (app or web) or asked the Analyst
//   passes.json   one row per pass: when it was sent and how many friends it brought in
//   updated.json  one row: when this snapshot was taken
// No full emails leave the database: people are keyed by a short id and named by first name and last initial
// (an account with no name shows the part of its email before the @, for the owner's eyes only).
// Usage: NODE_USE_ENV_PROXY=1 node scripts/ops/growth-snapshot.mjs <out-dir>
// Reads through the Supabase Management API. In a cloud session the proxy supplies the token.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] || 'growth-snapshot';
const API = 'https://api.supabase.com/v1/projects/vwezujtftfccamoduglp/database/query';
const TOKEN = `sbp_${'0'.repeat(40)}`; // a placeholder: the session's proxy swaps in the real token

async function q(query) {
  const r = await fetch(API, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
  if (!r.ok) throw new Error(`query failed ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const ET = "at time zone 'America/New_York'";
const people = await q(`
  select left(md5(u.id::text), 8) as u,
    coalesce(nullif(initcap(split_part(btrim(coalesce(p.display_name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), ' ', 1)), '')
      || coalesce(' ' || nullif(upper(left(split_part(btrim(coalesce(p.display_name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), ' ', 2), 1)), ''), ''),
      case when coalesce(u.is_anonymous, false) then 'Guest' else coalesce(nullif(split_part(u.email, '@', 1), ''), 'No Name') end) as name,
    to_char(u.created_at ${ET}, 'YYYY-MM-DD') as joined,
    to_char(p.admitted_at ${ET}, 'YYYY-MM-DD') as got_in,
    to_char(p.waitlisted_at ${ET}, 'YYYY-MM-DD') as waitlisted,
    coalesce(p.admitted_via, '') as via,
    case when coalesce(u.is_anonymous, false) then 'Guest' else initcap(coalesce(u.raw_app_meta_data->>'provider', 'email')) end as sign_in,
    (coalesce(p.is_team, false) or public.has_role(u.id, 'admin'::public.app_role) or split_part(u.email, '@', 2) = 'mgp-analytics.com') as team,
    (p.avatar_url is not null and p.display_name is not null) as has_card
  from auth.users u left join public.profiles p on p.id = u.id
  order by u.created_at`);

const activity = await q(`
  with opens as (
    select user_id, day, bool_or(source = 'app') as app, bool_or(source = 'web') as web from public.app_activity group by 1, 2
  ), asks as (
    select c.user_id, (m.created_at ${ET})::date as day, count(*) as asks
    from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.role = 'user' group by 1, 2
  ), usage as (
    select user_id, day, sum(count)::bigint as asks from public.analyst_usage group by 1, 2
  ), q as (
    -- the iPhone app counts questions in analyst_usage; the website also keeps the chat in messages
    select coalesce(a.user_id, x.user_id) as user_id, coalesce(a.day, x.day) as day, greatest(coalesce(a.asks, 0), coalesce(x.asks, 0)) as asks
    from asks a full join usage x on x.user_id = a.user_id and x.day = a.day
  )
  select left(md5(coalesce(o.user_id, a.user_id)::text), 8) as u, to_char(coalesce(o.day, a.day), 'YYYY-MM-DD') as day,
    coalesce(o.app, false) as app, coalesce(o.web, false) as web, coalesce(a.asks, 0)::int as asks
  from opens o full join q a on a.user_id = o.user_id and a.day = o.day
  where exists (select 1 from auth.users x where x.id = coalesce(o.user_id, a.user_id))
  order by 2, 1`);

const passes = await q(`
  select left(md5(p.sender_id::text), 8) as u, p.kind,
    to_char(p.created_at ${ET}, 'YYYY-MM-DD') as created,
    to_char(p.sent_at ${ET}, 'YYYY-MM-DD') as sent,
    ((p.accepted_by is not null)::int + (select count(*) from public.pass_accepts a where a.pass_id = p.id))::int as joined
  from public.passes p order by p.created_at`);

mkdirSync(out, { recursive: true });
const updated = [{ at: new Date().toISOString() }];
for (const [name, rows] of Object.entries({ people, activity, passes, updated })) {
  writeFileSync(join(out, `${name}.json`), JSON.stringify(rows));
  console.log(`${name}.json ${rows.length} rows`);
}
