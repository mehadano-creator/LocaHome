alter table public.coupons
  add column if not exists max_redemptions integer,
  add column if not exists redemption_count integer not null default 0;

create unique index if not exists coupons_code_upper_uidx
  on public.coupons (upper(trim(code)));

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  booking_id uuid not null references public.bookings(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  discount_percent numeric(5,2) not null,
  discount_amount numeric(12,2) not null,
  currency text not null default 'MAD',
  created_at timestamptz not null default now(),
  constraint coupon_redemptions_booking_unique unique (booking_id),
  constraint coupon_redemptions_discount_percent_check check (discount_percent > 0 and discount_percent <= 100),
  constraint coupon_redemptions_discount_amount_check check (discount_amount > 0)
);

alter table public.coupon_redemptions enable row level security;
revoke all on public.coupon_redemptions from anon, authenticated;
grant select on public.coupon_redemptions to authenticated;

drop policy if exists "Users view own coupon redemptions" on public.coupon_redemptions;
create policy "Users view own coupon redemptions"
  on public.coupon_redemptions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create or replace function public.apply_coupon_to_booking(p_booking_id uuid, p_code text)
returns table(discount_amount numeric, total_price numeric, coupon_code text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_coupon public.coupons%rowtype;
  v_booking public.bookings%rowtype;
  v_subtotal numeric(12,2);
  v_discount numeric(12,2);
  v_total numeric(12,2);
  v_currency text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_booking_id is null or nullif(upper(trim(p_code)), '') is null then
    raise exception 'Booking and coupon code are required';
  end if;

  select * into v_booking
    from public.bookings
   where id = p_booking_id
   for update;

  if not found or v_booking.guest_id <> v_uid then
    raise exception 'Booking not found';
  end if;
  if v_booking.status <> 'pending' then
    raise exception 'Coupon can only be applied to a pending booking';
  end if;
  if exists (select 1 from public.coupon_redemptions where booking_id = p_booking_id) then
    raise exception 'A coupon has already been applied to this booking';
  end if;

  select * into v_coupon
    from public.coupons
   where upper(trim(code)) = upper(trim(p_code))
   for update;

  if not found or not v_coupon.active or v_coupon.starts_at > now()
     or (v_coupon.ends_at is not null and v_coupon.ends_at <= now()) then
    raise exception 'Coupon is invalid or expired';
  end if;
  if v_coupon.discount_percent <= 0 or v_coupon.discount_percent > 100 then
    raise exception 'Coupon discount is invalid';
  end if;
  if v_coupon.max_redemptions is not null and v_coupon.redemption_count >= v_coupon.max_redemptions then
    raise exception 'Coupon redemption limit has been reached';
  end if;

  v_subtotal := coalesce((v_booking.pricing_breakdown->>'total')::numeric, v_booking.total_price);
  v_currency := coalesce(v_booking.currency, 'MAD');
  if v_subtotal <= 0 then
    raise exception 'Booking total is not eligible for a coupon';
  end if;
  v_discount := round(v_subtotal * v_coupon.discount_percent / 100, 2);
  if v_discount <= 0 then
    raise exception 'Coupon discount is too small to apply';
  end if;
  v_total := greatest(0, v_subtotal - v_discount);

  insert into public.coupon_redemptions(coupon_id, booking_id, user_id, discount_percent, discount_amount, currency)
  values (v_coupon.id, v_booking.id, v_uid, v_coupon.discount_percent, v_discount, v_currency);

  update public.coupons
     set redemption_count = redemption_count + 1
   where id = v_coupon.id;

  update public.bookings
     set total_price = v_total,
         pricing_breakdown = coalesce(pricing_breakdown, '{}'::jsonb) ||
           jsonb_build_object(
             'coupon_code', upper(trim(v_coupon.code)),
             'coupon_discount_percent', v_coupon.discount_percent,
             'coupon_discount_amount', v_discount,
             'pre_coupon_total', v_subtotal,
             'total', v_total
           ),
         updated_at = now()
   where id = v_booking.id;

  return query select v_discount, v_total, upper(trim(v_coupon.code));
end;
$function$;

revoke all on function public.apply_coupon_to_booking(uuid, text) from public, anon;
grant execute on function public.apply_coupon_to_booking(uuid, text) to authenticated;
