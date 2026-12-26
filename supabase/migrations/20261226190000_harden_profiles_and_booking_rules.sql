begin;

-- Profiles: keep private contact and identity fields visible only to the owner and admins.
drop policy if exists "profiles are visible to signed-in users" on public.profiles;
drop policy if exists "users view own profile" on public.profiles;
drop policy if exists "admins view profiles" on public.profiles;
create policy "users view own profile" on public.profiles
for select to authenticated
using (id = (select auth.uid()));
create policy "admins view profiles" on public.profiles
for select to authenticated
using ((select private.is_admin()));

-- Users may edit profile fields, but not roles, host approval, or identity verification.
revoke update on table public.profiles from authenticated;
grant update (full_name, avatar_url, phone, country, city, birth_year, updated_at)
on table public.profiles to authenticated;

-- Hosts may only accept or reject a pending booking.
drop policy if exists "hosts respond to bookings" on public.bookings;
create policy "hosts respond to pending bookings" on public.bookings
for update to authenticated
using (host_id = (select auth.uid()) and status = 'pending')
with check (host_id = (select auth.uid()) and status in ('accepted','rejected'));

-- A guest can only start a conversation about a published listing owned by the selected host.
drop policy if exists "guests create conversations" on public.conversations;
create policy "guests create valid conversations" on public.conversations
for insert to authenticated
with check (
  guest_id = (select auth.uid())
  and guest_id <> host_id
  and exists (
    select 1 from public.listings l
    where l.id = conversations.listing_id
      and l.host_id = conversations.host_id
      and l.status = 'published'
      and l.host_id <> (select auth.uid())
  )
);

-- Serialize booking checks per listing and prevent overlapping pending/accepted bookings
-- or host-blocked date ranges. Uses half-open ranges [check_in, check_out).
create or replace function private.guard_booking_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.listing_id::text, 0));

  if exists (
    select 1 from public.bookings b
    where b.listing_id = new.listing_id
      and b.id is distinct from new.id
      and b.status in ('pending','accepted')
      and daterange(b.check_in, b.check_out, '[)') &&
          daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'These dates are no longer available';
  end if;

  if exists (
    select 1 from public.listing_availability a
    where a.listing_id = new.listing_id
      and a.is_available = false
      and daterange(a.start_date, a.end_date, '[)') &&
          daterange(new.check_in, new.check_out, '[)')
  ) then
    raise exception 'The property is unavailable for these dates';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_booking_dates on public.bookings;
create trigger guard_booking_dates
before insert or update of listing_id, check_in, check_out, status
on public.bookings
for each row execute function private.guard_booking_dates();

commit;
