-- Harden onboarding records: users may submit documents, never self-approve.
-- Keep one active or approved identity review per account. Rejected users may correct and resubmit.
create unique index if not exists identity_verifications_one_active_per_user
  on public.identity_verifications(user_id)
  where status in ('pending', 'approved');

-- Preserve existing rows and all existing account data.
revoke all privileges on table public.identity_verifications from anon, authenticated;
grant select on table public.identity_verifications to authenticated;
grant insert (user_id, document_type, front_path, back_path, selfie_path)
  on table public.identity_verifications to authenticated;

drop policy if exists "identity submissions must be pending" on public.identity_verifications;
create policy "identity submissions must be pending"
  on public.identity_verifications
  as restrictive
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and admin_note is null
  );

revoke all privileges on table public.host_applications from anon, authenticated;
grant select on table public.host_applications to authenticated;
grant insert (user_id, host_kind, legal_name, business_name, phone, city, documents)
  on table public.host_applications to authenticated;

drop policy if exists "host applications must be pending" on public.host_applications;
create policy "host applications must be pending"
  on public.host_applications
  as restrictive
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and admin_note is null
  );

-- Profiles are created by the trusted auth trigger. Clients can only edit
-- ordinary profile fields; role and verification states stay server-managed.
revoke all privileges on table public.profiles from anon, authenticated;
grant select (id, full_name, phone, country, city, avatar_url, host_status)
  on table public.profiles to anon;
grant select on table public.profiles to authenticated;
grant update (full_name, phone, country, city, birth_date, birth_year, avatar_url, cover_url, updated_at)
  on table public.profiles to authenticated;
