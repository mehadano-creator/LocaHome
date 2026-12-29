begin;

create table if not exists public.booking_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  event_type text not null check (event_type in ('requested','accepted','rejected','cancelled')),
  recipient_email text not null,
  delivery_status text not null default 'pending' check (delivery_status in ('pending','processing','sent','failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (booking_id, event_type)
);

alter table public.booking_email_deliveries enable row level security;
revoke all on public.booking_email_deliveries from public, anon, authenticated;
grant all on public.booking_email_deliveries to service_role;

commit;
