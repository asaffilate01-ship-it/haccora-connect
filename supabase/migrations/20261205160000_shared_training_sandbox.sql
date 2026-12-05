-- Separate, service-only fictional training state. No production tenant or auth rows.
create table if not exists public.training_sandbox_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  code_digest text not null check (code_digest ~ '^[a-f0-9]{64}$'),
  generation uuid not null default gen_random_uuid()
);

create table if not exists public.training_sandbox_sessions (
  token_digest text primary key check (token_digest ~ '^[a-f0-9]{64}$'),
  generation uuid not null,
  expires_at timestamptz not null,
  revision integer not null default 0 check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 65536)
);

create index if not exists training_sandbox_expiry_idx
  on public.training_sandbox_sessions (expires_at);

alter table public.training_sandbox_settings enable row level security;
alter table public.training_sandbox_sessions enable row level security;
revoke all on public.training_sandbox_settings, public.training_sandbox_sessions
  from public, anon, authenticated, service_role;
grant select on public.training_sandbox_settings to service_role;
grant select, insert, update, delete on public.training_sandbox_sessions to service_role;

-- The operator sets a digest of a randomly generated private code out of band.
-- No default code, public access policy, production user or platform membership.
