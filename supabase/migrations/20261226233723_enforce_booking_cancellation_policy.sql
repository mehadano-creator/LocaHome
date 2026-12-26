create or replace function private.guard_booking_cancellation_policy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_policy text;
  v_hours numeric;
begin
  if new.status is distinct from old.status
     and new.status = 'cancelled'
     and old.status = 'accepted'
     and not (select private.is_admin()) then
    if (select auth.uid()) is distinct from old.guest_id then
      raise exception 'Only the guest or an administrator may cancel this reservation.';
    end if;

    select l.cancellation_policy
      into v_policy
      from public.listings l
     where l.id = old.listing_id;

    v_hours := extract(epoch from (
      (old.check_in::timestamp at time zone 'UTC') - now()
    )) / 3600.0;

    if coalesce(v_policy, 'flexible') = 'strict'
       or (v_policy = 'moderate' and v_hours < 120)
       or (v_policy = 'flexible' and v_hours < 24) then
      raise exception 'This reservation is inside the non-refundable cancellation window. Contact LocaHome support for assistance.';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists guard_booking_cancellation_policy on public.bookings;
create trigger guard_booking_cancellation_policy
before update of status on public.bookings
for each row execute function private.guard_booking_cancellation_policy();

revoke all on function private.guard_booking_cancellation_policy() from public, anon, authenticated;
