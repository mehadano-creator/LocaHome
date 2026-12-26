alter table public.listings
  add column if not exists virtual_tour_url text;

alter table public.listings
  add constraint listings_virtual_tour_url_https
  check (virtual_tour_url is null or virtual_tour_url ~* '^https://')
  not valid;

alter table public.listings
  validate constraint listings_virtual_tour_url_https;
