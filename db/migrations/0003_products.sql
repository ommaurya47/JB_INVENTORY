-- Phase 3: custom products and their per-micron piece weights.

create table if not exists products (
  id            integer     generated always as identity primary key,
  name          text        not null,
  sku           text,
  category      text,
  notes         text,
  low_stock_pcs integer     not null default 0 check (low_stock_pcs >= 0),
  active        boolean     not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists products_sku_lower_idx
  on products (lower(sku))
  where sku is not null and sku <> '';

create index if not exists products_category_idx on products (lower(category));

create table if not exists product_microns (
  id              integer        generated always as identity primary key,
  product_id      integer        not null references products (id) on delete cascade,
  micron          integer        not null check (micron > 0 and micron <= 10000),
  weight_g        numeric(10, 3) not null check (weight_g > 0),
  sale_price      numeric(12, 2),
  wholesale_price numeric(12, 2),
  created_at      timestamptz    not null default now(),
  unique (product_id, micron)
);

create index if not exists product_microns_product_idx
  on product_microns (product_id, micron);
