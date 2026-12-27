alter table public.loyalty_transactions add column if not exists voucher_code text unique;
drop function if exists public.redeem_loyalty_points(integer);
create function public.redeem_loyalty_points(p_points integer)
returns table(points_remaining integer, voucher_amount_mad numeric, voucher_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_balance integer;
  v_code text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_points is null or p_points < 1000 or p_points > 100000 or p_points % 1000 <> 0 then
    raise exception 'Redemption must be in 1000-point increments';
  end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select coalesce(sum(points_delta),0)::integer into v_balance
    from public.loyalty_transactions where user_id=v_user;
  if v_balance < p_points then raise exception 'Insufficient loyalty points'; end if;
  v_code := 'LH-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  insert into public.loyalty_transactions(user_id,points_delta,transaction_type,description,voucher_code)
    values(v_user, -p_points, 'redeem', 'Bon de réduction LocaHome', v_code);
  return query select (v_balance-p_points), (p_points::numeric / 1000 * 50), v_code;
end;
$$;
revoke all on function public.redeem_loyalty_points(integer) from public, anon;
grant execute on function public.redeem_loyalty_points(integer) to authenticated;
