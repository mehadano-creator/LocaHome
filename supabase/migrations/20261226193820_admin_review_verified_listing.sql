create unique index if not exists listing_verifications_one_pending_per_listing
on public.listing_verifications(listing_id) where status = 'pending';
create or replace function public.admin_review_listing_verification(
  p_verification_id uuid,
  p_status text,
  p_admin_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_listing_id uuid;
begin
  if auth.uid() is null or not (select private.is_admin()) then
    raise exception 'Administrator access required';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Invalid verification status';
  end if;
  update public.listing_verifications
     set status = p_status,
         admin_note = nullif(left(coalesce(p_admin_note,''),2000),''),
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_verification_id and status = 'pending'
   returning listing_id into v_listing_id;
  if v_listing_id is null then
    raise exception 'Verification request not found or already reviewed';
  end if;
  update public.listings
     set is_verified = (p_status = 'approved'),
         verified_at = case when p_status = 'approved' then now() else null end
   where id = v_listing_id;
  return v_listing_id;
end;
$$;
revoke all on function public.admin_review_listing_verification(uuid,text,text) from public, anon;
grant execute on function public.admin_review_listing_verification(uuid,text,text) to authenticated;
