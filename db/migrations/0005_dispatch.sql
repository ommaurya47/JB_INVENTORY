-- Phase 5: dispatches of finished goods by sale or wholesale. Product details are
-- snapshotted so later product edits never rewrite dispatch history.

create table if not exists dispatches (
  id                 integer        generated always as identity primary key,
  dispatch_date      date           not null default current_date,
  recipient          text           not null,
  product_id         integer        not null references products (id) on delete restrict,
  -- Snapshot of the product at dispatch time.
  product_name       text           not null,
  micron             integer        not null check (micron > 0 and micron <= 10000),
  piece_weight_g     numeric(10, 3) not null check (piece_weight_g > 0),
  quantity           integer        not null check (quantity > 0),
  channel            text           not null check (channel in ('sale', 'wholesale')),
  -- Optional money fields. Rate is per piece; amount is the total bill.
  rate_per_piece     numeric(12, 2) check (rate_per_piece is null or rate_per_piece >= 0),
  amount             numeric(14, 2) check (amount is null or amount >= 0),
  notes              text,
  created_by         integer        references users (id) on delete set null,
  created_at         timestamptz    not null default now(),
  updated_at         timestamptz    not null default now()
);

create index if not exists dispatches_date_idx
  on dispatches (dispatch_date desc, id desc);

create index if not exists dispatches_product_micron_idx
  on dispatches (product_id, micron);

create index if not exists dispatches_channel_idx
  on dispatches (channel);

create index if not exists dispatches_recipient_lower_idx
  on dispatches (lower(recipient));
