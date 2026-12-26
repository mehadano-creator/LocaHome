-- Enable public display of active offers, admin review of business leads,
-- and automatic in-app notifications when a watched listing drops in price.
grant select on public.seasonal_offers to anon;
grant update on public.business_inquiries to authenticated;
create policy "Admins manage business inquiries" on public.business_inquiries for all to authenticated
 using((select private.is_admin())) with check((select private.is_admin()));

create or replace function public.notify_price_alerts_on_listing_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_new_price numeric; v_old_price numeric;
begin
 v_new_price := case when new.price_per_night is not null then new.price_per_night else new.price_per_month end;
 v_old_price := case when old.price_per_night is not null then old.price_per_night else old.price_per_month end;
 if v_new_price is not null and (v_old_price is null or v_new_price < v_old_price) then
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
drop trigger if exists listings_notify_price_alerts on public.listings;
create trigger listings_notify_price_alerts after update of price_per_night,price_per_month,currency on public.listings
 for each row execute function public.notify_price_alerts_on_listing_change();
