create table if not exists public.admin_push_tokens (
  token text primary key,
  admin_email text not null,
  platform text not null default 'android' check (platform = 'android'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.admin_push_tokens enable row level security;
revoke all on table public.admin_push_tokens from anon, authenticated;
grant all on table public.admin_push_tokens to service_role;
