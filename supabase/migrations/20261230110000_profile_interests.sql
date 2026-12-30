-- Persist profile interests without changing existing profile data.
alter table public.profiles
  add column if not exists interests text[] not null default '{}'::text[];
