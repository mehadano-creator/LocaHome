create or replace function private.prevent_host_listing_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status
     and not (select private.is_admin()) then
    if not (
      old.host_id = (select auth.uid())
      and new.host_id = old.host_id
      and old.status in ('draft', 'rejected', 'published')
      and new.status = 'pending_review'
    ) then
      raise exception 'Hosts may only submit their own draft, rejected, or edited published listings for administrator review.';
    end if;
  end if;
  return new;
end;
$function$;
