-- D-149: accounts that belong to the MGP team (the owner's test accounts, the App Review login)
-- stay out of the owner's growth dashboard unless Include Team is on. Admins count as team already.
alter table public.profiles add column if not exists is_team boolean not null default false;
comment on column public.profiles.is_team is 'Team or test account: left out of the growth dashboard by default';

-- The owner's test account ("Jerr Test") and his phone's guest session from before sign-in was required
update public.profiles set is_team = true
where id in ('15362661-8e17-4b70-bca6-a3cfac6e09b0', '400e7498-9d71-47e0-b5c0-34b36e1d6fd7');
