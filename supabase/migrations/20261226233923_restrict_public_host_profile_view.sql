alter view public.public_host_profiles set (security_invoker = true);
revoke all on public.public_host_profiles from public, anon, authenticated;
