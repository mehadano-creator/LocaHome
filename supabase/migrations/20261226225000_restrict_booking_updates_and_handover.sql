revoke update on table public.bookings from authenticated;
grant update (status) on table public.bookings to authenticated;
drop policy if exists "handover parties update" on public.booking_handover;
create policy "handover parties update" on public.booking_handover for update to authenticated using (
 (host_id=(select auth.uid()) or guest_id=(select auth.uid())) and exists(select 1 from public.bookings b where b.id=booking_handover.booking_id and b.host_id=booking_handover.host_id and b.guest_id=booking_handover.guest_id and b.listing_id=booking_handover.listing_id)
) with check (
 (host_id=(select auth.uid()) or guest_id=(select auth.uid())) and exists(select 1 from public.bookings b where b.id=booking_handover.booking_id and b.host_id=booking_handover.host_id and b.guest_id=booking_handover.guest_id and b.listing_id=booking_handover.listing_id)
);