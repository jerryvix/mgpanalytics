-- Invite passes (D-131): MGP is invite only. A pass from a friend gets you in right away; without
-- one you join the waitlist, and you skip it by sending 5 passes. Unknown to the person, the
-- waitlist lets everyone in 24 hours after they joined it (owner, Dec 23: "don't tell them").
--
-- A pass is a link, mgp-analytics.com/i/<code>, sent from the person's own Messages (share sheet
-- now, a contacts list in the next app build). It lasts 24 hours from when it was sent and is
-- good for one person. Each person has 5 passes out at a time: one comes back when a friend
-- accepts it or when it expires. Each pass carries one of two messages, picked at random, so the
-- admin panel can show which one gets more friends in (A/B, owner Dec 23).
--
-- Everyone here before this migration is grandfathered in.

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists invited_by uuid references auth.users(id) on delete set null,
  add column if not exists admitted_at timestamptz,
  add column if not exists admitted_via text,
  add column if not exists waitlisted_at timestamptz;

comment on column public.profiles.display_name is 'The name on passes this person sends; the card shows the first name and last initial only';
comment on column public.profiles.admitted_via is 'existing | pass | sent_5 | waitlist | device | admin';

update public.profiles
set admitted_at = coalesce(created_at, now()), admitted_via = 'existing'
where admitted_at is null;

create table if not exists public.passes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  sender_id uuid not null references auth.users(id) on delete cascade,
  variant text not null check (variant in ('thank_me_later', 'get_this_money')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  expires_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz
);
create index if not exists passes_sender_idx on public.passes (sender_id, created_at desc);

alter table public.passes enable row level security;
drop policy if exists "Admins can read passes" on public.passes;
create policy "Admins can read passes" on public.passes
  for select using (public.has_role(auth.uid(), 'admin'::public.app_role));

-- 10 characters from 31 that can't be misread (no 0, o, 1, l, i)
create or replace function public.new_pass_code()
returns text
language plpgsql
volatile
set search_path = public, pg_temp
as $$
declare
  alphabet constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  b bytea := extensions.gen_random_bytes(10);
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(alphabet, (get_byte(b, i) % 31) + 1, 1);
  end loop;
  return out;
end;
$$;

-- "Jerry Vixamar" -> first "Jerry", short "Jerry V". The full name never leaves the database.
create or replace function public.pass_names(p_name text)
returns jsonb
language sql
immutable
as $$
  with parts as (
    select regexp_split_to_array(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), ' ') as w
  )
  select case
    when coalesce(btrim(p_name), '') = '' then jsonb_build_object('first_name', null, 'short_name', null, 'initials', null)
    else jsonb_build_object(
      'first_name', w[1],
      'short_name', w[1] || case when array_length(w, 1) > 1 then ' ' || upper(left(w[array_length(w, 1)], 1)) else '' end,
      'initials', upper(left(w[1], 1)) || case when array_length(w, 1) > 1 then upper(left(w[array_length(w, 1)], 1)) else '' end
    )
  end
  from parts;
$$;

-- When a pass stops working: 24 hours after it was sent (or made, if it was never marked sent)
create or replace function public.pass_expiry(p public.passes)
returns timestamptz
language sql
immutable
as $$
  select coalesce(p.expires_at, p.created_at + interval '24 hours');
$$;

-- The caller's door: in or on the waitlist, their passes, and the name and photo on their card.
-- The first call puts a new person on the waitlist; a call 24 hours later lets them in.
-- p_device_admitted: this phone was let in before (someone who signed out, or signed in on the
-- web, gets a new account id and keeps their place).
create or replace function public.my_access(p_device_admitted boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  meta jsonb;
  inviter public.profiles;
begin
  if uid is null then
    return jsonb_build_object('admitted', false, 'signed_out', true);
  end if;

  select * into p from public.profiles where id = uid;
  if not found then
    insert into public.profiles (id) values (uid) on conflict (id) do nothing;
    select * into p from public.profiles where id = uid;
  end if;

  -- The name and photo Apple or Google shared, the first time we see them
  if p.display_name is null or p.avatar_url is null then
    select raw_user_meta_data into meta from auth.users where id = uid;
    update public.profiles set
      display_name = coalesce(display_name, nullif(left(btrim(coalesce(meta->>'full_name', meta->>'name', '')), 40), '')),
      avatar_url = coalesce(avatar_url, nullif(coalesce(meta->>'avatar_url', meta->>'picture', ''), ''))
    where id = uid
    returning * into p;
  end if;

  if p.admitted_at is null then
    if p_device_admitted then
      update public.profiles set admitted_at = now(), admitted_via = 'device' where id = uid returning * into p;
    elsif p.waitlisted_at is null then
      update public.profiles set waitlisted_at = now() where id = uid returning * into p;
    elsif p.waitlisted_at < now() - interval '24 hours' then
      update public.profiles set admitted_at = now(), admitted_via = 'waitlist' where id = uid returning * into p;
    end if;
  end if;

  if p.invited_by is not null then
    select * into inviter from public.profiles where id = p.invited_by;
  end if;

  return jsonb_build_object(
    'admitted', p.admitted_at is not null,
    'name', p.display_name,
    'avatar_url', p.avatar_url,
    'sent', (select count(*) from public.passes where sender_id = uid and sent_at is not null),
    'out', (select count(*) from public.passes
      where sender_id = uid and sent_at is not null and accepted_at is null and public.pass_expiry(passes) > now()),
    'accepted', (select count(*) from public.passes where sender_id = uid and accepted_at is not null),
    'invited_by', case when inviter.id is null then null
      else public.pass_names(inviter.display_name) || jsonb_build_object('avatar_url', inviter.avatar_url) end
  );
end;
$$;

-- The name and picture on the caller's passes. The picture is one of MGP's sports avatars
-- (mgp-analytics.com/avatars/...), a photo they uploaded to the avatars bucket, or the one Apple
-- or Google gave them.
create or replace function public.set_my_card(p_name text, p_avatar_url text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  v_name text := nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 40), '');
  meta jsonb;
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_avatar_url is not null
    and p_avatar_url !~ '^https://www\.mgp-analytics\.com/avatars/[a-z0-9-]+\.(jpg|png)$'
    and p_avatar_url not like 'https://vwezujtftfccamoduglp.supabase.co/storage/v1/object/public/avatars/' || uid::text || '/%' then
    select raw_user_meta_data into meta from auth.users where id = uid;
    if p_avatar_url is distinct from coalesce(meta->>'avatar_url', meta->>'picture') then
      raise exception 'that photo can''t be used' using errcode = '22023';
    end if;
  end if;
  update public.profiles
  set display_name = coalesce(v_name, display_name),
      avatar_url = coalesce(p_avatar_url, avatar_url)
  where id = uid;
  return public.my_access(false);
