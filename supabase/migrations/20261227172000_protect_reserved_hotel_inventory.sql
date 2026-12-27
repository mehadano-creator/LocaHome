alter table public.bookings drop constraint if exists bookings_room_type_id_fkey;
alter table public.bookings
  add constraint bookings_room_type_id_fkey
  foreign key (room_type_id) references public.hotel_room_types(id) on delete restrict;

create or replace function private.guard_hotel_room_inventory_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.total_units < old.total_units and exists (
    select 1
      from public.bookings b
     where b.room_type_id = old.id
       and b.status in ('pending','accepted')
       and (
         select coalesce(sum(overlap.rooms_count),0)
           from public.bookings overlap
          where overlap.room_type_id = old.id
            and overlap.status in ('pending','accepted')
            and pg_catalog.daterange(overlap.check_in,overlap.check_out,'[)') &&
                pg_catalog.daterange(b.check_in,b.check_in + 1,'[)')
       ) > new.total_units
  ) then
    raise exception 'Room inventory cannot be reduced below already reserved rooms';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;
drop trigger if exists guard_hotel_room_inventory_update on public.hotel_room_types;
create trigger guard_hotel_room_inventory_update
before update of total_units, active on public.hotel_room_types
for each row execute function private.guard_hotel_room_inventory_update();
