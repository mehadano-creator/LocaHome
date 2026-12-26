revoke all on public.listing_verifications, public.listing_reports from public, anon, authenticated;
grant select, insert, update on public.listing_verifications, public.listing_reports to authenticated;
