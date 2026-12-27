create table if not exists public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  points_delta integer not null check (points_delta <> 0),
  transaction_type text not null check (transaction_type in ('earn','redeem','adjustment')),
  booking_id uuid references public.bookings(id) on delete set null,
  description text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists loyalty_one_earning_per_booking
  on public.loyalty_transactions(booking_id)
  where transaction_type='earn' and booking_id is not null;
create index if not exists loyalty_transactions_user_created
  on public.loyalty_transactions(user_id, created_at desc);
alter table public.loyalty_transactions enable row level security;
revoke all on public.loyalty_transactions from anon, authenticated;
grant select on public.loyalty_transactions to authenticated;
create policy "Users read own loyalty transactions"
  on public.loyalty_transactions for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.award_loyalty_points_for_completed_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status::text = 'completed'
     and (tg_op = 'INSERT' or old.status::text is distinct from 'completed') then
    insert into public.loyalty_transactions(user_id, points_delta, transaction_type, booking_id, description)
    values (new.guest_id, 50, 'earn', new.id, 'Récompense pour un séjour terminé')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.award_loyalty_points_for_completed_booking() from public, anon, authenticated;
drop trigger if exists award_loyalty_points_after_booking_completion on public.bookings;
create trigger award_loyalty_points_after_booking_completion
after insert or update of status on public.bookings
for each row execute function public.award_loyalty_points_for_completed_booking();

create or replace function public.redeem_loyalty_points(p_points integer)
returns table(points_remaining integer, voucher_amount_mad numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_balance integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_points is null or p_points < 1000 or p_points > 100000 or p_points % 1000 <> 0 then
    raise exception 'Redemption must be in 1000-point increments';
  end if;
  perform pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select coalesce(sum(points_delta),0)::integer into v_balance
    from public.loyalty_transactions where user_id=v_user;
  if v_balance < p_points then raise exception 'Insufficient loyalty points'; end if;
  insert into public.loyalty_transactions(user_id,points_delta,transaction_type,description)
    values(v_user, -p_points, 'redeem', 'Bon de réduction LocaHome');
  return query select (v_balance-p_points), (p_points::numeric / 1000 * 50);
end;
$$;
revoke all on function public.redeem_loyalty_points(integer) from public, anon;
grant execute on function public.redeem_loyalty_points(integer) to authenticated;
