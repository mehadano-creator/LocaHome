-- Keep admin review RPCs callable from the app without granting users direct
-- UPDATE access to protected profile columns.
create or replace function private.admin_review_identity_verification(
  p_verification_id uuid,
  p_status text,
  p_admin_note text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
begin
  if not (select private.is_admin()) then
    raise exception 'not authorized';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'invalid status';
  end if;

  update public.identity_verifications
     set status = p_status,
         admin_note = nullif(btrim(p_admin_note),''),
         reviewed_by = (select auth.uid()),
         reviewed_at = now()
   where id = p_verification_id
   returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'verification not found';
  end if;

  update public.profiles
     set identity_status = case when p_status='approved' then 'verified' else 'unverified' end,
         updated_at = now()
   where id = v_user_id;
end;
$function$;

create or replace function private.admin_review_host_application(
  p_application_id uuid,
  p_status text,
  p_admin_note text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
begin
  if not (select private.is_admin()) then
    raise exception 'not authorized';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'invalid status';
  end if;

  update public.host_applications
     set status = p_status::public.host_status,
         admin_note = nullif(btrim(p_admin_note),''),
         reviewed_by = (select auth.uid()),
         reviewed_at = now()
   where id = p_application_id
   returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'application not found';
  end if;

  update public.profiles
     set host_status = p_status::public.host_status,
         role = case when p_status='approved' then 'host'::public.account_role else 'user'::public.account_role end,
         updated_at = now()
   where id = v_user_id;
end;
$function$;

revoke all on function private.admin_review_identity_verification(uuid,text,text) from public,anon;
revoke all on function private.admin_review_host_application(uuid,text,text) from public,anon;
grant execute on function private.admin_review_identity_verification(uuid,text,text) to authenticated;
grant execute on function private.admin_review_host_application(uuid,text,text) to authenticated;
grant usage on schema private to authenticated;

create or replace function public.admin_review_identity_verification(
  p_verification_id uuid,
  p_status text,
  p_admin_note text default null
) returns void
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_review_identity_verification($1,$2,$3);
$function$;

create or replace function public.admin_review_host_application(
  p_application_id uuid,
  p_status text,
  p_admin_note text default null
) returns void
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_review_host_application($1,$2,$3);
$function$;

revoke all on function public.admin_review_identity_verification(uuid,text,text) from public,anon;
revoke all on function public.admin_review_host_application(uuid,text,text) from public,anon;
grant execute on function public.admin_review_identity_verification(uuid,text,text) to authenticated;
grant execute on function public.admin_review_host_application(uuid,text,text) to authenticated;

-- Expose only approved hosts' public fields to anonymous visitors. The view
-- executes with invoker permissions, and anon has no access to private columns.
alter view public.public_host_profiles set (security_invoker = true);
revoke all on public.public_host_profiles from public,anon,authenticated;
revoke all on public.profiles from anon;
revoke select (
  id, full_name, avatar_url, phone, country, city, birth_year, role,
  host_status, identity_status, created_at, updated_at, birth_date, cover_url
) on public.profiles from anon;
grant select (id, full_name, city, country, avatar_url, host_status)
  on public.profiles to anon;
drop policy if exists "public approved host profiles" on public.profiles;
create policy "public approved host profiles" on public.profiles
for select to anon
using (role = 'host'::public.account_role and host_status = 'approved'::public.host_status);
grant select on public.public_host_profiles to anon;
