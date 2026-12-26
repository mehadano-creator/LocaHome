create index if not exists price_alerts_listing_id_fk_idx
  on public.price_alerts (listing_id);

create index if not exists seasonal_offers_host_id_fk_idx
  on public.seasonal_offers (host_id);

create index if not exists seasonal_offers_listing_id_fk_idx
  on public.seasonal_offers (listing_id);
