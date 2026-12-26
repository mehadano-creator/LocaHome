-- Do not compare monthly prices with nightly prices when a listing changes price mode.
create or replace function public.notify_price_alerts_on_listing_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_new_price numeric; v_old_price numeric; v_same_unit boolean;
begin
 if new.price_per_night is not distinct from old.price_per_night then
  v_same_unit := true; v_new_price := new.price_per_month; v_old_price := old.price_per_month;
 elsif new.price_per_month is not distinct from old.price_per_month then
  v_same_unit := true; v_new_price := new.price_per_night; v_old_price := old.price_per_night;
 else
  v_same_unit := false;
 end if;
 if v_same_unit and v_new_price is not null and (v_old_price is null or v_new_price < v_old_price) then
  insert into public.notifications(user_id,type,title,body,link,metadata)
  select a.user_id,'price_drop','Baisse de prix : '||new.title,
   'Le prix est maintenant de '||v_new_price||' '||coalesce(new.currency,'MAD')||'.',
   '/?listing='||new.id::text,jsonb_build_object('listing_id',new.id,'new_price',v_new_price,'currency',new.currency)
  from public.price_alerts a
  where a.listing_id=new.id and a.active=true and a.currency=coalesce(new.currency,'MAD') and v_new_price<=a.target_price;
  update public.price_alerts set active=false,updated_at=now()
  where listing_id=new.id and active=true and currency=coalesce(new.currency,'MAD') and v_new_price<=target_price;
 end if;
 return new;
end $$;
revoke all on function public.notify_price_alerts_on_listing_change() from public,anon,authenticated;
