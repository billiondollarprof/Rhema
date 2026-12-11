-- =============================================================================
-- Undo for 20261211124945_shifts.sql
--
-- Removes the shift functions, the shifts and patterns tables, and the
-- "stopped at the end of a shift" mark on staff. Anybody stopped by a shift
-- is put back to active first, so nobody stays locked out by a feature that
-- no longer exists. On live this loses every shift record and approved
-- pattern: it needs Anthony's explicit yes in writing.
-- =============================================================================

drop function if exists public.my_shift();
drop function if exists public.start_my_shift(timestamptz);
drop function if exists public.extend_my_shift(timestamptz, text);
drop function if exists public.end_my_shift(text, timestamptz);
drop function if exists public.decide_shift(bigint, text, text);
drop function if exists public.restart_after_shift(uuid, text);
drop function if exists public.shift_suggestions();
drop function if exists public.approve_shift_pattern(uuid, numeric, numeric);

drop function if exists private.my_shift();
drop function if exists private.start_my_shift(timestamptz);
drop function if exists private.extend_my_shift(timestamptz, text);
drop function if exists private.end_my_shift(text, timestamptz);
drop function if exists private.decide_shift(bigint, text, text);
drop function if exists private.restart_after_shift(uuid, text);
drop function if exists private.shift_suggestions();
drop function if exists private.approve_shift_pattern(uuid, numeric, numeric);
drop function if exists private.close_stale_shift(uuid);
drop function if exists private.rest_hours(uuid);
drop function if exists private.learned_pattern(uuid);

drop table if exists public.shift_patterns;
drop table if exists public.staff_shifts;

drop function if exists private.works_shifts(uuid);
drop function if exists private.is_shift_supervisor();

update public.staff set is_active = true
where shift_stopped_at is not null and revoked_at is null;
alter table public.staff drop column if exists shift_stopped_at;
