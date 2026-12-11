-- Phase 8: GST, payment tracking and payment reminders on material receipts.

alter table material_receipts
  add column if not exists base_amount numeric(14, 2),
  add column if not exists gst_pct numeric(5, 2) not null default 0
    check (gst_pct >= 0 and gst_pct <= 100),
  add column if not exists gst_amount numeric(14, 2) not null default 0
    check (gst_amount >= 0),
  add column if not exists due_date date,
  add column if not exists reminder_start_days integer not null default 7
    check (reminder_start_days >= 0 and reminder_start_days <= 365),
  add column if not exists reminder_interval_days integer not null default 7
    check (reminder_interval_days >= 1 and reminder_interval_days <= 365),
  add column if not exists last_reminded_on date;

-- Existing receipts were entered without GST: keep their payable total and
-- treat it as the pre-GST base so no historic bill changes.
update material_receipts
   set base_amount = total_amount
 where base_amount is null
   and total_amount is not null;

update material_receipts
   set due_date = receipt_date + 45
 where due_date is null;

create table if not exists receipt_payments (
  id           integer        generated always as identity primary key,
  receipt_id   integer        not null references material_receipts (id) on delete cascade,
  payment_date date           not null default current_date,
  amount       numeric(14, 2) not null check (amount > 0),
  method       text           not null check (method in ('cash', 'upi', 'neft', 'rtgs', 'cheque')),
  reference    text,
  notes        text,
  created_by   integer        references users (id) on delete set null,
  created_at   timestamptz    not null default now()
);

create index if not exists receipt_payments_receipt_idx
  on receipt_payments (receipt_id, payment_date desc, id desc);

create index if not exists material_receipts_due_idx
  on material_receipts (due_date)
  where due_date is not null;
