-- Shot-based production planning.
--
-- A production run can now be recorded the same way as the Material plan
-- calculator: from the sheet/shot weight and its cavities. Whole shots are
-- counted, so runner scrap and leftover material are exact.
--
-- Both columns stay null on runs recorded before this migration, and those runs
-- keep using the original material ÷ piece-weight formula.

alter table production_runs
  add column if not exists shot_weight_g numeric(10, 3),
  add column if not exists cavities integer,
  add column if not exists calculated_wastage_kg numeric(14, 3) not null default 0,
  add column if not exists leftover_material_kg numeric(14, 3) not null default 0;

-- Legacy runs: express the entered wastage as kilograms so every report can
-- use one wastage total. Fresh shot-mode runs write their own figure.
update production_runs
   set calculated_wastage_kg = round(material_weight_kg * wastage_pct / 100.0, 3)
 where shot_weight_g is null;
