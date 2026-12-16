-- =============================================================================
-- 091_birth_time_midnight.sql: tests for the birth time check at midnight.
--
-- What this is: proves the "later than now" check looks at the day and the
-- time together, with fixed clocks either side of midnight, and that Baby
-- born uses it.
--
-- Runs inside one transaction that is rolled back. Made up times only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== 1. Just before midnight: earlier today is fine =====
do $$
begin
  -- 23:58: a birth at 23:00 the same day happened already.
  if private.birth_is_later_than_now('2026-12-15', '23:00', '2026-12-15 23:58') then
    raise exception 'FAIL 1: at 23:58 a birth at 23:00 that day was called later than now';
  end if;
  -- 23:58: a birth at 06:00 the same day happened already.
  if private.birth_is_later_than_now('2026-12-15', '06:00', '2026-12-15 23:58') then
    raise exception 'FAIL 1: at 23:58 a birth at 06:00 that day was called later than now';
  end if;
  -- 23:58: 23:59 is within the 5 minutes allowed for a slow clock.
  if private.birth_is_later_than_now('2026-12-15', '23:59', '2026-12-15 23:58') then
    raise exception 'FAIL 1: a birth one minute ahead was refused';
  end if;
end $$;
\echo 'PASS 1: just before midnight, earlier that day is fine'

-- ===== 2. A time truly later than now is still refused =====
do $$
begin
  -- 10:00: a birth at 11:00 the same day has not happened yet.
  if not private.birth_is_later_than_now('2026-12-15', '11:00', '2026-12-15 10:00') then
    raise exception 'FAIL 2: a birth an hour from now was accepted';
  end if;
  -- 00:02: a birth at 00:30 the same day has not happened yet.
  if not private.birth_is_later_than_now('2026-12-16', '00:30', '2026-12-16 00:02') then
    raise exception 'FAIL 2: just after midnight, a birth later that night was accepted';
  end if;
  -- 00:02: a birth at 23:50 the day before happened already.
  if private.birth_is_later_than_now('2026-12-15', '23:50', '2026-12-16 00:02') then
    raise exception 'FAIL 2: just after midnight, a birth before midnight was refused';
  end if;
  -- No time given: nothing to check.
  if private.birth_is_later_than_now('2026-12-15', null, '2026-12-15 10:00') then
    raise exception 'FAIL 2: a birth with no time was refused';
  end if;
end $$;
\echo 'PASS 2: a time later than now is refused, on either side of midnight'

-- ===== 3. Baby born asks this check, and nobody else can call it =====
do $$
begin
  if position('birth_is_later_than_now' in pg_get_functiondef('private.record_birth(bigint, date, time, jsonb)'::regprocedure)) = 0 then
    raise exception 'FAIL 3: Baby born does not use the day and time check';
  end if;
  if has_function_privilege('authenticated', 'private.birth_is_later_than_now(date, time, timestamp)', 'EXECUTE')
     or has_function_privilege('anon', 'private.birth_is_later_than_now(date, time, timestamp)', 'EXECUTE') then
    raise exception 'FAIL 3: the check can be called from outside';
  end if;
end $$;
\echo 'PASS 3: Baby born uses the check, and only the database calls it'

rollback;
