-- Share links are invite links (builds on 20261223060000_invite_passes.sql). When someone who's in
-- shares a game (or anything else) from the app, the link carries a share pass:
-- mgp-analytics.com/g/<sport>/<id>?p=<code>. The person who opens it sees what was shared, then
-- Accept Your Pass.
--
-- One shared card can land in a group chat, so a share pass lets up to 5 different people in
-- within 48 hours of when it was made. It stays invite only: only someone already in can make one,
-- and each person it lets in is recorded (pass_accepts). Share passes are separate from the 5
-- passes a person sends: they don't count as sent, don't take one of the 5 out, and don't count
-- toward the send-5 skip.
--
-- A share pass keeps sent_at, accepted_by and accepted_at empty (its acceptances live in
-- pass_accepts) and sets expires_at when it's made, so pass_expiry() reads 48 hours for it.

alter table public.passes
  add column if not exists kind text not null default 'pass',
  add column if not exists seats int;

alter table public.passes drop constraint if exists passes_kind_check;
alter table public.passes add constraint passes_kind_check check (kind in ('pass', 'share'));
alter table public.passes drop constraint if exists passes_seats_check;
alter table public.passes add constraint passes_seats_check
  check ((kind = 'pass' and seats is null) or (kind = 'share' and seats is not null and seats > 0));

comment on column public.passes.kind is 'pass: one person, 24 hours after it was sent | share: a shared link, up to seats people, 48 hours after it was made';
comment on column public.passes.seats is 'Share passes: how many different people the link can let in';
comment on column public.profiles.admitted_via is 'existing | pass | share | sent_5 | waitlist | device | admin';

create index if not exists passes_share_sender_idx on public.passes (sender_id, created_at desc) where kind = 'share';

-- Who each share pass let in, one row per person
create table if not exists public.pass_accepts (
  pass_id uuid not null references public.passes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  accepted_at timestamptz not null default now(),
  primary key (pass_id, user_id)
);

alter table public.pass_accepts enable row level security;
drop policy if exists "Admins can read pass accepts" on public.pass_accepts;
create policy "Admins can read pass accepts" on public.pass_accepts
  for select using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- A share pass for the caller's shared link. Reuses their newest one from the last 12 hours that
