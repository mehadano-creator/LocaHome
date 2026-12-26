alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists cover_url text;

-- Keep the CHECK immutable; enforce the age rule in a trigger because CURRENT_DATE
-- is time-dependent and PostgreSQL does not allow it in CHECK constraints.
alter table public.profiles drop constraint if exists profiles_birth_date_reasonable;
alter table public.profiles drop constraint if exists profiles_birth_date_valid;
alter table public.profiles add constraint profiles_birth_date_valid
  check (birth_date is null or birth_date >= date '1900-01-01');

create or replace function public.enforce_profile_birth_date_age()
returns trigger
language plpgsql
as $$
begin
  if new.birth_date is not null and
     (new.birth_date > current_date - interval '18 years'
      or new.birth_date < date '1900-01-01') then
    raise exception 'You must be at least 18 years old and provide a valid birth date.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_enforce_birth_date_age on public.profiles;
create trigger profiles_enforce_birth_date_age
before insert or update of birth_date on public.profiles
for each row execute function public.enforce_profile_birth_date_age();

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
