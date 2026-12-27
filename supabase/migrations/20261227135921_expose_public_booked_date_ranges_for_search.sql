create or replace function public.get_public_listing_booked_ranges(p_listing_ids uuid[])
returns table(listing_id uuid, start_date date, end_date date)
language sql
stable
security definer
set search_path = ''
as $$
  select b.listing_id, b.check_in as start_date, b.check_out as end_date
  from public.bookings b
  join public.listings l on l.id = b.listing_id
  where l.status = 'published'
    and b.listing_id = any(coalesce(p_listing_ids, array[]::uuid[]))
    and b.status in ('pending', 'accepted')
    and b.check_out > current_date;
$$;

revoke all on function public.get_public_listing_booked_ranges(uuid[]) from public;
grant execute on function public.get_public_listing_booked_ranges(uuid[]) to anon, authenticated;
