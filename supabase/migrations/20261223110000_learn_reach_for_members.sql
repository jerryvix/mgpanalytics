-- QA fix (Dec 23): opening a friend's pass as someone already on MGP never recorded the number the
-- pass went to, so members kept showing up in Pick Friends (contradicting D-141). accept_pass now
-- learns the hash in that case too. Otherwise identical to 20261223080000. Nothing is deleted.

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
  elsif me.admitted_at is not null or me.invited_by is not null then
    -- Already on MGP (or already counted for a friend): the pass isn't used, but the number it
    -- went to is theirs, so Pick Friends stops listing them (D-141)
    if ps.to_hash is not null then
      insert into public.reach_hashes (hash, profile_id) values (ps.to_hash, uid) on conflict (hash) do nothing;
    end if;
    if me.admitted_at is not null then
      return who || jsonb_build_object('status', 'already_in');
    end if;
    -- A new person counts once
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

grant execute on function public.accept_pass(text) to authenticated;
