-- The door, Dec 23 (owner): everyone new sends 5 passes or waits on the waitlist, invited or not.
-- - A friend's pass no longer lets you in. It brings you to the door and records who invited you.
-- - A pass counts for the sender only when someone new to MGP opens it and signs in (Apple, Google
--   or email): not a member, not the sender, and not already counted for anyone. 5 of those let
--   the sender in (admitted_via 'sent_5'). Sending alone no longer does.
-- - Guests (anonymous sessions) don't join the waitlist until they sign in, so the quiet 24-hour
--   waitlist can't let in someone MGP has no email for. A phone that was let in before still opens.
-- Nothing is deleted; people already in stay in.

create or replace function public.is_real_user(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select not coalesce(u.is_anonymous, false) from auth.users u where u.id = p_uid), false);
$$;
revoke all on function public.is_real_user(uuid) from public, anon, authenticated;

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
    elsif not public.is_real_user(uid) then
      null; -- a guest joins the waitlist when they sign in (Apple, Google or email)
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
    'guest', not public.is_real_user(uid),
    'name', p.display_name,
    'avatar_url', p.avatar_url,
    'sent', (select count(*) from public.passes where sender_id = uid and sent_at is not null),
    'out', (select count(*) from public.passes
      where sender_id = uid and sent_at is not null and accepted_at is null and public.pass_expiry(passes) > now()),
    -- New people who opened this person's passes (5 let them in)
    'accepted', public.passes_opened(uid),
    'invited_by', case when inviter.id is null then null
      else public.pass_names(inviter.display_name) || jsonb_build_object('avatar_url', inviter.avatar_url) end
  );
end;
$$;

-- The share sheet says it went out: the 24 hours start now. Sending alone doesn't let anyone in.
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
  return public.my_access(false);
end;
$$;

-- How many new people opened this sender's passes (normal and shared)
create or replace function public.passes_opened(p_sender uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (select count(*) from public.passes where sender_id = p_sender and kind = 'pass' and accepted_at is not null)::int
       + (select count(*) from public.pass_accepts pa join public.passes ps on ps.id = pa.pass_id where ps.sender_id = p_sender)::int;
$$;
revoke all on function public.passes_opened(uuid) from public, anon, authenticated;

-- Someone opened a pass in MGP. It counts for the sender when they're new to MGP; it never lets the
-- person who opened it in (they send 5 or wait, like everyone).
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
  me public.profiles;
  who jsonb;
begin
  if uid is null or not public.is_real_user(uid) then
    return jsonb_build_object('status', 'signed_out');
  end if;
  -- The row lock also lines up people opening the same pass at the same moment
  select * into ps from public.passes where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into sender from public.profiles where id = ps.sender_id;
  who := public.pass_names(sender.display_name) || jsonb_build_object('avatar_url', sender.avatar_url);

  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  select * into me from public.profiles where id = uid;

  if ps.sender_id = uid then
    return who || jsonb_build_object('status', 'own');
  elsif me.admitted_at is not null then
    return who || jsonb_build_object('status', 'already_in');
  elsif me.invited_by is not null then
    -- Already counted for a friend: a new person counts once
    return who || jsonb_build_object('status', 'accepted');
  end if;

  if ps.kind = 'share' then
    if (select count(*) from public.pass_accepts where pass_id = ps.id) >= ps.seats then
      return who || jsonb_build_object('status', 'used');
    elsif public.pass_expiry(ps) <= now() then
      return who || jsonb_build_object('status', 'expired');
    end if;
    insert into public.pass_accepts (pass_id, user_id) values (ps.id, uid) on conflict do nothing;
  else
    if ps.accepted_at is not null then
      return who || jsonb_build_object('status', 'used');
    elsif public.pass_expiry(ps) <= now() then
      return who || jsonb_build_object('status', 'expired');
    end if;
    update public.passes set accepted_by = uid, accepted_at = now(), sent_at = coalesce(sent_at, now())
    where id = ps.id;
  end if;

  update public.profiles set invited_by = ps.sender_id where id = uid;
  if public.passes_opened(ps.sender_id) >= 5 then
    update public.profiles set admitted_at = now(), admitted_via = 'sent_5'
    where id = ps.sender_id and admitted_at is null;
  end if;
  return who || jsonb_build_object('status', 'accepted');
end;
$$;

grant execute on function public.my_access(boolean) to authenticated;
grant execute on function public.mark_pass_sent(text) to authenticated;
grant execute on function public.accept_pass(text) to authenticated;
