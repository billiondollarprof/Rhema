-- =============================================================================
-- Undo for 20261208012408_offline_saved_at.sql
--
-- Removes the two functions and the column. On live this loses the
-- "saved on the device at" times already kept (never the lines themselves),
-- so it needs Anthony's yes in writing first.
-- =============================================================================

drop function if exists public.mark_offline_save(text, text, timestamptz);
drop function if exists private.mark_offline_save(text, text, timestamptz);
alter table public.activity_log drop column if exists saved_on_device_at;
