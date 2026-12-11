-- =============================================================================
-- 084_shifts.sql: tests for shifts (request 311, 2026-12-11).
--
-- What this proves:
--   1. Nobody can write a shift or a pattern directly.
--   2. An admin does not work shifts.
--   3. A nurse starts a shift; the end must be sensible; one open at a time;
--      another nurse cannot see it; the matron can.
--   4. Extend needs the nurse's own PIN, and a double tap is refused.
--   5. End shift must say the next start (until learned); Sign out need not.
--   6. Only an admin, with the admin's own PIN, can Allow or End an extended
--      shift. End stops the person; only Restart, with the admin PIN, brings
--      them back.
--   7. A shift left open over 1 hour past its end closes itself.
--   8. After 3 like shifts the system knows the pattern: it stops asking,
--      coming back early counts as extended, and the matron sees the
--      suggestion and approves it. A nurse cannot.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff, each with a PIN =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000841', 't084-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000842', 't084-nurse-a@test.rhema'),
  ('00000000-0000-0000-0000-000000000843', 't084-nurse-b@test.rhema'),
  ('00000000-0000-0000-0000-000000000844', 't084-matron@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000841', 'T84 Admin',   't084-admin@test.rhema',   'admin'),
  ('00000000-0000-0000-0000-000000000842', 'T84 Nurse A', 't084-nurse-a@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000843', 'T84 Nurse B', 't084-nurse-b@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000844', 'T84 Matron',  't084-matron@test.rhema',  'matron');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000841"}', true);
select public.set_my_pin('1111');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
select public.set_my_pin('2222');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
select public.set_my_pin('3333');
reset role;


