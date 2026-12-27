create or replace function public.accept_my_cohost_invites()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select lower(u.email), u.email_confirmed_at
    into v_email, v_email_confirmed_at
    from auth.users u
   where u.id = v_uid;

  if v_email is null or v_email_confirmed_at is null then
    raise exception 'A confirmed account email is required to accept co-host invitations';
  end if;

  update public.listing_cohosts c
     set invited_user_id = v_uid, status = 'accepted'
   where lower(c.invited_email) = v_email
     and c.status = 'pending'
     and c.owner_id <> v_uid;

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

revoke all on function public.accept_my_cohost_invites() from public, anon;
grant execute on function public.accept_my_cohost_invites() to authenticated;

drop policy if exists "admins view audit logs" on public.admin_audit_logs;