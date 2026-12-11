-- Phase 4: production runs. Each run consumes a specific material type + micron
-- and produces pieces of one product micron. Product details are snapshotted so
-- later product edits never change historic runs.

create table if not exists production_runs (
  id                 integer        generated always as identity primary key,
  production_date    date           not null default current_date,
  product_id         integer        not null references products (id) on delete restrict,
  -- Snapshot of the product at production time.
  product_name       text           not null,
  micron             integer        not null check (micron > 0 and micron <= 10000),
  piece_weight_g     numeric(10, 3) not null check (piece_weight_g > 0),
  material_type_id   integer        not null references material_types (id),
  material_micron    integer        not null check (material_micron > 0 and material_micron <= 10000),
  -- Canonical weight consumed, always in kilograms.
  material_weight_kg numeric(14, 3) not null check (material_weight_kg > 0),
  -- What the user typed, kept for display and auditing.
  entered_unit       text           not null check (entered_unit in ('kg', 'ton')),
  entered_weight     numeric(14, 3) not null check (entered_weight > 0),
  wastage_pct        numeric(5, 2)  not null default 3 check (wastage_pct >= 0 and wastage_pct < 100),
  -- Result of the central production formula, and the user's corrected count.
  calculated_pieces  integer        not null check (calculated_pieces >= 0),
  actual_pieces      integer        not null check (actual_pieces >= 0),
  notes              text,
  created_by         integer        references users (id) on delete set null,
  created_at         timestamptz    not null default now(),
  updated_at         timestamptz    not null default now()
);

create index if not exists production_runs_date_idx
  on production_runs (production_date desc, id desc);

create index if not exists production_runs_product_micron_idx
  on production_runs (product_id, micron);

create index if not exists production_runs_material_idx
  on production_runs (material_type_id, material_micron);

-- Make sure the default exists even on databases seeded earlier.
insert into settings (key, value)
values ('default_wastage_pct', '3')
on conflict (key) do nothing;