end;
$$;

-- A pass to send. Reuses one made in the last hour that never went out (a share sheet closed
-- without sending), so cancelled shares don't pile up.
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
  where sender_id = uid and sent_at is null and created_at > now() - interval '1 hour'
  order by created_at desc limit 1;
  if found then
    return jsonb_build_object('code', ps.code, 'variant', ps.variant);
  end if;

  if (select count(*) from public.passes
      where sender_id = uid and sent_at is not null and accepted_at is null and public.pass_expiry(passes) > now()) >= 5 then
    return jsonb_build_object('error', 'no_passes');
  end if;
  if (select count(*) from public.passes where sender_id = uid and created_at > now() - interval '1 day') >= 40 then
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

-- The share sheet says it went out: the 24 hours start now. The 5th pass sent lets the sender in.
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
  where code = lower(btrim(p_code)) and sender_id = uid;
  if not found then
    raise exception 'no such pass' using errcode = 'P0002';
  end if;
  if (select count(*) from public.passes where sender_id = uid and sent_at is not null) >= 5 then
    update public.profiles set admitted_at = now(), admitted_via = 'sent_5'
    where id = uid and admitted_at is null;
  end if;
  return public.my_access(false);
end;
$$;

-- What a pass link shows, to anyone with the link: who sent it and whether it still works.
-- status: open | expired | used | not_found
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
begin
  select * into ps from public.passes where code = lower(btrim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into sender from public.profiles where id = ps.sender_id;
  return public.pass_names(sender.display_name) || jsonb_build_object(
    'status', case
      when ps.accepted_at is not null then 'used'
      when public.pass_expiry(ps) <= now() then 'expired'
      else 'open' end,
    'expires_at', public.pass_expiry(ps),
    'avatar_url', sender.avatar_url
  );
end;
$$;

-- The caller takes a pass: they're in, and the sender gets the pass back. Someone already in
-- doesn't use it up. status: accepted | already_in | own | used | expired | not_found | signed_out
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
  select * into ps from public.passes where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into sender from public.profiles where id = ps.sender_id;
  who := public.pass_names(sender.display_name) || jsonb_build_object('avatar_url', sender.avatar_url);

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

-- Admin panel: passes sent and accepted, by message (the A/B test), and how people got in.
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
        'sent', (select count(*) from public.passes p where p.variant = v.variant and p.sent_at is not null),
        'accepted', (select count(*) from public.passes p where p.variant = v.variant and p.accepted_at is not null)
      ) order by v.variant)
      from (values ('thank_me_later'), ('get_this_money')) v(variant)
    ), '[]'::jsonb),
    'senders', (select count(distinct sender_id) from public.passes where sent_at is not null),
    'sent_5', (select count(*) from (
      select sender_id from public.passes where sent_at is not null group by sender_id having count(*) >= 5) s),
    'waitlisted_now', (select count(*) from public.profiles where admitted_at is null and waitlisted_at is not null),
    'admitted_via', coalesce((
      select jsonb_object_agg(admitted_via, n) from (
        select admitted_via, count(*) as n from public.profiles
        where admitted_at is not null and admitted_via is distinct from 'existing'
        group by admitted_via) a
    ), '{}'::jsonb)
  );
end;
$$;

revoke all on function public.new_pass_code() from public, anon, authenticated;
revoke all on function public.my_access(boolean) from public, anon;
revoke all on function public.set_my_card(text, text) from public, anon;
revoke all on function public.create_pass() from public, anon;
revoke all on function public.mark_pass_sent(text) from public, anon;
revoke all on function public.accept_pass(text) from public, anon;
revoke all on function public.admin_invite_stats() from public, anon;
grant execute on function public.my_access(boolean) to authenticated;
grant execute on function public.set_my_card(text, text) to authenticated;
grant execute on function public.create_pass() to authenticated;
grant execute on function public.mark_pass_sent(text) to authenticated;
grant execute on function public.accept_pass(text) to authenticated;
grant execute on function public.admin_invite_stats() to authenticated;
grant execute on function public.get_pass(text) to anon, authenticated;

-- Photos on passes: public to read, each person writes only their own folder (avatars/<uid>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png'];

drop policy if exists "Avatars: add your own" on storage.objects;
create policy "Avatars: add your own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Avatars: change your own" on storage.objects;
create policy "Avatars: change your own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Avatars: remove your own" on storage.objects;
create policy "Avatars: remove your own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
