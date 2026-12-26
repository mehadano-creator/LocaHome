begin;

-- Enforce identity verification in the database, not only in the React booking form.
create or replace function private.require_verified_guest_for_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_identity_status text;
begin
  if new.guest_id is null then
    raise exception 'A guest account is required to create a booking';
  end if;

  select p.identity_status
    into v_identity_status
    from public.profiles p
   where p.id = new.guest_id;

  if v_identity_status is distinct from 'verified' then
    raise exception 'Identity verification is required before booking';
  end if;

  return new;
end;
$$;

drop trigger if exists require_verified_guest_for_booking on public.bookings;
create trigger require_verified_guest_for_booking
before insert on public.bookings
for each row execute function private.require_verified_guest_for_booking();

-- A host must be approved before an administrator can publish one of their listings.
-- Existing published listings are not changed by this migration.
create or replace function private.require_approved_host_for_listing_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host_status text;
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    select p.host_status
      into v_host_status
      from public.profiles p
     where p.id = new.host_id;

    if v_host_status is distinct from 'approved' then
      raise exception 'Host approval is required before publishing a listing';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists require_approved_host_for_listing_publish on public.listings;
create trigger require_approved_host_for_listing_publish
before insert or update of status on public.listings
for each row execute function private.require_approved_host_for_listing_publish();

commit;
