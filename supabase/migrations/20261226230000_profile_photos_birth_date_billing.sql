alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists cover_url text;
alter table public.profiles add constraint profiles_birth_date_reasonable check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= current_date - interval '18 years')) not valid;
alter table public.profiles validate constraint profiles_birth_date_reasonable;
grant update (birth_date, cover_url) on public.profiles to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-media','profile-media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "profile media public read" on storage.objects;
create policy "profile media public read" on storage.objects for select to public using (bucket_id='profile-media');
drop policy if exists "users upload own profile media" on storage.objects;
create policy "users upload own profile media" on storage.objects for insert to authenticated with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "users update own profile media" on storage.objects;
create policy "users update own profile media" on storage.objects for update to authenticated using (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

create table if not exists public.billing_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 billing_name text,
 billing_email text,
 billing_address text,
 billing_city text,
 billing_country text default 'Maroc',
 company_name text,
 tax_identifier text,
 updated_at timestamptz not null default now()
);
alter table public.billing_profiles enable row level security;
drop policy if exists "users manage own billing profile" on public.billing_profiles;
create policy "users manage own billing profile" on public.billing_profiles for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
revoke all on public.billing_profiles from anon;
grant select,insert,update,delete on public.billing_profiles to authenticated;
