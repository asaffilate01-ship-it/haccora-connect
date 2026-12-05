-- Training attachments are separate from production evidence and private to a sandbox session.
create table if not exists public.training_sandbox_media (
  session_digest text not null references public.training_sandbox_sessions(token_digest) on delete cascade,
  id uuid not null,
  slot smallint not null check (slot between 1 and 4),
  mime text not null check (mime in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
  payload text not null check (octet_length(payload) <= 4194304),
  byte_count integer not null check (byte_count between 12 and 3145728),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  primary key (session_digest, id),
  unique (session_digest, slot),
  check (mime not like 'image/%' or byte_count <= 1048576)
);
alter table public.training_sandbox_media enable row level security;
revoke all on public.training_sandbox_media from public, anon, authenticated, service_role;
grant select, insert, delete on public.training_sandbox_media to service_role;
-- No public access policies. Session logout and expired-session cleanup cascade to attachments.
