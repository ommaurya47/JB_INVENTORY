-- Recipient GST number, delivery address and box count on dispatches.

alter table dispatches
  add column if not exists recipient_gst_no text,
  add column if not exists recipient_address text,
  add column if not exists box_count integer
    check (box_count is null or (box_count > 0 and box_count <= 1_000_000));
