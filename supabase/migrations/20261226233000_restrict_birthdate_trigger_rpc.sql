begin;

-- Birth-date validation is invoked only by its table trigger.
-- Remove direct RPC execution from API roles.
alter function public.enforce_profile_birth_date_age()
  set search_path = '';
revoke all on function public.enforce_profile_birth_date_age()
  from public, anon, authenticated;

commit;
