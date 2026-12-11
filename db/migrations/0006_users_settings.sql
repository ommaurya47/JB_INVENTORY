-- Phase 7: durable login rate limiting and account metadata for user management.

-- Failed sign-in attempts are tracked in the database so the limit survives a
-- restart and applies across serverless instances. Rows expire automatically
-- after the window (they are pruned opportunistically).
create table if not exists login_attempts (
  email      text        primary key,
  count      integer     not null default 0 check (count >= 0),
  reset_at   timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists login_attempts_reset_at_idx on login_attempts (reset_at);

-- Shown in Users so the admin can see who has signed in recently.
alter table users add column if not exists last_login_at timestamptz;
