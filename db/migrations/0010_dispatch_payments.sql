-- Dispatch GST, due dates and payment tracking.
--
-- Dispatch `amount` stays the payable total (including GST). `base_amount` is
-- the pre-GST value so the GST split can be shown without changing old bills.

alter table dispatches
  add column if not exists base_amount numeric(14, 2),
  add column if not exists gst_pct numeric(5, 2) not null default 0
    check (gst_pct >= 0 and gst_pct <= 100),
  add column if not exists gst_amount numeric(14, 2) not null default 0
    check (gst_amount >= 0),
  add column if not exists due_date date;

-- Existing dispatches were entered without GST: keep their payable total and
-- treat it as the pre-GST base so no historic bill changes.
update dispatches
   set base_amount = amount
 where base_amount is null
   and amount is not null;

update dispatches
   set due_date = dispatch_date + 45
 where due_date is null;

create table if not exists dispatch_payments (
  id           integer        generated always as identity primary key,
  dispatch_id  integer        not null references dispatches (id) on delete cascade,
  payment_date date           not null default current_date,
  amount       numeric(14, 2) not null check (amount > 0),
  method       text           not null check (method in ('cash', 'upi', 'neft', 'rtgs', 'cheque')),
  reference    text,
  notes        text,
  created_by   integer        references users (id) on delete set null,
  created_at   timestamptz    not null default now()
);

create index if not exists dispatch_payments_dispatch_idx
  on dispatch_payments (dispatch_id, payment_date desc, id desc);

create index if not exists dispatches_due_idx
  on dispatches (due_date)
  where due_date is not null;
