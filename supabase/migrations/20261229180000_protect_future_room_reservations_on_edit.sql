-- Protect future reservations when hosts edit hotel room inventory.
-- This replaces the earlier inventory guard with a per-day capacity check.
create or replace function private.guard_hotel_room_inventory_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.active and not new.active and exists (
    select 1
      from public.bookings b
     where b.room_type_id = old.id
       and b.status in ('pending','accepted')
       and b.check_out > current_date
  ) then
    raise exception 'Room category cannot be deactivated while future reservations are pending or accepted';
  end if;

  if old.active and not new.active then
    update public.listing_seasonal_rates
       set active = false, updated_at = now()
     where room_type_id = old.id
       and active = true;
  end if;

  if new.total_units < old.total_units and exists (
    with booked_by_day as (
      select stay_day::date as booking_day,
             sum(b.rooms_count)::integer as booked_units
        from public.bookings b
        cross join lateral generate_series(
          greatest(b.check_in, current_date)::timestamp,
          (b.check_out - 1)::timestamp,
          interval '1 day'
        ) as stay_day
       where b.room_type_id = old.id
         and b.status in ('pending','accepted')
         and b.check_out > current_date
       group by stay_day::date
    )
    select 1
      from booked_by_day
     where booked_units > new.total_units
  ) then
    raise exception 'Room inventory cannot be reduced below already reserved rooms';
  end if;

  if new.max_guests < old.max_guests and exists (
    select 1
      from public.bookings b
     where b.room_type_id = old.id
       and b.status in ('pending','accepted')
       and b.check_out > current_date
       and b.guests > new.max_guests * b.rooms_count
  ) then
    raise exception 'Room capacity cannot be reduced below guests in existing reservations';
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function private.guard_hotel_room_inventory_update() from public, anon, authenticated;

drop trigger if exists guard_hotel_room_inventory_update on public.hotel_room_types;
create trigger guard_hotel_room_inventory_update
before update of total_units, active, max_guests on public.hotel_room_types
for each row execute function private.guard_hotel_room_inventory_update();
