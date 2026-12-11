-- Shared saved report presets and optional report branding.

create table if not exists report_presets (
  id           integer     generated always as identity primary key,
  name         text        not null,
  from_date    date        not null,
  to_date      date        not null,
  filter_query text        not null default '',
  created_by   integer     references users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Presets are shared by everyone signed in, so names are unique case-insensitively.
create unique index if not exists report_presets_name_lower_idx
  on report_presets (lower(name));

insert into settings (key, value)
values
  ('company_address', ''),
  ('company_logo_url', '')
on conflict (key) do nothing;
