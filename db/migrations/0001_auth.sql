-- Phase 1: users, sessions and application settings.

create table if not exists users (
  id            integer generated always as identity primary key,
  name          text        not null,
  email         text        not null unique,
  password_hash text        not null,
  role          text        not null default 'member'
                            check (role in ('admin', 'member')),
  active        boolean     not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists users_email_lower_idx on users (lower(email));

create table if not exists sessions (
  id         integer     generated always as identity primary key,
  user_id    integer     not null references users (id) on delete cascade,
  token_hash text        not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_id_idx on sessions (user_id);
create index if not exists sessions_expires_at_idx on sessions (expires_at);

create table if not exists settings (
  key        text primary key,
  value      text        not null,
  updated_at timestamptz not null default now()
);

insert into settings (key, value)
values
  ('company_name', 'JB Inventory'),
  ('currency', 'INR'),
  ('default_wastage_pct', '3')
on conflict (key) do nothing;
