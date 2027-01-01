-- Keep account verification and privileged roles server-controlled.
-- Users may edit profile presentation/contact preferences, but cannot mark
-- themselves verified or grant themselves host/admin privileges.
revoke insert, update on table public.profiles from authenticated;

revoke insert (role, host_status, identity_status, created_at, updated_at)
  on table public.profiles from authenticated;
revoke update (id, role, host_status, identity_status, created_at)
  on table public.profiles from authenticated;

grant insert (
  id, full_name, avatar_url, phone, country, city, birth_year,
  birth_date, cover_url, interests, preferred_currency
) on table public.profiles to authenticated;

grant update (
  full_name, avatar_url, phone, country, city, birth_year,
  birth_date, cover_url, interests, preferred_currency, updated_at
) on table public.profiles to authenticated;

-- Phone numbers remain visible to the profile owner and authorized users,
-- not to anonymous visitors browsing public host profiles.
revoke select (phone) on table public.profiles from anon;
