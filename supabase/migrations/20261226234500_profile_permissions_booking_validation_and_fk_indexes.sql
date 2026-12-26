begin;

-- Keep profile edits limited to safe, self-service fields.
-- The previous table-level UPDATE grant overrode the intended column allow-list.
revoke update on table public.profiles from authenticated;
revoke update (
  id, full_name, avatar_url, cover_url, phone, country, city,
  birth_year, birth_date, role, host_status, identity_status,
  created_at, updated_at
) on table public.profiles from authenticated;
grant update (
  full_name, avatar_url, cover_url, phone, country, city,
  birth_year, birth_date, updated_at
) on table public.profiles to authenticated;

-- Approved hosts must still be able to edit their own contact/profile details.
-- Role and approval fields remain unmodifiable by clients because they are not granted.
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (
  id = (select auth.uid())
  and (
    (role = 'user'::account_role and host_status in ('none'::host_status,'pending'::host_status,'rejected'::host_status))
    or
    (role = 'host'::account_role and host_status = 'approved'::host_status)
  )
);

-- Enforce guest capacity and prevent new reservations in the past at the database boundary.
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
    where p.id = (select auth.uid())
      and p.identity_status = 'verified'
  )
  and exists (
    select 1 from public.listings l
    where l.id = bookings.listing_id
      and l.status = 'published'
      and l.host_id = bookings.host_id
      and l.host_id <> (select auth.uid())
      and bookings.guests <= l.max_guests
  )
);

-- Avoid per-row re-evaluation of auth.uid() in the affected RLS policies.
drop policy if exists "handover parties read" on public.booking_handover;
create policy "handover parties read" on public.booking_handover
for select to authenticated
using (host_id = (select auth.uid()) or guest_id = (select auth.uid()));

drop policy if exists "cohost owner insert" on public.listing_cohosts;
create policy "cohost owner insert" on public.listing_cohosts
for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.listings l
    where l.id = listing_cohosts.listing_id
      and l.host_id = (select auth.uid())
  )
);

drop policy if exists "cohost owner select" on public.listing_cohosts;
create policy "cohost owner select" on public.listing_cohosts
for select to authenticated
using (owner_id = (select auth.uid()) or invited_user_id = (select auth.uid()));

drop policy if exists "cohost owner update" on public.listing_cohosts;
create policy "cohost owner update" on public.listing_cohosts
for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

-- Add missing indexes to foreign-key columns to improve joins and parent-row updates/deletes.
do $$
declare
  fk record;
  cols text;
  idx_name text;
begin
  for fk in
    select c.conrelid, c.conname, c.conkey
    from pg_constraint c
    where c.contype = 'f'
      and c.connamespace = 'public'::regnamespace
      and cardinality(c.conkey) = 1
      and not exists (
        select 1
        from pg_index i
        where i.indrelid = c.conrelid
          and i.indisvalid
          and i.indpred is null
          and i.indkey[0] = c.conkey[1]
      )
  loop
    select string_agg(format('%I', a.attname), ', ' order by k.ord)
      into cols
    from unnest(fk.conkey) with ordinality k(attnum, ord)
    join pg_attribute a
      on a.attrelid = fk.conrelid and a.attnum = k.attnum;

    idx_name := left('idx_' || replace(fk.conname, '_fkey', ''), 63);
    execute format(
      'create index if not exists %I on %s (%s)',
      idx_name, fk.conrelid::regclass, cols
    );
  end loop;
end
$$;

commit;
