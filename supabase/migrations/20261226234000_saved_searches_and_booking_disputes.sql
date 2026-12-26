create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Ma recherche',
  destination text not null default '',
  start_date date,
  end_date date,
  guests integer not null default 1 check (guests between 1 and 30),
  category text not null default 'Tous',
  created_at timestamptz not null default now(),
  constraint saved_searches_date_range check (start_date is null or end_date is null or end_date > start_date)
);
alter table public.saved_searches enable row level security;
drop policy if exists "Users manage own saved searches" on public.saved_searches;
create policy "Users manage own saved searches" on public.saved_searches for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create table if not exists public.booking_disputes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  opened_by uuid not null references auth.users(id) on delete restrict,
  against_user_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (length(trim(reason)) between 3 and 120),
  details text not null check (length(trim(details)) between 10 and 5000),
  status text not null default 'open' check (status in ('open','under_review','resolved','closed')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_disputes_not_self check (opened_by <> against_user_id)
);
create unique index if not exists booking_disputes_one_active_per_user_booking on public.booking_disputes (booking_id, opened_by) where status in ('open','under_review');
alter table public.booking_disputes enable row level security;
drop policy if exists "Participants view booking disputes" on public.booking_disputes;
create policy "Participants view booking disputes" on public.booking_disputes for select to authenticated
using (opened_by = (select auth.uid()) or against_user_id = (select auth.uid()) or (select private.is_admin()));
drop policy if exists "Booking participants open disputes" on public.booking_disputes;
create policy "Booking participants open disputes" on public.booking_disputes for insert to authenticated
with check (opened_by = (select auth.uid()) and exists (
  select 1 from public.bookings b where b.id = booking_id
  and (b.guest_id = (select auth.uid()) or b.host_id = (select auth.uid()))
  and b.status in ('accepted','completed')
  and against_user_id = case when b.guest_id = (select auth.uid()) then b.host_id else b.guest_id end
));
drop policy if exists "Admins manage booking disputes" on public.booking_disputes;
create policy "Admins manage booking disputes" on public.booking_disputes for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
grant select, insert, update, delete on public.saved_searches to authenticated;
grant select, insert on public.booking_disputes to authenticated;
grant update, delete on public.booking_disputes to authenticated;
