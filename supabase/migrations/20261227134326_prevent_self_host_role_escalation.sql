-- Prevent ordinary users from promoting themselves to approved hosts or admins.
-- The existing admin-review RPC is SECURITY DEFINER and still performs the
-- approval transition after checking private.is_admin().
create or replace function private.prevent_self_host_role_escalation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if (new.role is distinct from old.role
      or new.host_status is distinct from old.host_status)
     and not (select private.is_admin()) then
    raise exception 'Only an administrator may change account role or host approval status.';
  end if;
  return new;
end;
$function$;

revoke all on function private.prevent_self_host_role_escalation() from public, anon, authenticated;

drop trigger if exists profiles_prevent_self_host_role_escalation on public.profiles;
create trigger profiles_prevent_self_host_role_escalation
before update of role, host_status on public.profiles
for each row execute function private.prevent_self_host_role_escalation();