-- still has seats, so sharing three games in a night sends one code. Only someone who's in can
-- make one. At most 10 a day.
create or replace function public.create_share_pass()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  ps public.passes;
  v_code text;
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = uid and admitted_at is not null) then
    return jsonb_build_object('error', 'not_admitted');
  end if;

  select * into ps from public.passes p
  where p.sender_id = uid and p.kind = 'share'
    and p.created_at > now() - interval '12 hours'
    and public.pass_expiry(p) > now()
    and (select count(*) from public.pass_accepts a where a.pass_id = p.id) < p.seats
  order by p.created_at desc limit 1;
  if found then
    return jsonb_build_object('code', ps.code);
  end if;

  if (select count(*) from public.passes
      where sender_id = uid and kind = 'share' and created_at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('error', 'limit');
  end if;

  loop
    v_code := public.new_pass_code();
    exit when not exists (select 1 from public.passes where code = v_code);
  end loop;

  insert into public.passes (code, sender_id, variant, kind, seats, expires_at)
  values (v_code, uid, 'thank_me_later', 'share', 5, now() + interval '48 hours')
  returning * into ps;
  return jsonb_build_object('code', ps.code);
end;
$$;

-- create_pass, as before, looking at sent passes only (kind = 'pass'): a share pass is never the
-- unsent pass it reuses, and doesn't count toward the 40 a day
create or replace function public.create_pass()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  ps public.passes;
  v_code text;
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  select * into ps from public.passes
  where sender_id = uid and kind = 'pass' and sent_at is null and created_at > now() - interval '1 hour'
  order by created_at desc limit 1;
  if found then
    return jsonb_build_object('code', ps.code, 'variant', ps.variant);
  end if;

  if (select count(*) from public.passes
      where sender_id = uid and kind = 'pass' and sent_at is not null and accepted_at is null and public.pass_expiry(passes) > now()) >= 5 then
    return jsonb_build_object('error', 'no_passes');
  end if;
  if (select count(*) from public.passes where sender_id = uid and kind = 'pass' and created_at > now() - interval '1 day') >= 40 then
    return jsonb_build_object('error', 'limit');
  end if;

  loop
    v_code := public.new_pass_code();
    exit when not exists (select 1 from public.passes where code = v_code);
  end loop;

  insert into public.passes (code, sender_id, variant)
  values (v_code, uid, case when random() < 0.5 then 'thank_me_later' else 'get_this_money' end)
  returning * into ps;
  return jsonb_build_object('code', ps.code, 'variant', ps.variant);
end;
$$;

-- mark_pass_sent, as before, for sent passes only. A share pass code is a no-op (it never counts
-- as one of the 5 sent), so a stray call from the app can't skip the send-5 step.
create or replace function public.mark_pass_sent(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  update public.passes
  set sent_at = coalesce(sent_at, now()), expires_at = coalesce(expires_at, now() + interval '24 hours')
  where code = lower(btrim(p_code)) and sender_id = uid and kind = 'pass';
  if not found then
    if exists (select 1 from public.passes where code = lower(btrim(p_code)) and sender_id = uid and kind = 'share') then
      return public.my_access(false);
    end if;
    raise exception 'no such pass' using errcode = 'P0002';
  end if;
  if (select count(*) from public.passes where sender_id = uid and kind = 'pass' and sent_at is not null) >= 5 then
    update public.profiles set admitted_at = now(), admitted_via = 'sent_5'
    where id = uid and admitted_at is null;
  end if;
  return public.my_access(false);
end;
$$;

-- What a pass link shows, to anyone with the link. Now also: kind (pass | share) and seats_left.
-- status: open | expired | used | not_found. A share pass is open while it has seats and is under
-- 48 hours old, used once its seats are taken, expired after 48 hours.
create or replace function public.get_pass(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  ps public.passes;
  sender public.profiles;
  v_left int;
begin
  select * into ps from public.passes where code = lower(btrim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into sender from public.profiles where id = ps.sender_id;
  if ps.kind = 'share' then
    v_left := greatest(0, ps.seats - (select count(*) from public.pass_accepts where pass_id = ps.id)::int);
  else
    v_left := case when ps.accepted_at is null then 1 else 0 end;
  end if;
  return public.pass_names(sender.display_name) || jsonb_build_object(
    'status', case
      when ps.kind = 'share' and v_left = 0 then 'used'
      when ps.kind = 'pass' and ps.accepted_at is not null then 'used'
      when public.pass_expiry(ps) <= now() then 'expired'
      else 'open' end,
    'expires_at', public.pass_expiry(ps),
    'avatar_url', sender.avatar_url,
    'kind', ps.kind,
    'seats_left', v_left
  );
end;
$$;

-- accept_pass: a sent pass works exactly as before. A share pass lets the caller in while it has a
-- seat and is under 48 hours old, and records them in pass_accepts (admitted_via 'share').
-- status: accepted | already_in | own | used | expired | not_found | signed_out
create or replace function public.accept_pass(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  ps public.passes;
  sender public.profiles;
  who jsonb;
begin
  if uid is null then
    return jsonb_build_object('status', 'signed_out');
  end if;
  -- The row lock also lines up people taking seats on the same share pass at the same moment
  select * into ps from public.passes where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into sender from public.profiles where id = ps.sender_id;
  who := public.pass_names(sender.display_name) || jsonb_build_object('avatar_url', sender.avatar_url);

  if ps.kind = 'share' then
    if ps.sender_id = uid then
      return who || jsonb_build_object('status', 'own');
    elsif exists (select 1 from public.pass_accepts where pass_id = ps.id and user_id = uid) then
      return who || jsonb_build_object('status', 'accepted');
    elsif (select count(*) from public.pass_accepts where pass_id = ps.id) >= ps.seats then
      return who || jsonb_build_object('status', 'used');
    elsif public.pass_expiry(ps) <= now() then
      return who || jsonb_build_object('status', 'expired');
    elsif exists (select 1 from public.profiles where id = uid and admitted_at is not null) then
      return who || jsonb_build_object('status', 'already_in');
    end if;

    insert into public.pass_accepts (pass_id, user_id) values (ps.id, uid) on conflict do nothing;
    insert into public.profiles (id) values (uid) on conflict (id) do nothing;
    update public.profiles set admitted_at = now(), admitted_via = 'share', invited_by = ps.sender_id
    where id = uid;
    return who || jsonb_build_object('status', 'accepted');
  end if;

  if ps.sender_id = uid then
    return who || jsonb_build_object('status', 'own');
  elsif ps.accepted_by = uid then
    return who || jsonb_build_object('status', 'accepted');
  elsif ps.accepted_at is not null then
    return who || jsonb_build_object('status', 'used');
  elsif public.pass_expiry(ps) <= now() then
    return who || jsonb_build_object('status', 'expired');
  elsif exists (select 1 from public.profiles where id = uid and admitted_at is not null) then
    return who || jsonb_build_object('status', 'already_in');
  end if;

  update public.passes set accepted_by = uid, accepted_at = now(), sent_at = coalesce(sent_at, now())
  where id = ps.id;
  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  update public.profiles set admitted_at = now(), admitted_via = 'pass', invited_by = ps.sender_id
  where id = uid;
  return who || jsonb_build_object('status', 'accepted');
end;
$$;

-- Admin panel: as before (sent passes only), plus shared links: how many were made and how many
-- people they let in
create or replace function public.admin_invite_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'variant', v.variant,
        'sent', (select count(*) from public.passes p where p.kind = 'pass' and p.variant = v.variant and p.sent_at is not null),
        'accepted', (select count(*) from public.passes p where p.kind = 'pass' and p.variant = v.variant and p.accepted_at is not null)
      ) order by v.variant)
      from (values ('thank_me_later'), ('get_this_money')) v(variant)
    ), '[]'::jsonb),
    'senders', (select count(distinct sender_id) from public.passes where kind = 'pass' and sent_at is not null),
    'sent_5', (select count(*) from (
      select sender_id from public.passes where kind = 'pass' and sent_at is not null group by sender_id having count(*) >= 5) s),
    'waitlisted_now', (select count(*) from public.profiles where admitted_at is null and waitlisted_at is not null),
    'admitted_via', coalesce((
      select jsonb_object_agg(admitted_via, n) from (
        select admitted_via, count(*) as n from public.profiles
        where admitted_at is not null and admitted_via is distinct from 'existing'
        group by admitted_via) a
    ), '{}'::jsonb),
    'share_links', jsonb_build_object(
      'made', (select count(*) from public.passes where kind = 'share'),
      'people_in', (select count(*) from public.pass_accepts)
    )
  );
end;
$$;

revoke all on function public.create_share_pass() from public, anon;
grant execute on function public.create_share_pass() to authenticated;
-- create or replace keeps the grants the first migration set; restated so this file stands alone
revoke all on function public.create_pass() from public, anon;
revoke all on function public.mark_pass_sent(text) from public, anon;
revoke all on function public.accept_pass(text) from public, anon;
revoke all on function public.admin_invite_stats() from public, anon;
grant execute on function public.create_pass() to authenticated;
grant execute on function public.mark_pass_sent(text) to authenticated;
grant execute on function public.accept_pass(text) to authenticated;
grant execute on function public.admin_invite_stats() to authenticated;
grant execute on function public.get_pass(text) to anon, authenticated;
