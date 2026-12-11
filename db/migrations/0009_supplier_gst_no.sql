-- GST number on suppliers.

alter table suppliers
  add column if not exists gst_no text;
