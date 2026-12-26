-- Booking cancellation, post-stay reviews and in-app notifications
begin;
create policy "guests cancel their own bookings"
on public.bookings for update to authenticated
using (guest_id = (select auth.uid()) and status in ('pending'::public.booking_status,'accepted'::public.booking_status))
with check (guest_id = (select auth.uid()) and status = 'cancelled'::public.booking_status);

drop policy if exists "guests review completed stays" on public.reviews;
create policy "guests review completed stays"
on public.reviews for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.bookings b
    where b.id = reviews.booking_id
      and b.guest_id = (select auth.uid())
      and b.listing_id = reviews.listing_id
      and (
        b.status = 'completed'::public.booking_status
        or (b.status = 'accepted'::public.booking_status and b.check_out < current_date)
      )
  )
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "users read their own notifications" on public.notifications;
create policy "users read their own notifications" on public.notifications
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "users mark their own notifications read" on public.notifications;
create policy "users mark their own notifications read" on public.notifications
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
revoke all on public.notifications from anon;
revoke insert, delete, truncate, update on public.notifications from authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;

create or replace function public.notify_booking_activity()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications(user_id,type,title,body,link,metadata)
    values(new.host_id,'booking_request','Nouvelle demande de réservation','Vous avez reçu une nouvelle demande pour votre logement.','/reservations',jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    return new;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'accepted' then
      insert into public.notifications(user_id,type,title,body,link,metadata)
      values(new.guest_id,'booking_accepted','Réservation acceptée','Votre réservation a été acceptée par l’hôte.','/reservations',jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    elsif new.status = 'rejected' then
      insert into public.notifications(user_id,type,title,body,link,metadata)
      values(new.guest_id,'booking_rejected','Réservation refusée','Votre demande de réservation a été refusée.','/reservations',jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    elsif new.status = 'cancelled' then
      if auth.uid() = new.guest_id then
        insert into public.notifications(user_id,type,title,body,link,metadata)
        values(new.host_id,'booking_cancelled','Réservation annulée','Un voyageur a annulé sa réservation.','/reservations',jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
      else
        insert into public.notifications(user_id,type,title,body,link,metadata)
        values(new.guest_id,'booking_cancelled','Réservation annulée','Votre réservation a été annulée.','/reservations',jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_notify_booking_activity on public.bookings;
create trigger trg_notify_booking_activity after insert or update of status on public.bookings
for each row execute function public.notify_booking_activity();

create or replace function public.notify_new_message()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare recipient uuid;
begin
  select case when c.guest_id = new.sender_id then c.host_id else c.guest_id end
  into recipient from public.conversations c where c.id = new.conversation_id;
  if recipient is not null and recipient <> new.sender_id then
    insert into public.notifications(user_id,type,title,body,link,metadata)
    values(recipient,'new_message','Nouveau message','Vous avez reçu un nouveau message.','/messages',jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_notify_new_message on public.messages;
create trigger trg_notify_new_message after insert on public.messages
for each row execute function public.notify_new_message();
commit;
