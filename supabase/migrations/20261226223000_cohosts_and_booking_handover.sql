create table if not exists public.listing_cohosts (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.listings(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 invited_email text not null,
 invited_user_id uuid references auth.users(id) on delete set null,
 permissions jsonb not null default '{"manage_calendar":true,"manage_bookings":true}'::jsonb,
 status text not null default 'pending' check (status in ('pending','accepted','revoked')),
 created_at timestamptz not null default now(),
 unique(listing_id, invited_email)
);
alter table public.listing_cohosts enable row level security;
drop policy if exists "cohost owner select" on public.listing_cohosts;
create policy "cohost owner select" on public.listing_cohosts for select to authenticated using (owner_id=auth.uid() or invited_user_id=auth.uid());
drop policy if exists "cohost owner insert" on public.listing_cohosts;
create policy "cohost owner insert" on public.listing_cohosts for insert to authenticated with check (owner_id=auth.uid() and exists(select 1 from public.listings l where l.id=listing_id and l.host_id=auth.uid()));
drop policy if exists "cohost owner update" on public.listing_cohosts;
create policy "cohost owner update" on public.listing_cohosts for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());

create table if not exists public.booking_handover (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null unique references public.bookings(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 host_id uuid not null references auth.users(id) on delete cascade,
 guest_id uuid not null references auth.users(id) on delete cascade,
 checkin_done boolean not null default false,
 checkout_done boolean not null default false,
 checkin_notes text,
 checkout_notes text,
 checkin_at timestamptz,
 checkout_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.booking_handover enable row level security;
drop policy if exists "handover parties read" on public.booking_handover;
create policy "handover parties read" on public.booking_handover for select to authenticated using (host_id=auth.uid() or guest_id=auth.uid());
drop policy if exists "handover parties insert" on public.booking_handover;
create policy "handover parties insert" on public.booking_handover for insert to authenticated with check ((host_id=auth.uid() or guest_id=auth.uid()) and exists(select 1 from public.bookings b where b.id=booking_id and b.host_id=host_id and b.guest_id=guest_id and b.listing_id=listing_id));
drop policy if exists "handover parties update" on public.booking_handover;
create policy "handover parties update" on public.booking_handover for update to authenticated using (host_id=auth.uid() or guest_id=auth.uid()) with check (host_id=auth.uid() or guest_id=auth.uid());
