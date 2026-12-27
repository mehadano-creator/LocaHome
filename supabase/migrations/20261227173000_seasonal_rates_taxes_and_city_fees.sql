alter table public.listings
  add column if not exists vat_percent numeric(5,2) not null default 0,
  add column if not exists vat_included boolean not null default false,
  add column if not exists city_tax_per_guest_per_night numeric(12,2) not null default 0,
  add column if not exists city_fee_per_stay numeric(12,2) not null default 0;

alter table public.listings
  drop constraint if exists listings_vat_percent_range,
  add constraint listings_vat_percent_range check (vat_percent between 0 and 100),
  drop constraint if exists listings_city_tax_nonnegative,
  add constraint listings_city_tax_nonnegative check (city_tax_per_guest_per_night >= 0 and city_fee_per_stay >= 0);

create table if not exists public.listing_seasonal_rates (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  room_type_id uuid references public.hotel_room_types(id) on delete cascade,
  name text not null default 'Seasonal rate',
  start_date date not null,
  end_date date not null,
  rate_type text not null check (rate_type in ('fixed','percent')),
  rate_value numeric(12,2) not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listing_seasonal_rates_date_order check (end_date >= start_date),
  constraint listing_seasonal_rates_value check (
    (rate_type = 'fixed' and rate_value >= 0)
    or (rate_type = 'percent' and rate_value between -90 and 500)
  )
);

create index if not exists listing_seasonal_rates_lookup_idx
  on public.listing_seasonal_rates(listing_id, room_type_id, start_date, end_date)
  where active = true;

alter table public.listing_seasonal_rates enable row level security;
revoke all on table public.listing_seasonal_rates from public, anon, authenticated;
grant select on table public.listing_seasonal_rates to anon, authenticated;
grant insert, update, delete on table public.listing_seasonal_rates to authenticated;

drop policy if exists "public can view published seasonal rates" on public.listing_seasonal_rates;
create policy "public can view published seasonal rates"
on public.listing_seasonal_rates for select to anon, authenticated
using (
  (active and exists (
    select 1 from public.listings l
     where l.id = listing_seasonal_rates.listing_id and l.status = 'published'
  ))
  or exists (
    select 1 from public.listings l
     where l.id = listing_seasonal_rates.listing_id and l.host_id = (select auth.uid())
  )
);

drop policy if exists "hosts manage own seasonal rates" on public.listing_seasonal_rates;
create policy "hosts manage own seasonal rates"
on public.listing_seasonal_rates for all to authenticated
using (exists (
  select 1 from public.listings l
   where l.id = listing_seasonal_rates.listing_id and l.host_id = (select auth.uid())
))
with check (
  exists (
    select 1 from public.listings l
     where l.id = listing_seasonal_rates.listing_id and l.host_id = (select auth.uid())
  )
  and (
    room_type_id is null or exists (
      select 1 from public.hotel_room_types rt
       where rt.id = listing_seasonal_rates.room_type_id
         and rt.listing_id = listing_seasonal_rates.listing_id
    )
  )
);

create or replace function private.guard_listing_seasonal_rate()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.end_date < new.start_date then
    raise exception 'Seasonal rate end date must be on or after start date';
  end if;
  if new.room_type_id is not null and not exists (
    select 1 from public.hotel_room_types rt
     where rt.id = new.room_type_id and rt.listing_id = new.listing_id
  ) then
    raise exception 'Room category does not belong to this property';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      new.listing_id::text || ':' || coalesce(new.room_type_id::text, 'listing'),
      0
    )
  );
  if new.active and exists (
    select 1 from public.listing_seasonal_rates r
     where r.listing_id = new.listing_id
       and r.room_type_id is not distinct from new.room_type_id
       and r.active
       and r.id is distinct from new.id
       and r.start_date <= new.end_date
       and r.end_date >= new.start_date
  ) then
    raise exception 'Seasonal date ranges cannot overlap for the same property or room category';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function private.guard_listing_seasonal_rate() from public, anon, authenticated;

drop trigger if exists guard_listing_seasonal_rate on public.listing_seasonal_rates;
create trigger guard_listing_seasonal_rate
before insert or update on public.listing_seasonal_rates
for each row execute function private.guard_listing_seasonal_rate();

create or replace function private.calculate_booking_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_listing public.listings%rowtype;
  v_room public.hotel_room_types%rowtype;
  v_nights integer;
  v_rooms integer;
  v_base_unit numeric(12,2);
  v_base_total numeric(14,2) := 0;
  v_discount numeric(14,2) := 0;
  v_cleaning numeric(12,2) := 0;
  v_extras numeric(14,2) := 0;
  v_deposit numeric(12,2) := 0;
  v_vat_rate numeric(5,2) := 0;
  v_vat numeric(14,2) := 0;
  v_vat_included boolean := false;
  v_city_tax numeric(14,2) := 0;
  v_city_fee numeric(12,2) := 0;
  v_taxable numeric(14,2) := 0;
  v_total numeric(14,2) := 0;
  v_day date;
  v_rate record;
  v_nightly numeric(12,2);
  v_item jsonb;
  v_service jsonb;
  v_service_name text;
  v_services jsonb := '[]'::jsonb;
  v_season_names jsonb := '[]'::jsonb;
  v_selected_names text[] := array[]::text[];
  v_monthly boolean := false;
  v_billing_units integer := 0;
