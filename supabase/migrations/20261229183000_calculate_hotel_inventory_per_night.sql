-- Calculate room availability per night, not by summing all bookings that touch any part of the requested range.
-- This prevents bookings on different nights from being incorrectly counted as simultaneous occupancy.
create or replace function private.guard_booking_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_listing public.listings%rowtype;
  v_room public.hotel_room_types%rowtype;
  v_booked_units integer;
begin
  if new.status not in ('pending','accepted') then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.listing_id::text, 0));
  select * into v_listing from public.listings where id = new.listing_id;
  if not found then raise exception 'Property not found'; end if;
  if v_listing.listing_type in ('hotel','riad') then
    if new.room_type_id is null then
      if exists (select 1 from public.hotel_room_types rt where rt.listing_id = new.listing_id and rt.active) then
        raise exception 'Choose a room type before booking this hotel or riad';
      end if;
      if exists (
        select 1 from public.bookings b
         where b.listing_id = new.listing_id and b.id is distinct from new.id
           and b.status in ('pending','accepted')
           and pg_catalog.daterange(b.check_in,b.check_out,'[)') &&
               pg_catalog.daterange(new.check_in,new.check_out,'[)')
      ) then
        raise exception 'These dates are no longer available';
      end if;
    else
      select * into v_room
        from public.hotel_room_types
       where id = new.room_type_id and listing_id = new.listing_id and active = true
       for update;
      if not found then raise exception 'This room type is no longer available'; end if;
      if new.rooms_count < 1 or new.rooms_count > v_room.total_units then
        raise exception 'Requested room count is not available';
      end if;
      if new.guests > v_room.max_guests * new.rooms_count then
        raise exception 'Guest count exceeds the selected room capacity';
      end if;
      select coalesce(max(daily.booked_units),0)::integer into v_booked_units
        from (
          select stay_day::date as stay_date,
                 coalesce(sum(b.rooms_count),0)::integer as booked_units
            from pg_catalog.generate_series(
                   new.check_in::timestamp,
                   (new.check_out - 1)::timestamp,
                   interval '1 day'
                 ) as stay_day
            left join public.bookings b
              on b.room_type_id = new.room_type_id
             and b.id is distinct from new.id
             and b.status in ('pending','accepted')
             and b.check_in <= stay_day::date
             and b.check_out > stay_day::date
           group by stay_day::date
        ) daily;
      if v_booked_units + new.rooms_count > v_room.total_units then
        raise exception 'Not enough rooms available for these dates';
      end if;
    end if;
  else
    if new.room_type_id is not null then
      raise exception 'Room types are only valid for hotels and riads';
    end if;
    if exists (
      select 1 from public.bookings b
       where b.listing_id = new.listing_id and b.id is distinct from new.id
         and b.status in ('pending','accepted')
         and pg_catalog.daterange(b.check_in,b.check_out,'[)') &&
             pg_catalog.daterange(new.check_in,new.check_out,'[)')
    ) then
      raise exception 'These dates are no longer available';
    end if;
  end if;
  if exists (
    select 1 from public.listing_availability a
     where a.listing_id = new.listing_id and a.is_available = false
       and pg_catalog.daterange(a.start_date,a.end_date,'[)') &&
           pg_catalog.daterange(new.check_in,new.check_out,'[)')
  ) then
    raise exception 'The property is unavailable for these dates';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_booking_dates() from public, anon, authenticated;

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
         (
           select min(greatest(0, rt.total_units - coalesce(daily.booked_units,0)))
             from (
               select stay_day::date as stay_date,
                      coalesce(sum(b.rooms_count),0)::integer as booked_units
                 from pg_catalog.generate_series(
                        p_check_in::timestamp,
                        (p_check_out - 1)::timestamp,
                        interval '1 day'
                      ) as stay_day
                 left join public.bookings b
                   on b.room_type_id = rt.id
                  and b.status in ('pending','accepted')
                  and b.check_in <= stay_day::date
                  and b.check_out > stay_day::date
                group by stay_day::date
             ) daily
         )::integer as available_units,
         rt.price_per_night, rt.breakfast_included
    from public.hotel_room_types rt
   where rt.listing_id = p_listing_id
     and rt.active = true
   order by rt.price_per_night asc, rt.name asc;
end;
$function$;
revoke all on function public.get_public_hotel_room_availability(uuid,date,date) from public;
grant execute on function public.get_public_hotel_room_availability(uuid,date,date) to anon, authenticated;
