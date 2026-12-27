alter table public.listings
  add column if not exists map_url text,
  add column if not exists hotel_category text,
  add column if not exists hotel_registration_number text,
  add column if not exists room_count integer,
  add column if not exists breakfast_included boolean not null default false,
  add column if not exists front_desk_24h boolean not null default false,
  add column if not exists booking_requirements jsonb not null default '{"require_guest_phone":true,"require_nationality":false,"require_arrival_time":true,"require_id_on_arrival":true,"require_child_ages":false,"require_special_requests":false}'::jsonb;

alter table public.listings
  add constraint listings_room_count_nonnegative check (room_count is null or room_count >= 0) not valid;
alter table public.listings validate constraint listings_room_count_nonnegative;

alter table public.bookings
  add column if not exists guest_details jsonb not null default '{}'::jsonb;

comment on column public.listings.map_url is 'Host-provided map share URL; coordinates remain in latitude/longitude for exact map pins.';
comment on column public.listings.booking_requirements is 'Per-property guest details required when submitting a booking request.';
comment on column public.bookings.guest_details is 'Guest-supplied booking details requested by the property; do not store identity document numbers here.';
