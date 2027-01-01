-- Allow members to save the profile preferences already exposed by the app.
-- Keep the existing self-only profile RLS policy and all protected role/status fields.
alter table public.profiles
  add column if not exists preferred_currency text not null default 'MAD';

grant update (interests, preferred_currency)
  on table public.profiles to authenticated;
