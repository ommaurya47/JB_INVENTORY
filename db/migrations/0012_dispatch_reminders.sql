-- Payment reminders on dispatches: money still to receive from customers.
--
-- Mirrors the material receipt reminder schedule: the first reminder is a
-- number of days after the dispatch date, then it repeats every N days until
-- the dispatch is fully received.

alter table dispatches
  add column if not exists reminder_start_days integer not null default 7
    check (reminder_start_days >= 0 and reminder_start_days <= 365),
  add column if not exists reminder_interval_days integer not null default 7
    check (reminder_interval_days >= 1 and reminder_interval_days <= 365),
  add column if not exists last_reminded_on date;

create index if not exists dispatches_reminder_idx
  on dispatches (reminder_start_days, reminder_interval_days)
  where last_reminded_on is null;
