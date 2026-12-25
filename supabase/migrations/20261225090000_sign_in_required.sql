-- Sign-in is required to get in (owner, Dec 25: "we should require a sign-in... that's how we're
-- going to get more distribution"). A phone that was let in before used to let in whoever opened
-- it next, even a guest who never signed in (a member who signed out, then reopened the app).
-- The phone's memory now only counts for a signed-in account. Same function as
-- 20261223080000_door_send_five.sql otherwise. D-144.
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
    if p_device_admitted and public.is_real_user(uid) then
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

grant execute on function public.my_access(boolean) to authenticated;
