-- Keep booking creation and state transitions under database control.
-- Guests may submit only the booking inputs; price and status are server-owned.
revoke all privileges on table public.bookings from anon, authenticated;

grant select on table public.bookings to authenticated;

grant insert (
  listing_id,
  guest_id,
  host_id,
  check_in,
  check_out,
  guests,
  guest_details,
  room_type_id,
  rooms_count,
  pricing_breakdown
) on table public.bookings to authenticated;

grant update (status) on table public.bookings to authenticated;

-- Even if a future grant is broadened, authenticated clients must start pending.
drop policy if exists "bookings must start pending" on public.bookings;
create policy "bookings must start pending"
  on public.bookings
  as restrictive
  for insert
  to authenticated
  with check (status = 'pending'::public.booking_status);
