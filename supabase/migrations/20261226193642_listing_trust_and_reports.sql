create table if not exists public.listing_verifications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  document_paths jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists listing_verifications_status_created_idx on public.listing_verifications(status, created_at);
create index if not exists listing_verifications_host_idx on public.listing_verifications(host_id, created_at desc);
alter table public.listing_verifications enable row level security;
drop policy if exists "Admins manage listing verifications" on public.listing_verifications;
create policy "Admins manage listing verifications" on public.listing_verifications for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Hosts view own listing verifications" on public.listing_verifications;
create policy "Hosts view own listing verifications" on public.listing_verifications for select to authenticated using (host_id = (select auth.uid()));
drop policy if exists "Hosts submit own listing verifications" on public.listing_verifications;
create policy "Hosts submit own listing verifications" on public.listing_verifications for insert to authenticated with check (
  host_id = (select auth.uid())
  and status = 'pending'
  and exists (select 1 from public.listings l where l.id = listing_id and l.host_id = (select auth.uid()))
);
create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('fake_listing','incorrect_information','suspected_scam','inappropriate_content','other')),
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists listing_reports_status_created_idx on public.listing_reports(status, created_at);
alter table public.listing_reports enable row level security;
drop policy if exists "Admins manage listing reports" on public.listing_reports;
create policy "Admins manage listing reports" on public.listing_reports for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Users view own listing reports" on public.listing_reports;
create policy "Users view own listing reports" on public.listing_reports for select to authenticated using (reporter_id = (select auth.uid()));
drop policy if exists "Users submit listing reports" on public.listing_reports;
create policy "Users submit listing reports" on public.listing_reports for insert to authenticated with check (reporter_id = (select auth.uid()));
revoke all on public.listing_verifications, public.listing_reports from anon;
grant select, insert, update, delete on public.listing_verifications, public.listing_reports to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-verification-docs', 'listing-verification-docs', false, 8388608, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false, file_size_limit=8388608, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Hosts upload listing verification documents" on storage.objects;
create policy "Hosts upload listing verification documents" on storage.objects for insert to authenticated with check (
 bucket_id = 'listing-verification-docs'
 and (storage.foldername(name))[1] = (select auth.uid())::text
 and exists (select 1 from public.listings l where l.id::text = (storage.foldername(name))[2] and l.host_id = (select auth.uid()))
);
drop policy if exists "Hosts read own listing verification documents" on storage.objects;
create policy "Hosts read own listing verification documents" on storage.objects for select to authenticated using (
 bucket_id = 'listing-verification-docs'
 and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
);
drop policy if exists "Admins delete listing verification documents" on storage.objects;
create policy "Admins delete listing verification documents" on storage.objects for delete to authenticated using (
 bucket_id = 'listing-verification-docs' and (select private.is_admin())
);
