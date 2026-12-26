-- Growth, trust and commercial features for LocaHome.
create table if not exists public.price_alerts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 target_price numeric(12,2) not null check (target_price > 0), currency text not null default 'MAD',
 active boolean not null default true, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(user_id,listing_id)
);
alter table public.price_alerts enable row level security;
revoke all on public.price_alerts from anon,authenticated;
grant select,insert,update,delete on public.price_alerts to authenticated;
create policy "Users manage own price alerts" on public.price_alerts for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table if not exists public.seasonal_offers (
 id uuid primary key default gen_random_uuid(), host_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 title text not null check(length(btrim(title)) between 3 and 100),
 discount_percent numeric(5,2) not null check(discount_percent>0 and discount_percent<=80),
 starts_on date not null, ends_on date not null, active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint seasonal_offers_dates check(ends_on>=starts_on)
);
alter table public.seasonal_offers enable row level security;
revoke all on public.seasonal_offers from anon,authenticated;
grant select,insert,update,delete on public.seasonal_offers to authenticated;
create policy "Public can view active seasonal offers" on public.seasonal_offers for select to anon,authenticated
 using(active=true and ends_on>=current_date and starts_on<=current_date);
create policy "Hosts manage offers for own listings" on public.seasonal_offers for all to authenticated
 using((select auth.uid())=host_id and exists(select 1 from public.listings l where l.id=listing_id and l.host_id=(select auth.uid())))
 with check((select auth.uid())=host_id and exists(select 1 from public.listings l where l.id=listing_id and l.host_id=(select auth.uid())));

create table if not exists public.business_inquiries (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 company_name text not null check(length(btrim(company_name)) between 2 and 160),
 contact_name text not null check(length(btrim(contact_name)) between 2 and 160),
 work_email text not null check(length(btrim(work_email))<=254), phone text, city text,
 expected_monthly_bookings integer check(expected_monthly_bookings is null or expected_monthly_bookings between 1 and 10000),
 details text, status text not null default 'new' check(status in ('new','contacted','qualified','closed')),
 created_at timestamptz not null default now()
);
alter table public.business_inquiries enable row level security;
revoke all on public.business_inquiries from anon,authenticated;
grant select,insert,update on public.business_inquiries to authenticated;
create policy "Businesses submit own inquiry" on public.business_inquiries for insert to authenticated
 with check((select auth.uid())=user_id);
create policy "Businesses view own inquiries" on public.business_inquiries for select to authenticated
 using((select auth.uid())=user_id);

create index if not exists price_alerts_user_active_idx on public.price_alerts(user_id,active);
create index if not exists seasonal_offers_listing_dates_idx on public.seasonal_offers(listing_id,starts_on,ends_on) where active=true;
create index if not exists business_inquiries_user_idx on public.business_inquiries(user_id,created_at desc);
