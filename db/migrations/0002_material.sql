-- Phase 2: raw material types, suppliers and material receipts.

create table if not exists material_types (
  id         integer     generated always as identity primary key,
  name       text        not null,
  active     boolean     not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists material_types_name_lower_idx
  on material_types (lower(name));

insert into material_types (name)
values ('RPET'), ('MPET'), ('APET')
on conflict do nothing;

create table if not exists suppliers (
  id         integer     generated always as identity primary key,
  name       text        not null,
  phone      text,
  email      text,
  address    text,
  notes      text,
  active     boolean     not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists suppliers_name_lower_idx on suppliers (lower(name));

create table if not exists material_receipts (
  id               integer        generated always as identity primary key,
  receipt_date     date           not null default current_date,
  bill_no          text           not null,
  supplier_id      integer        references suppliers (id) on delete set null,
  material_type_id integer        not null references material_types (id),
  micron           integer        not null check (micron > 0 and micron <= 10000),
  -- Canonical weight in kilograms. One ton is stored as 1000 kg.
  weight_kg        numeric(14, 3) not null check (weight_kg > 0),
  -- What the user typed, kept for display and auditing.
  entered_unit     text           not null check (entered_unit in ('kg', 'ton')),
  entered_weight   numeric(14, 3) not null check (entered_weight > 0),
  rate_per_kg      numeric(12, 2),
  total_amount     numeric(14, 2),
  notes            text,
  created_by       integer        references users (id) on delete set null,
  created_at       timestamptz    not null default now(),
  updated_at       timestamptz    not null default now()
);

create index if not exists material_receipts_date_idx
  on material_receipts (receipt_date desc, id desc);

create index if not exists material_receipts_type_micron_idx
  on material_receipts (material_type_id, micron);

create index if not exists material_receipts_supplier_idx
  on material_receipts (supplier_id);

-- Make sure the new default settings exist even on databases seeded earlier.
insert into settings (key, value)
values ('default_wastage_pct', '3')
on conflict (key) do nothing;
