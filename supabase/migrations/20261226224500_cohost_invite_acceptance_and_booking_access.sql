create or replace function public.accept_my_cohost_invites()
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := auth.uid(); v_email text; v_count integer;
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 select lower(u.email) into v_email from auth.users u where u.id=v_uid;
 if v_email is null then raise exception 'No verified account email found'; end if;
 update public.listing_cohosts c set invited_user_id=v_uid,status='accepted'
 where lower(c.invited_email)=v_email and c.status='pending' and c.owner_id<>v_uid;
 get diagnostics v_count=row_count; return v_count;
end; $$;
revoke all on function public.accept_my_cohost_invites() from public;
revoke all on function public.accept_my_cohost_invites() from anon;
grant execute on function public.accept_my_cohost_invites() to authenticated;
drop policy if exists "cohost bookings view" on public.bookings;
create policy "cohost bookings view" on public.bookings for select to authenticated using (
 exists(select 1 from public.listing_cohosts c where c.listing_id=bookings.listing_id and c.invited_user_id=(select auth.uid()) and c.status='accepted' and coalesce((c.permissions->>'manage_bookings')::boolean,false))
);
drop policy if exists "cohosts respond to pending bookings" on public.bookings;
create policy "cohosts respond to pending bookings" on public.bookings for update to authenticated
using (status='pending' and exists(select 1 from public.listing_cohosts c where c.listing_id=bookings.listing_id and c.invited_user_id=(select auth.uid()) and c.status='accepted' and coalesce((c.permissions->>'manage_bookings')::boolean,false)))
with check (status in ('accepted','rejected') and exists(select 1 from public.listing_cohosts c where c.listing_id=bookings.listing_id and c.invited_user_id=(select auth.uid()) and c.status='accepted' and coalesce((c.permissions->>'manage_bookings')::boolean,false)));
drop policy if exists "handover parties insert" on public.booking_handover;
create policy "handover parties insert" on public.booking_handover for insert to authenticated with check (
 (host_id=(select auth.uid()) or guest_id=(select auth.uid())) and exists(select 1 from public.bookings b where b.id=booking_handover.booking_id and b.host_id=booking_handover.host_id and b.guest_id=booking_handover.guest_id and b.listing_id=booking_handover.listing_id)
);