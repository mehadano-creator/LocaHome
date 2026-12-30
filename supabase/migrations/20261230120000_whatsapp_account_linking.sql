-- Secure WhatsApp account linking. OTP codes are only accessible to service_role.
create table if not exists public.whatsapp_account_link_codes (
  code_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 5),
  consumed_at timestamptz
);
create index if not exists whatsapp_account_link_codes_user_created_idx
  on public.whatsapp_account_link_codes (user_id, created_at desc);

create table if not exists public.whatsapp_account_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wa_id text not null unique,
  verified_at timestamptz not null default now()
);
create table if not exists public.whatsapp_link_attempts (
  wa_id text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);

alter table public.whatsapp_account_link_codes enable row level security;
alter table public.whatsapp_account_links enable row level security;
alter table public.whatsapp_link_attempts enable row level security;
revoke all on public.whatsapp_account_link_codes from anon, authenticated, public;
revoke all on public.whatsapp_account_links from anon, authenticated, public;
revoke all on public.whatsapp_link_attempts from anon, authenticated, public;
grant all on public.whatsapp_account_link_codes to service_role;
grant all on public.whatsapp_account_links to service_role;
grant all on public.whatsapp_link_attempts to service_role;

create or replace function public.consume_whatsapp_link_code(p_code_hash text, p_wa_id text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code public.whatsapp_account_link_codes%rowtype; v_existing text; v_rows integer;
begin
  select * into v_code from public.whatsapp_account_link_codes
  where code_hash = p_code_hash and consumed_at is null and expires_at > now() and attempts < 5
  for update;
  if not found then return 'invalid'; end if;
  select wa_id into v_existing from public.whatsapp_account_links where user_id = v_code.user_id;
  if v_existing is not null and v_existing <> p_wa_id then return 'already_linked'; end if;
  insert into public.whatsapp_account_links(user_id, wa_id, verified_at)
  values (v_code.user_id, p_wa_id, now()) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    select wa_id into v_existing from public.whatsapp_account_links where user_id = v_code.user_id;
    if v_existing is distinct from p_wa_id then return 'already_linked'; end if;
    update public.whatsapp_account_links set verified_at = now() where user_id = v_code.user_id;
  end if;
  update public.whatsapp_account_link_codes set consumed_at = now() where code_hash = p_code_hash;
  return 'linked';
end; $$;
revoke all on function public.consume_whatsapp_link_code(text, text) from public, anon, authenticated;
grant execute on function public.consume_whatsapp_link_code(text, text) to service_role;

create or replace function public.allow_whatsapp_link_attempt(p_wa_id text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_attempts integer;
begin
  insert into public.whatsapp_link_attempts(wa_id, window_started_at, attempts)
  values (p_wa_id, now(), 1)
  on conflict (wa_id) do update set
    window_started_at = case when public.whatsapp_link_attempts.window_started_at < now() - interval '15 minutes' then now() else public.whatsapp_link_attempts.window_started_at end,
    attempts = case when public.whatsapp_link_attempts.window_started_at < now() - interval '15 minutes' then 1 else public.whatsapp_link_attempts.attempts + 1 end
  returning attempts into v_attempts;
  return v_attempts <= 10;
end; $$;
revoke all on function public.allow_whatsapp_link_attempt(text) from public, anon, authenticated;
grant execute on function public.allow_whatsapp_link_attempt(text) to service_role;
