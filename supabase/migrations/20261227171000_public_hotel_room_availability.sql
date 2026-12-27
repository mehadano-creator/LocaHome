create or replace function public.get_public_hotel_room_availability(
  p_listing_id uuid,
  p_check_in date,
  p_check_out date
)
returns table (
  id uuid,
  name text,
  description text,
  bed_configuration text,
  max_guests integer,
  total_units integer,
  available_units integer,
  price_per_night numeric,
  breakfast_included boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_listing_id is null or p_check_in is null or p_check_out is null
     or p_check_in < current_date or p_check_out <= p_check_in then
    raise exception 'Valid future check-in and check-out dates are required';
  end if;
  if not exists (
    select 1 from public.listings l
     where l.id = p_listing_id
       and l.status = 'published'
       and l.listing_type in ('hotel','riad')
  ) then
    return;
  end if;
  return query
  select rt.id, rt.name, rt.description, rt.bed_configuration,
         rt.max_guests, rt.total_units,
         greatest(0, rt.total_units - coalesce((
           select sum(b.rooms_count)::integer
             from public.bookings b
            where b.room_type_id = rt.id
              and b.status in ('pending','accepted')
              and pg_catalog.daterange(b.check_in,b.check_out,'[)') &&
                  pg_catalog.daterange(p_check_in,p_check_out,'[)')
         ),0)) as available_units,
         rt.price_per_night, rt.breakfast_included
    from public.hotel_room_types rt
   where rt.listing_id = p_listing_id
     and rt.active = true
   order by rt.price_per_night asc, rt.name asc;
end;
$function$;
revoke all on function public.get_public_hotel_room_availability(uuid,date,date) from public;
grant execute on function public.get_public_hotel_room_availability(uuid,date,date) to anon, authenticated;
comment on function public.get_public_hotel_room_availability(uuid,date,date) is 'Returns only public room category details and remaining inventory for a published hotel or riad and requested dates.';
