-- Pick friends from Contacts, and hide people already on MGP (owner, Dec 23: "if I've already
-- been on the app, I then do not pop up when someone else tries to share it... we're really truly
-- reaching new people"). D-141.
--
-- MGP has no phone numbers (sign-in is Apple, Google or email), so it learns them from passes:
-- a pass sent to a contact remembers that contact's number as a one-way hash, and whoever opens
-- the pass is then known to own that hash. Contacts whose email matches an account are hidden
-- too. Hashes are sha256 of "mgp:tel:<digits>" or "mgp:mail:<lowercased email>", made on the
-- phone; MGP never receives a contact's name or number in plain text. Nothing is deleted.

alter table public.passes add column if not exists to_hash text;
create index if not exists passes_to_hash_idx on public.passes (to_hash) where to_hash is not null;

-- Hashes known to belong to someone on MGP. Read only through contacts_on_mgp below.
create table if not exists public.reach_hashes (
  hash text primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.reach_hashes enable row level security;
revoke all on public.reach_hashes from public, anon, authenticated;

-- When a pass sent to a contact is opened, the opener owns that contact's hash
create or replace function public.learn_reach_hash()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.to_hash is not null and new.accepted_by is not null and old.accepted_by is null then
    insert into public.reach_hashes (hash, profile_id) values (new.to_hash, new.accepted_by)
    on conflict (hash) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists passes_learn_reach on public.passes;
create trigger passes_learn_reach after update of accepted_by on public.passes
for each row execute function public.learn_reach_hash();

-- mark_pass_sent now also takes the hash of the number the pass went to (optional, so the
-- current app keeps working). Sending 5 still lets the sender in (D-140).
drop function if exists public.mark_pass_sent(text);
create or replace function public.mark_pass_sent(p_code text, p_to_hash text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  h text := case when p_to_hash ~ '^[0-9a-f]{64}$' then p_to_hash end;
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  update public.passes
  set sent_at = coalesce(sent_at, now()),
      expires_at = coalesce(expires_at, now() + interval '24 hours'),
      to_hash = coalesce(to_hash, h)
  where code = lower(btrim(p_code)) and sender_id = uid and kind = 'pass';
  if (select count(*) from public.passes where sender_id = uid and kind = 'pass' and sent_at is not null) >= 5 then
    update public.profiles set admitted_at = now(), admitted_via = 'sent_5'
    where id = uid and admitted_at is null;
  end if;
  return public.my_access(false);
end;
$$;

revoke all on function public.mark_pass_sent(text, text) from public, anon;
grant execute on function public.mark_pass_sent(text, text) to authenticated;

-- Which of these contact hashes to hide: people on MGP (learned from passes, or an account email),
-- and people who already have an unopened pass waiting from anyone.
create or replace function public.contacts_on_mgp(p_hashes text[])
returns text[]
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  hs text[];
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_hashes is null or cardinality(p_hashes) = 0 then
    return '{}';
  end if;
  if cardinality(p_hashes) > 4000 then
    raise exception 'too many contacts at once' using errcode = '22023';
  end if;
  with asked as (
    select distinct h from unnest(p_hashes) as h where h ~ '^[0-9a-f]{64}$'
  ), known as (
    select hash as h from public.reach_hashes
    union
    select to_hash from public.passes
    where to_hash is not null and sent_at is not null and accepted_at is null and expires_at > now()
    union
    select encode(sha256(convert_to('mgp:mail:' || lower(btrim(email)), 'UTF8')), 'hex')
    from auth.users where email is not null
  )
  select array_agg(a.h) into hs from asked a where a.h in (select k.h from known k);
  return coalesce(hs, '{}');
end;
$$;

revoke all on function public.contacts_on_mgp(text[]) from public, anon;
grant execute on function public.contacts_on_mgp(text[]) to authenticated;
