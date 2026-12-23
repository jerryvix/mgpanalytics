-- Sending 5 passes gets you in right away (owner, Dec 23: "The key is sending... get as many
-- eyeballs as possible"). Replaces D-137's rule that 5 people had to open them. Opens by people
-- new to MGP are still recorded (passes_opened, invited_by) to measure reach, and still let a
-- sender in if they somehow get 5 opens first. Nothing is deleted.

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
  if (select count(*) from public.passes where sender_id = uid and kind = 'pass' and sent_at is not null) >= 5 then
    update public.profiles set admitted_at = now(), admitted_via = 'sent_5'
    where id = uid and admitted_at is null;
  end if;
  return public.my_access(false);
end;
$$;

revoke all on function public.mark_pass_sent(text) from public, anon;
grant execute on function public.mark_pass_sent(text) to authenticated;

-- Anyone who already sent 5 while the opens rule was in place gets in now
update public.profiles p set admitted_at = now(), admitted_via = 'sent_5'
where p.admitted_at is null
  and (select count(*) from public.passes s where s.sender_id = p.id and s.kind = 'pass' and s.sent_at is not null) >= 5;
