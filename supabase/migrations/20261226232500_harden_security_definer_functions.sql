begin;

-- Trigger-only SECURITY DEFINER functions must not be callable as RPCs.
-- Triggers keep working without granting EXECUTE to API roles.
alter function public.enforce_profile_birth_date_age()
  set search_path = '';

create or replace function public.notify_booking_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications(user_id,type,title,body,link,metadata)
    values(new.host_id,'booking_request','Nouvelle demande de réservation',
      'Vous avez reçu une nouvelle demande pour votre logement.','/reservations',
      pg_catalog.jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'accepted' then
      insert into public.notifications(user_id,type,title,body,link,metadata)
      values(new.guest_id,'booking_accepted','Réservation acceptée',
        'Votre réservation a été acceptée par l’hôte.','/reservations',
        pg_catalog.jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    elsif new.status = 'rejected' then
      insert into public.notifications(user_id,type,title,body,link,metadata)
      values(new.guest_id,'booking_rejected','Réservation refusée',
        'Votre demande de réservation a été refusée.','/reservations',
        pg_catalog.jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
    elsif new.status = 'cancelled' then
      if auth.uid() = new.guest_id then
        insert into public.notifications(user_id,type,title,body,link,metadata)
        values(new.host_id,'booking_cancelled','Réservation annulée',
          'Un voyageur a annulé sa réservation.','/reservations',
          pg_catalog.jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
      else
        insert into public.notifications(user_id,type,title,body,link,metadata)
        values(new.guest_id,'booking_cancelled','Réservation annulée',
          'Votre réservation a été annulée.','/reservations',
          pg_catalog.jsonb_build_object('booking_id',new.id,'listing_id',new.listing_id));
      end if;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.notify_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  recipient uuid;
begin
  select case when c.guest_id = new.sender_id then c.host_id else c.guest_id end
    into recipient
    from public.conversations c
   where c.id = new.conversation_id;

  if recipient is not null and recipient <> new.sender_id then
    insert into public.notifications(user_id,type,title,body,link,metadata)
    values(recipient,'new_message','Nouveau message',
      'Vous avez reçu un nouveau message.','/messages',
      pg_catalog.jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id));
  end if;
  return new;
end;
$function$;

revoke all on function public.notify_booking_activity() from public, anon, authenticated;
revoke all on function public.notify_new_message() from public, anon, authenticated;

-- accept_my_cohost_invites intentionally remains executable by authenticated
-- users only; it checks auth.uid() and the signed-in account email internally.

commit;