begin
  select * into v_listing from public.listings where id = new.listing_id;
  if not found then raise exception 'Property not found'; end if;
  v_nights := new.check_out - new.check_in;
  if v_nights < 1 then raise exception 'Check-out must be after check-in'; end if;
  v_rooms := greatest(1, coalesce(new.rooms_count, 1));
  if new.room_type_id is not null then
    select * into v_room from public.hotel_room_types
     where id = new.room_type_id and listing_id = new.listing_id and active = true;
    if not found then raise exception 'Selected room category is unavailable'; end if;
    v_base_unit := coalesce(v_room.price_per_night, 0);
  else
    v_monthly := coalesce(v_listing.price_per_month, 0) > 0;
    v_base_unit := case when v_monthly then v_listing.price_per_month else coalesce(v_listing.price_per_night, 0) end;
  end if;

  if v_monthly then
    v_billing_units := ceil(v_nights::numeric / 30)::integer;
    v_base_total := v_base_unit * v_billing_units;
  else
    v_billing_units := v_nights;
    for v_day in select generate_series(new.check_in, new.check_out - 1, interval '1 day')::date loop
      v_nightly := v_base_unit;
      select r.rate_type, r.rate_value, r.name
        into v_rate
        from public.listing_seasonal_rates r
       where r.listing_id = new.listing_id
         and r.active
         and r.start_date <= v_day
         and r.end_date >= v_day
         and (r.room_type_id = new.room_type_id or r.room_type_id is null)
       order by (r.room_type_id is not null) desc
       limit 1;
      if found then
        if v_rate.rate_type = 'fixed' then
          v_nightly := v_rate.rate_value;
        else
          v_nightly := greatest(0, v_base_unit * (1 + v_rate.rate_value / 100));
        end if;
        if not (v_season_names @> pg_catalog.jsonb_build_array(v_rate.name)) then
          v_season_names := v_season_names || pg_catalog.jsonb_build_array(v_rate.name);
        end if;
      end if;
      v_base_total := v_base_total + v_nightly * v_rooms;
    end loop;
  end if;

  v_cleaning := greatest(0, coalesce(v_listing.cleaning_fee, 0));
  v_deposit := greatest(0, coalesce(v_listing.security_deposit, 0));
  for v_item in
    select value from pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(coalesce(new.pricing_breakdown->'selected_extras','[]'::jsonb)) = 'array'
           then coalesce(new.pricing_breakdown->'selected_extras','[]'::jsonb)
           else '[]'::jsonb end
    )
  loop
    v_service_name := nullif(pg_catalog.btrim(v_item->>'name'), '');
    if v_service_name is null or v_service_name = any(v_selected_names) then
      raise exception 'Invalid or duplicate optional service selection';
    end if;
    v_selected_names := pg_catalog.array_append(v_selected_names, v_service_name);
    select value into v_service
      from pg_catalog.jsonb_array_elements(coalesce(v_listing.extra_services, '[]'::jsonb))
     where value->>'name' = v_service_name
     limit 1;
    if not found then raise exception 'Selected optional service is no longer offered'; end if;
    v_extras := v_extras + greatest(0, coalesce((v_service->>'price')::numeric, 0));
    v_services := v_services || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'name', v_service_name,
        'price', greatest(0, coalesce((v_service->>'price')::numeric, 0)),
        'currency', coalesce(v_service->>'currency', v_listing.currency, 'MAD')
      )
    );
  end loop;

  v_vat_rate := greatest(0, coalesce(v_listing.vat_percent, 0));
  v_vat_included := coalesce(v_listing.vat_included, false);
  v_city_tax := greatest(0, coalesce(v_listing.city_tax_per_guest_per_night, 0)) * greatest(1, coalesce(new.guests, 1)) * v_nights;
  v_city_fee := greatest(0, coalesce(v_listing.city_fee_per_stay, 0));
  v_taxable := greatest(0, v_base_total - v_discount) + v_cleaning + v_extras;
  if v_vat_rate > 0 then
    if v_vat_included then
      v_vat := v_taxable - (v_taxable / (1 + v_vat_rate / 100));
    else
      v_vat := v_taxable * v_vat_rate / 100;
    end if;
  end if;
  v_total := v_taxable + case when v_vat_included then 0 else v_vat end + v_city_tax + v_city_fee;

  new.total_price := round(v_total, 2);
  new.currency := coalesce(v_listing.currency, 'MAD');
  new.pricing_breakdown := pg_catalog.jsonb_build_object(
    'nights', v_nights,
    'rate_type', case when v_monthly then 'monthly' else 'nightly' end,
    'billing_units', v_billing_units,
    'unit_price', v_base_unit,
    'rooms_count', v_rooms,
    'base_total', round(v_base_total, 2),
    'seasonal_rate_names', v_season_names,
    'discount_amount', round(v_discount, 2),
    'cleaning_fee', round(v_cleaning, 2),
    'selected_extras', v_services,
    'extras_total', round(v_extras, 2),
    'vat_percent', v_vat_rate,
    'vat_included', v_vat_included,
    'vat_amount', round(v_vat, 2),
    'city_tax_per_guest_per_night', coalesce(v_listing.city_tax_per_guest_per_night, 0),
    'city_tax_total', round(v_city_tax, 2),
    'city_fee_per_stay', round(v_city_fee, 2),
    'refundable_deposit', round(v_deposit, 2),
    'total', round(v_total, 2)
  );
  return new;
end;
$function$;

revoke all on function private.calculate_booking_price() from public, anon, authenticated;
drop trigger if exists calculate_booking_price on public.bookings;
create trigger calculate_booking_price
before insert on public.bookings
for each row execute function private.calculate_booking_price();

comment on table public.listing_seasonal_rates is 'Host-managed date-specific nightly price overrides or percentage adjustments. Room-specific rules take priority over listing-wide rules.';
comment on column public.listings.vat_included is 'When true, VAT is disclosed as included in the displayed taxable amount and is not added again.';
comment on column public.listings.city_tax_per_guest_per_night is 'Optional local city/tourist tax charged per guest per night.';
