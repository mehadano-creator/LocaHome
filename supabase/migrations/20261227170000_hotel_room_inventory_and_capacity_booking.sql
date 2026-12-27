create table if not exists public.hotel_room_types (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  description text,
  bed_configuration text,
  max_guests integer not null default 2 check (max_guests between 1 and 30),
  total_units integer not null default 1 check (total_units between 1 and 10000),
  price_per_night numeric(12,2) not null check (price_per_night >= 0),
  breakfast_included boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hotel_room_types_listing_active_idx on public.hotel_room_types(listing_id, active);
alter table public.hotel_room_types enable row level security;
grant select on public.hotel_room_types to anon, authenticated;
grant insert, update, delete on public.hotel_room_types to authenticated;
drop policy if exists "public can view active hotel room types" on public.hotel_room_types;
create policy "public can view active hotel room types" on public.hotel_room_types
for select to anon, authenticated using (
  active and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'published')
  or exists (select 1 from public.listings l where l.id = listing_id and l.host_id = (select auth.uid()))
);
drop policy if exists "hosts manage own hotel room types" on public.hotel_room_types;
create policy "hosts manage own hotel room types" on public.hotel_room_types
for all to authenticated
using (exists (select 1 from public.listings l where l.id = listing_id and l.host_id = (select auth.uid())))
with check (exists (select 1 from public.listings l where l.id = listing_id and l.host_id = (select auth.uid())));
alter table public.bookings add column if not exists room_type_id uuid references public.hotel_room_types(id) on delete set null;
alter table public.bookings add column if not exists rooms_count integer not null default 1;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_rooms_count_positive') then
    alter table public.bookings add constraint bookings_rooms_count_positive check (rooms_count between 1 and 50) not valid;
  end if;
end $$;
alter table public.bookings validate constraint bookings_rooms_count_positive;
create index if not exists bookings_room_type_dates_idx on public.bookings(room_type_id, check_in, check_out) where status in ('pending','accepted');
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
      select coalesce(sum(b.rooms_count),0)::integer into v_booked_units
        from public.bookings b
       where b.room_type_id = new.room_type_id
         and b.id is distinct from new.id
         and b.status in ('pending','accepted')
         and pg_catalog.daterange(b.check_in,b.check_out,'[)') &&
             pg_catalog.daterange(new.check_in,new.check_out,'[)');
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
comment on table public.hotel_room_types is 'Sellable room categories and physical unit inventory for hotel and riad listings.';
comment on column public.bookings.rooms_count is 'Number of physical rooms reserved; used for hotel/riad inventory checks.';

drop policy if exists "verified guests request bookings" on public.bookings;
create policy "verified guests request bookings" on public.bookings
for insert to authenticated
with check (
  guest_id = (select auth.uid())
  and guest_id <> host_id
  and check_out > check_in
  and check_in >= current_date
  and guests >= 1
  and total_price >= 0
  and exists (
    select 1 from public.profiles p
     where p.id = (select auth.uid()) and p.identity_status = 'verified'
  )
  and exists (
    select 1 from public.listings l
     where l.id = bookings.listing_id
       and l.status = 'published'
       and l.host_id = bookings.host_id
       and l.host_id <> (select auth.uid())
       and (
         (l.listing_type in ('hotel','riad')
           and (
             exists (
               select 1 from public.hotel_room_types rt
                where rt.id = bookings.room_type_id
                  and rt.listing_id = l.id
                  and rt.active = true
                  and bookings.rooms_count between 1 and rt.total_units
                  and bookings.guests <= rt.max_guests * bookings.rooms_count
             )
             or (
               bookings.room_type_id is null
               and bookings.rooms_count = 1
               and bookings.guests <= l.max_guests
               and not exists (select 1 from public.hotel_room_types rt where rt.listing_id = l.id and rt.active)
             )
           ))
         or
         (l.listing_type not in ('hotel','riad')
           and bookings.room_type_id is null
           and bookings.rooms_count = 1
           and bookings.guests <= l.max_guests)
       )
  )
);