-- ===== 1. Nobody can write a shift or a pattern directly =====
do $$
begin
  if has_table_privilege('anon', 'public.staff_shifts', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('anon', 'public.shift_patterns', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: the public has rights on shifts';
  end if;
  if has_table_privilege('authenticated', 'public.staff_shifts', 'INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('authenticated', 'public.shift_patterns', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: signed in users can write shifts directly';
  end if;
  if has_function_privilege('anon', 'public.start_my_shift(timestamptz)', 'EXECUTE')
     or has_function_privilege('anon', 'public.decide_shift(bigint, text, text)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can call the shift doors';
  end if;
end $$;
\echo 'PASS 1: nobody can write a shift or a pattern directly'


-- ===== 2. An admin does not work shifts =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000841"}', true);
do $$
begin
  if (public.my_shift() ->> 'needs_shift')::boolean then
    raise exception 'FAIL 2: an admin is asked for a shift';
  end if;
  if public.start_my_shift(now() + interval '12 hours') <> 'not_needed' then
    raise exception 'FAIL 2: an admin started a shift';
  end if;
end $$;
reset role;
\echo 'PASS 2: an admin does not work shifts'


-- ===== 3. A nurse starts a shift =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
declare answer jsonb;
begin
  if public.start_my_shift(now() + interval '5 minutes') <> 'bad_time' then
    raise exception 'FAIL 3: a shift ending in 5 minutes was taken';
  end if;
  if public.start_my_shift(now() + interval '100 hours') <> 'bad_time' then
    raise exception 'FAIL 3: a 100 hour shift was taken';
  end if;
  if public.start_my_shift(now() + interval '12 hours') <> 'started' then
    raise exception 'FAIL 3: the shift did not start';
  end if;
  if public.start_my_shift(now() + interval '12 hours') <> 'already' then
    raise exception 'FAIL 3: a second open shift started';
  end if;
  answer := public.my_shift();
  if answer -> 'open' is null or answer -> 'open' = 'null'::jsonb
     or (answer -> 'open' ->> 'extended')::boolean then
    raise exception 'FAIL 3: my_shift does not show a plain open shift: %', answer;
  end if;
  if not (answer ->> 'ask_next')::boolean then
    raise exception 'FAIL 3: a new nurse is not asked for the next shift';
  end if;
  begin
    insert into public.staff_shifts (staff_id, ends_at)
    values ('00000000-0000-0000-0000-000000000842', now() + interval '1 hour');
    raise exception 'FAIL 3: a nurse wrote a shift directly';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
do $$
begin
  if exists (select 1 from public.staff_shifts where staff_id = '00000000-0000-0000-0000-000000000842') then
    raise exception 'FAIL 3: another nurse can see this shift';
  end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000844"}', true);
do $$
begin
  if not exists (select 1 from public.staff_shifts where staff_id = '00000000-0000-0000-0000-000000000842') then
    raise exception 'FAIL 3: the matron cannot see the shift';
  end if;
end $$;
reset role;
\echo 'PASS 3: a nurse starts one shift; only she and the matron see it'


-- ===== 4. Extend needs her own PIN; a double tap is refused =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  if public.extend_my_shift(now() + interval '16 hours', '9999') <> 'wrong_pin' then
    raise exception 'FAIL 4: extended with a wrong PIN';
  end if;
  if public.extend_my_shift(now() + interval '16 hours', '3333') <> 'wrong_pin' then
    raise exception 'FAIL 4: extended with another nurse''s PIN';
  end if;
  if public.extend_my_shift(now() + interval '10 hours', '2222') <> 'bad_time' then
    raise exception 'FAIL 4: "extended" to an earlier end';
  end if;
  if public.extend_my_shift(now() + interval '16 hours', '2222') <> 'done' then
    raise exception 'FAIL 4: the extend did not go through';
  end if;
  if public.extend_my_shift(now() + interval '18 hours', '2222') <> 'too_soon' then
    raise exception 'FAIL 4: a double tap extended twice';
  end if;
  if not (public.my_shift() -> 'open' ->> 'extended')::boolean then
    raise exception 'FAIL 4: the shift does not show as extended';
  end if;
end $$;
reset role;
\echo 'PASS 4: extend needs her own PIN, and a double tap is refused'


-- ===== 5. End shift must say the next start; Sign out need not =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  if public.end_my_shift('end_shift') <> 'need_next' then
    raise exception 'FAIL 5: End shift went through without the next start';
  end if;
  if public.end_my_shift('sign_out', now() - interval '1 hour') <> 'bad_time' then
    raise exception 'FAIL 5: a next start in the past was taken';
  end if;
  if public.end_my_shift('sign_out') <> 'done' then
    raise exception 'FAIL 5: Sign out did not end the shift';
  end if;
  if public.end_my_shift('sign_out') <> 'no_shift' then
    raise exception 'FAIL 5: a shift ended twice';
  end if;
end $$;
reset role;
\echo 'PASS 5: End shift asks the next start; Sign out may skip it'


-- ===== 6. Only the admin, with the admin PIN, Allows or Ends =====
-- Nurse B starts and extends.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
select public.start_my_shift(now() + interval '12 hours');
select public.extend_my_shift(now() + interval '20 hours', '3333');
reset role;

set local role authenticated;
-- A nurse, the matron, or the admin with a wrong PIN: no.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  perform public.decide_shift((select id from public.staff_shifts where staff_id = '00000000-0000-0000-0000-000000000842' limit 1), 'end', '2222');
  raise exception 'FAIL 6: a nurse decided a shift';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000844"}', true);
do $$
begin
  perform public.decide_shift(1, 'end', '0000');
  raise exception 'FAIL 6: the matron ended a shift';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000841"}', true);
do $$
declare b_shift bigint;
begin
  select id into b_shift from public.staff_shifts
  where staff_id = '00000000-0000-0000-0000-000000000843' and ended_at is null;
  if public.decide_shift(b_shift, 'end', '3333') <> 'wrong_pin' then
    raise exception 'FAIL 6: the admin ended a shift with somebody else''s PIN';
  end if;
  if public.decide_shift(b_shift, 'allow', '1111') <> 'done' then
    raise exception 'FAIL 6: the admin could not allow it';
  end if;
  if public.decide_shift(b_shift, 'allow', '1111') <> 'not_extended' then
    raise exception 'FAIL 6: an allowed shift was decided again';
  end if;
end $$;
reset role;

-- Nurse B extends again later: it goes back to the admin.
update public.staff_shifts set extended_at = now() - interval '1 minute'
where staff_id = '00000000-0000-0000-0000-000000000843' and ended_at is null;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
do $$
begin
  if public.extend_my_shift(now() + interval '24 hours', '3333') <> 'done'
     or not (public.my_shift() -> 'open' ->> 'extended')::boolean then
    raise exception 'FAIL 6: a second extend did not go back to the admin';
  end if;
end $$;

-- The admin ends it: Nurse B is stopped.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000841"}', true);
do $$
begin
  if public.decide_shift((select id from public.staff_shifts
      where staff_id = '00000000-0000-0000-0000-000000000843' and ended_at is null), 'end', '1111') <> 'done' then
    raise exception 'FAIL 6: the admin could not end the shift';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
do $$
begin
  if (select private.is_active_staff()) then
    raise exception 'FAIL 6: a stopped nurse still counts as active';
  end if;
  perform public.my_shift();
  raise exception 'FAIL 6: a stopped nurse can still ask for her shift';
exception when insufficient_privilege then null;
end $$;

-- Restart: a wrong PIN does nothing, the right one brings her back.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000841"}', true);
do $$
begin
  if public.restart_after_shift('00000000-0000-0000-0000-000000000843', '0000') <> 'wrong_pin' then
    raise exception 'FAIL 6: restarted with a wrong PIN';
  end if;
  if public.restart_after_shift('00000000-0000-0000-0000-000000000843', '1111') <> 'done' then
    raise exception 'FAIL 6: the restart did not go through';
  end if;
  if public.restart_after_shift('00000000-0000-0000-0000-000000000842', '1111') <> 'already' then
    raise exception 'FAIL 6: restarted somebody who was never stopped';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000843"}', true);
do $$
begin
  if not (select private.is_active_staff()) then
    raise exception 'FAIL 6: the restarted nurse is still stopped';
  end if;
end $$;
reset role;
\echo 'PASS 6: only the admin, with the admin PIN, allows, ends and restarts'


-- ===== 7. A shift left open closes itself 1 hour past its end =====
insert into public.staff_shifts (staff_id, started_at, ends_at)
values ('00000000-0000-0000-0000-000000000842', now() - interval '20 hours', now() - interval '3 hours');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  if public.my_shift() -> 'open' <> 'null'::jsonb then
    raise exception 'FAIL 7: a shift 3 hours over is still open';
  end if;
  if not exists (select 1 from public.staff_shifts
      where staff_id = '00000000-0000-0000-0000-000000000842' and ended_how = 'time_up'
        and ended_at = ends_at + interval '1 hour') then
    raise exception 'FAIL 7: the stale shift did not close at the end of the grace';
  end if;
end $$;
reset role;
\echo 'PASS 7: a shift left open closes itself 1 hour past its end'


-- ===== 8. Learn and approve =====
-- A clean history: four real 12 hour shifts, 24 hours apart, the last one
-- ended 2 hours ago. That gives 3 shifts with a next one after them.
delete from public.staff_shifts where staff_id = '00000000-0000-0000-0000-000000000842';
insert into public.staff_shifts (staff_id, started_at, ends_at, ended_at, ended_how)
select '00000000-0000-0000-0000-000000000842',
       now() - interval '2 hours' - make_interval(hours => (d - 1) * 36 + 12),
       now() - interval '2 hours' - make_interval(hours => (d - 1) * 36),
       now() - interval '2 hours' - make_interval(hours => (d - 1) * 36),
       'end_shift'
from generate_series(1, 4) d;

-- What the person typed never teaches the system: a wild "next start" on
-- every shift changes nothing.
update public.staff_shifts set next_start_at = now() + interval '9 days'
where staff_id = '00000000-0000-0000-0000-000000000842';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
declare answer jsonb;
begin
  answer := public.my_shift();
  if (answer ->> 'ask_next')::boolean then
    raise exception 'FAIL 8: still asking after 3 like shifts: %', answer;
  end if;
  if (answer ->> 'usual_hours')::numeric <> 12 then
    raise exception 'FAIL 8: the usual length was not learned: %', answer;
  end if;
end $$;

-- A nurse cannot see suggestions or approve.
do $$
begin
  perform public.approve_shift_pattern('00000000-0000-0000-0000-000000000842', 1, 0);
  raise exception 'FAIL 8: a nurse approved a pattern';
exception when insufficient_privilege then null;
end $$;

-- The matron sees it and approves it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000844"}', true);
do $$
begin
  if not exists (select 1 from public.shift_suggestions()
      where staff_id = '00000000-0000-0000-0000-000000000842' and hours_on = 12 and hours_off = 24) then
    raise exception 'FAIL 8: the matron does not see the 12 on, 24 off suggestion';
  end if;
  if public.approve_shift_pattern('00000000-0000-0000-0000-000000000842', 12, 24) <> 'done' then
    raise exception 'FAIL 8: the matron could not approve';
  end if;
  if exists (select 1 from public.shift_suggestions()
      where staff_id = '00000000-0000-0000-0000-000000000842') then
    raise exception 'FAIL 8: an approved pattern is still suggested';
  end if;
  if public.approve_shift_pattern('00000000-0000-0000-0000-000000000841', 12, 24) <> 'not_shift_staff' then
    raise exception 'FAIL 8: a pattern was set for an admin';
  end if;
end $$;
reset role;

-- She ended a shift 2 hours ago and comes back: that counts as extended.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  if public.start_my_shift(now() + interval '12 hours') <> 'started'
     or not (public.my_shift() -> 'open' ->> 'extended')::boolean then
    raise exception 'FAIL 8: coming back early does not count as extended';
  end if;
  -- The pattern is known, so End shift no longer needs the next start.
  if public.end_my_shift('end_shift') <> 'done' then
    raise exception 'FAIL 8: End shift still asks once the pattern is known';
  end if;
end $$;
reset role;

-- After a full rest, a 24 hour shift is longer than her 12: extended too.
update public.staff_shifts
set started_at = started_at - interval '3 days', ends_at = ends_at - interval '3 days',
    ended_at = ended_at - interval '3 days'
where staff_id = '00000000-0000-0000-0000-000000000842';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000842"}', true);
do $$
begin
  if public.start_my_shift(now() + interval '24 hours') <> 'started'
     or (select extended_why from public.staff_shifts
         where staff_id = '00000000-0000-0000-0000-000000000842' and ended_at is null) <> 'longer' then
    raise exception 'FAIL 8: a longer shift than the approved one is not marked';
  end if;
end $$;
reset role;
\echo 'PASS 8: the pattern is learned, approved by the matron, and used'

-- ===== 8b. A shift the admin ended is not part of the pattern =====
-- Nurse B: four 8 hour shifts, 16 hours apart, and in one rest a short
-- shift the admin ended. The pattern is still 8 on, 16 off.
delete from public.staff_shifts where staff_id = '00000000-0000-0000-0000-000000000843';
insert into public.staff_shifts (staff_id, started_at, ends_at, ended_at, ended_how)
select '00000000-0000-0000-0000-000000000843',
       now() - make_interval(hours => (d - 1) * 24 + 10),
       now() - make_interval(hours => (d - 1) * 24 + 2),
       now() - make_interval(hours => (d - 1) * 24 + 2),
       'end_shift'
from generate_series(1, 4) d;
insert into public.staff_shifts (staff_id, started_at, ends_at, ended_at, ended_how)
values ('00000000-0000-0000-0000-000000000843', now() - interval '24 hours',
        now() - interval '20 hours', now() - interval '23 hours', 'admin');
do $$
declare learned record;
begin
  select * into learned from private.learned_pattern('00000000-0000-0000-0000-000000000843');
  if learned.hours_on is distinct from 8 or learned.hours_off is distinct from 16 then
    raise exception 'FAIL 8b: a shift the admin ended changed the pattern: % on, % off',
      learned.hours_on, learned.hours_off;
  end if;
end $$;
\echo 'PASS 8b: a shift the admin ended is not part of the pattern'

-- ===== 9. Every change is in the activity log =====
do $$
begin
  if not exists (select 1 from public.activity_log where table_name = 'staff_shifts')
     or not exists (select 1 from public.activity_log where table_name = 'shift_patterns') then
    raise exception 'FAIL 9: shift changes are not in the activity log';
  end if;
end $$;
\echo 'PASS 9: every shift change is in the activity log'

rollback;
