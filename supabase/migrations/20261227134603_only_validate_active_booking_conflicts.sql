create or replace function private.guard_booking_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Date conflicts matter only while a booking blocks inventory.
  -- Do not prevent cancellation, rejection, or completion because of a
  -- different booking that may later occupy the same dates.
  if new.status not in ('pending','accepted') then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.listing_id::text, 0)
  );

  if exists (
    select 1
      from public.bookings b
     where b.listing_id = new.listing_id
       and b.id is distinct from new.id
       and b.status in ('pending','accepted')
       and pg_catalog.daterange(b.check_in, b.check_out, '[)') &&
           pg_catalog.daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'These dates are no longer available';
  end if;

  if exists (
    select 1
      from public.listing_availability a
     where a.listing_id = new.listing_id
       and a.is_available = false
       and pg_catalog.daterange(a.start_date, a.end_date, '[)') &&
           pg_catalog.daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'The property is unavailable for these dates';
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_booking_dates() from public, anon, authenticated;
