-- Public host profile exposes only fields intended for listing visitors.
create or replace view public.public_host_profiles
with (security_invoker=false, security_barrier=true)
as
select id, full_name, city, country, avatar_url, host_status
from public.profiles
where host_status='approved';
revoke all on public.public_host_profiles from public,anon,authenticated;
grant select on public.public_host_profiles to anon,authenticated;