alter table public.listings add column if not exists is_verified boolean not null default false;
alter table public.listings add column if not exists verified_at timestamptz;
create or replace function private.guard_listing_verified_flag()
returns trigger language plpgsql set search_path = public, private as $$
begin
  if new.is_verified is distinct from old.is_verified and not (select private.is_admin()) then
    raise exception 'Only LocaHome administrators can change listing verification.';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_listing_verified_flag on public.listings;
create trigger guard_listing_verified_flag before update of is_verified on public.listings
for each row execute function private.guard_listing_verified_flag();
