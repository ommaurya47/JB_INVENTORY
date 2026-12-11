-- Roll count on material receipts.
-- Optional: older receipts keep null, meaning the roll count was not recorded.

alter table material_receipts
  add column if not exists roll_count integer
    check (roll_count is null or (roll_count >= 1 and roll_count <= 1000000));
