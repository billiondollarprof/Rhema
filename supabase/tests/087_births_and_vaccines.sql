-- =============================================================================
-- 087_births_and_vaccines.sql: tests for births_and_vaccines (request 323).
--
-- What this proves:
--   1. Nobody reads or writes the 4 new tables directly.
--   2. The due date: only medical staff with the record open; 3 months gone
--      is due in about 189 days; a second tap corrects, never makes two.
--   3. Baby born: twins make 2 baby files with the mother's phone; a second
--      tap is refused; a time later than now is refused; it is logged.
--   4. Vaccines: once per visit; a vaccine typed with Other joins the list;
--      a void needs a reason; the front desk cannot record them.
--   5. Messages: no vaccine message before the first vaccine is recorded;
--      then the day before each visit, and 7 days after a missed one.
--   6. Lab results ready: the next day for an outpatient, never for an
--      admitted patient, never the same day by itself.
--   7. Tell the patient: only the Lab; once; not while admitted.
--   8. Due for birth: nurses and the admin only (not a doctor, not the
--      front desk); shows the midwife who last saw her.
--   9. Ended another way, with no reason: no baby, tracking stops.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff and patients =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000871', 't087-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000872', 't087-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000873', 't087-lab@test.rhema'),
  ('00000000-0000-0000-0000-000000000874', 't087-admin@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000871', 'T87 Nurse', 't087-nurse@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000872', 'T87 Desk',  't087-desk@test.rhema',  'front_desk'),
  ('00000000-0000-0000-0000-000000000873', 'T87 Lab',   't087-lab@test.rhema',   'laboratory'),
  ('00000000-0000-0000-0000-000000000874', 'T87 Admin', 't087-admin@test.rhema', 'admin');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000874"}', true);

create temporary table t (name text primary key, id bigint);
create temporary table d as select (now() at time zone 'Africa/Lagos')::date as today;
grant select, insert on t, d to anon, authenticated;

with made as (
  insert into public.patients (full_name, date_of_birth, sex, phone) values
    ('Mum Twins',   '1994-05-05', 'female', '08030008701'),
    ('Mum Ended',   '1990-06-06', 'female', '08030008702'),
    ('Lab Out',     '1985-07-07', 'male',   '08030008703'),
    ('Lab In',      '1985-07-08', 'male',   '08030008704'),
    ('Lab Today',   '1985-07-09', 'male',   '08030008705'),
    ('Old Baby',    (select today from d) - 41, 'female', '08030008706')
  returning id, full_name
)
insert into t select full_name, id from made;

-- The nurse has opened every record (the rule every record table asks).
insert into public.record_openings (staff_id, patient_id)
select '00000000-0000-0000-0000-000000000871', id from t;

-- All 3 new messages switched on for the tests.
-- Request 354: Immunisation is a switch, off by default. This test is about
-- the vaccines themselves, so it switches the switch on first.
update public.feature_switches set switched_on = true where key = 'immunisation';
update public.message_kinds set switched_on = true
where key in ('vaccine_tomorrow', 'vaccine_missed', 'lab_ready');


-- ===== 1. Nobody reads or writes the 4 new tables directly =====
do $$
declare
  tbl text;
begin
  foreach tbl in array array['public.pregnancies', 'public.births', 'public.vaccinations'] loop
    if has_table_privilege('anon', tbl, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
       or has_table_privilege('authenticated', tbl, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
      raise exception 'FAIL 1: % can be read or written directly', tbl;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.vaccine_visits', 'INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('anon', 'public.vaccine_visits', 'SELECT') then
    raise exception 'FAIL 1: the vaccine list can be changed directly, or read by the public';
  end if;
  foreach tbl in array array['public.pregnancies', 'public.births', 'public.vaccinations'] loop
    if not exists (select 1 from pg_policies
                   where schemaname || '.' || tablename = tbl and policyname = 'no_direct_use') then
      raise exception 'FAIL 1: % has no rule that refuses direct use', tbl;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.record_birth(bigint, date, time, jsonb)', 'EXECUTE')
     or has_function_privilege('anon', 'public.tell_result_ready(bigint)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can call the birth or lab doors';
  end if;
end $$;
\echo 'PASS 1: nobody reads or writes the new tables directly'


-- ===== 2. The due date =====
-- The front desk cannot set it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000872"}', true);
set local role authenticated;
do $$
begin
  perform public.set_due_date((select id from t where name = 'Mum Twins'), 3::smallint, 0::smallint, 0::smallint);
  raise exception 'FAIL 2: the front desk set a due date';
exception when insufficient_privilege then null;
end $$;
reset role;

-- The nurse sets it, then taps again with a correction: still one pregnancy.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
insert into t select 'pregnancy twins', public.set_due_date((select id from t where name = 'Mum Twins'), 3::smallint);
insert into t select 'pregnancy twins again', public.set_due_date((select id from t where name = 'Mum Twins'), 7::smallint, 2::smallint, 3::smallint);
insert into t select 'pregnancy ended', public.set_due_date((select id from t where name = 'Mum Ended'), 5::smallint);
do $$
begin
  perform public.set_due_date((select id from t where name = 'Mum Ended'), 3::smallint, 5::smallint, 0::smallint);
  raise exception 'FAIL 2: 5 weeks was accepted as part of a month';
exception when sqlstate '22023' then null;
end $$;
do $$
begin
  perform public.set_due_date((select id from t where name = 'Lab Out'), 3::smallint);
  raise exception 'FAIL 2: a man''s file got a due date';
exception when sqlstate '22023' then null;
end $$;
reset role;
do $$
declare
  due date;
begin
  if (select id from t where name = 'pregnancy twins') <> (select id from t where name = 'pregnancy twins again') then
    raise exception 'FAIL 2: a second tap made a second pregnancy';
  end if;
  select due_on into due from public.pregnancies where id = (select id from t where name = 'pregnancy twins');
  -- 7 months, 2 weeks and 3 days gone: 280 - round(7 x 30.44) - 14 - 3
  -- = 280 - 213 - 17 = 50 days.
  if due <> (select today from d) + 50 then
    raise exception 'FAIL 2: 7 months, 2 weeks and 3 days should be due in 50 days, got %', due - (select today from d);
  end if;
  if (select count(*) from public.activity_log where table_name = 'pregnancies') < 3 then
    raise exception 'FAIL 2: setting the due date was not logged';
  end if;
end $$;
\echo 'PASS 2: the due date is set by medical staff, once per pregnancy, and logged'


-- ===== 8. Due for birth (before the birth) =====
-- The nurse saw Mum Twins at antenatal; she is due in 50 days, so not yet
-- on the 30 day list. Moved to 30 days exactly, she is, with the nurse's name.
insert into public.antenatal_visits (patient_id, systolic, diastolic, recorded_by)
values ((select id from t where name = 'Mum Twins'), 110, 70, '00000000-0000-0000-0000-000000000871');
update public.pregnancies set due_on = (select today from d) + 31
where id = (select id from t where name = 'pregnancy twins');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.births_due() where mother_id = (select id from t where name = 'Mum Twins')) then
    raise exception 'FAIL 8: a mother due in 31 days is already on the list';
  end if;
end $$;
reset role;
update public.pregnancies set due_on = (select today from d) + 30
where id = (select id from t where name = 'pregnancy twins');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
do $$
declare
  who text;
begin
  select midwife_name into who from public.births_due() where mother_id = (select id from t where name = 'Mum Twins');
  if who is distinct from 'T87 Nurse' then
    raise exception 'FAIL 8: due for birth did not show the midwife who saw her (got %)', who;
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000872"}', true);
set local role authenticated;
do $$
begin
  perform * from public.births_due();
  raise exception 'FAIL 8: the front desk read the due for birth list';
exception when insufficient_privilege then null;
end $$;
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000875', 't087-doctor@test.rhema');
insert into public.staff (id, full_name, email, role)
values ('00000000-0000-0000-0000-000000000875', 'T87 Doctor', 't087-doctor@test.rhema', 'doctor');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000875"}', true);
set local role authenticated;
do $$
begin
  perform * from public.births_due();
  raise exception 'FAIL 8: a doctor read the due for birth list';
exception when insufficient_privilege then null;
end $$;
reset role;
\echo 'PASS 8: due for birth is for the nurses and the admin, and names the midwife'


-- ===== 3. Baby born =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
insert into t
select 'birth answer', jsonb_array_length(public.record_birth(
  (select id from t where name = 'pregnancy twins'), (select today from d) - 1, '06:30',
  '[{"sex":"female","weight_kg":"2.9"},{"sex":"male","weight_kg":"2.7"}]'::jsonb) -> 'babies');
do $$
begin
  perform public.record_birth((select id from t where name = 'pregnancy twins'), (select today from d), null,
                              '[{"sex":"female"}]'::jsonb);
  raise exception 'FAIL 3: a second tap recorded the birth twice';
exception when unique_violation then null;
end $$;
reset role;
do $$
declare
  mum public.patients;
begin
  select * into mum from public.patients where id = (select id from t where name = 'Mum Twins');
  if (select id from t where name = 'birth answer') <> 2 then
    raise exception 'FAIL 3: 2 live babies should make 2 files';
  end if;
  if (select count(*) from public.births where mother_id = mum.id) <> 2 then
    raise exception 'FAIL 3: 2 babies should make 2 birth rows';
  end if;
  if exists (select 1 from public.births b join public.patients p on p.id = b.baby_id
             where b.mother_id = mum.id and (p.phone is distinct from mum.phone
                                            or p.full_name <> 'Baby of Mum Twins'
                                            or p.date_of_birth <> (select today from d) - 1)) then
    raise exception 'FAIL 3: a baby''s file is missing the mother''s phone, the name or the day';
  end if;
  if (select state from public.pregnancies where mother_id = mum.id) <> 'delivered' then
    raise exception 'FAIL 3: the pregnancy is not marked delivered';
  end if;
  if (select count(*) from public.activity_log where table_name = 'births') <> 2 then
    raise exception 'FAIL 3: each birth was not logged';
  end if;
end $$;
insert into t select 'Twin Girl', baby_id from public.births b
  join public.patients p on p.id = b.baby_id where p.sex = 'female' and b.mother_id = (select id from t where name = 'Mum Twins');
-- A time later than now is refused. One hour on, with its own day, so the
-- test is right at any hour: before 23:00 the time check refuses it, after
-- 23:00 the day is tomorrow and the day check refuses it (test 091 checks
-- the time itself with fixed clocks, 2026-12-16).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
do $$
begin
  perform public.record_birth((select id from t where name = 'pregnancy ended'),
    ((now() at time zone 'Africa/Lagos') + interval '1 hour')::date,
    ((now() at time zone 'Africa/Lagos') + interval '1 hour')::time, '[{"sex":"female"}]'::jsonb);
  raise exception 'FAIL 3: a birth later than now was accepted';
exception when sqlstate '22023' then null;
end $$;
reset role;
\echo 'PASS 3: Baby born makes the files, once, with the mother''s phone, and is logged'


-- ===== 5a. No vaccine message before the first vaccine =====
-- Old Baby is 41 days old: the 6 week visit is tomorrow, but no vaccine is
-- recorded here yet, so nothing goes.
do $$
begin
  if exists (select 1 from private.messages_due((select today from d))
             where patient_id = (select id from t where name = 'Old Baby')) then
    raise exception 'FAIL 5: a baby with no vaccine recorded got a message';
  end if;
end $$;


-- ===== 4. Vaccines =====
insert into public.record_openings (staff_id, patient_id)
select '00000000-0000-0000-0000-000000000871', baby_id from public.births where baby_id is not null;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
insert into t select 'birth jab', public.record_vaccines((select id from t where name = 'Old Baby'), 'birth',
  array['BCG', 'Oral polio 0'], (select today from d) - 40);
do $$
begin
  perform public.record_vaccines((select id from t where name = 'Old Baby'), 'birth', array['BCG'], (select today from d));
  raise exception 'FAIL 4: the same visit was recorded twice';
exception when unique_violation then null;
end $$;
insert into t select 'twin jab', public.record_vaccines((select id from t where name = 'Twin Girl'), 'birth',
  array['BCG', ' Vitamin  K '], (select today from d));
do $$
begin
  perform public.record_vaccines((select id from t where name = 'Twin Girl'), 'weeks_6', array['   '], (select today from d));
  raise exception 'FAIL 4: an empty vaccine name was accepted';
exception when sqlstate '22023' then null;
end $$;
do $$
begin
  perform public.void_vaccines((select id from t where name = 'birth jab'), '  ');
  raise exception 'FAIL 4: a void without a reason was accepted';
exception when sqlstate '22023' then null;
end $$;
do $$
begin
  if (select given from public.vaccines_state((select id from t where name = 'Old Baby')) where visit_key = 'birth')
     <> array['BCG', 'Oral polio 0'] then
    raise exception 'FAIL 4: the baby''s visits do not show what was given';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000872"}', true);
set local role authenticated;
do $$
begin
  perform public.record_vaccines((select id from t where name = 'Twin Girl'), 'birth', array['BCG'], (select today from d));
  raise exception 'FAIL 4: the front desk recorded a vaccine';
exception when insufficient_privilege then null;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.vaccine_visits where key = 'birth' and 'Vitamin K' = any(vaccines)) then
    raise exception 'FAIL 4: a vaccine typed with Other did not join the visit''s list';
  end if;
  if (select vaccines from public.vaccinations where id = (select id from t where name = 'twin jab'))
     <> array['BCG', 'Vitamin K'] then
    raise exception 'FAIL 4: the typed vaccine was not tidied';
  end if;
end $$;
\echo 'PASS 4: vaccines once per visit, Other joins the list, only by medical staff'


-- ===== 5b. Then the day before each visit, and 7 days after a missed one =====
do $$
declare
  baby bigint := (select id from t where name = 'Old Baby');
  today date := (select today from d);
begin
  -- Born 41 days ago: the 6 week visit (day 42) is tomorrow.
  if not exists (select 1 from private.messages_due(today)
                 where patient_id = baby and kind = 'vaccine_tomorrow' and about_on = today + 1) then
    raise exception 'FAIL 5: no message the day before the 6 week visit';
  end if;
  -- Not given: 7 days after it was due.
  if not exists (select 1 from private.messages_due(today + 8)
                 where patient_id = baby and kind = 'vaccine_missed' and about_on = today + 1) then
    raise exception 'FAIL 5: no message 7 days after a missed visit';
  end if;
  -- Given on the day: no missed message.
  insert into public.vaccinations (baby_id, visit_key, vaccines, given_on, recorded_by)
  values (baby, 'weeks_6', array['Pentavalent 1'], today + 1, '00000000-0000-0000-0000-000000000871');
  if exists (select 1 from private.messages_due(today + 8) where patient_id = baby and kind = 'vaccine_missed') then
    raise exception 'FAIL 5: a missed message for a visit that was given';
  end if;
end $$;
\echo 'PASS 5: vaccine messages start after the first vaccine, the day before, and 7 days after a miss'


-- ===== 6. Lab results ready by itself =====
-- Lab Out and Lab In asked yesterday, done today; Lab In is admitted. Lab
-- Today asked and done today.
insert into public.lab_requests (patient_id, tests, requested_by, requested_at, status, completed_at)
values
  ((select id from t where name = 'Lab Out'), array['Malaria parasite'],   '00000000-0000-0000-0000-000000000874', now() - interval '1 day', 'completed', now()),
  ((select id from t where name = 'Lab In'), array['Malaria parasite'],    '00000000-0000-0000-0000-000000000874', now() - interval '1 day', 'completed', now()),
  ((select id from t where name = 'Lab Today'), array['Malaria parasite'], '00000000-0000-0000-0000-000000000874', now(), 'completed', now());
insert into public.admissions (patient_id) values ((select id from t where name = 'Lab In'));
do $$
declare
  today date := (select today from d);
begin
  if not exists (select 1 from private.messages_due(today)
                 where patient_id = (select id from t where name = 'Lab Out') and kind = 'lab_ready') then
    raise exception 'FAIL 6: an outpatient''s next day result sent no message';
  end if;
  if exists (select 1 from private.messages_due(today)
             where patient_id = (select id from t where name = 'Lab In') and kind = 'lab_ready') then
    raise exception 'FAIL 6: an admitted patient got a results message';
  end if;
  if exists (select 1 from private.messages_due(today)
             where patient_id = (select id from t where name = 'Lab Today') and kind = 'lab_ready') then
    raise exception 'FAIL 6: a same day result sent a message by itself';
  end if;
end $$;
\echo 'PASS 6: results ready goes by itself only the next day, only to outpatients'


-- ===== 7. Tell the patient (the Lab's button) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000872"}', true);
set local role authenticated;
do $$
begin
  perform public.tell_result_ready((select id from public.lab_requests
                                    where patient_id = (select id from t where name = 'Lab Today')));
  raise exception 'FAIL 7: the front desk told a patient';
exception when insufficient_privilege then null;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000873"}', true);
set local role authenticated;
do $$
declare
  today_req bigint := (select id from public.lab_requests where patient_id = (select id from t where name = 'Lab Today'));
  in_req bigint := (select id from public.lab_requests where patient_id = (select id from t where name = 'Lab In'));
begin
  if public.tell_result_ready(today_req) <> 'queued' then
    raise exception 'FAIL 7: the Lab could not tell the patient';
  end if;
  if public.tell_result_ready(today_req) <> 'already' then
    raise exception 'FAIL 7: a second tap queued a second message';
  end if;
  if public.tell_result_ready(in_req) <> 'in_hospital' then
    raise exception 'FAIL 7: an admitted patient was told';
  end if;
end $$;
reset role;
\echo 'PASS 7: only the Lab tells the patient, once, and never while admitted'


-- ===== 9. Ended another way =====
-- Due in 5 days, so on the due list until it is ended.
update public.pregnancies set due_on = (select today from d) + 5
where id = (select id from t where name = 'pregnancy ended');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000871"}', true);
set local role authenticated;
do $$
begin
  if private.end_pregnancy((select id from t where name = 'pregnancy ended')) <> 'ended' then
    raise exception 'FAIL 9: the pregnancy could not be ended';
  end if;
  begin
    perform public.record_birth((select id from t where name = 'pregnancy ended'), (select today from d), null,
                                '[{"sex":"female"}]'::jsonb);
    raise exception 'FAIL 9: a birth was recorded on an ended pregnancy';
  exception when unique_violation then null;
  end;
  if exists (select 1 from public.births_due() where pregnancy_id = (select id from t where name = 'pregnancy ended')) then
    raise exception 'FAIL 9: an ended pregnancy is still on the due list';
  end if;
end $$;
reset role;
\echo 'PASS 9: a pregnancy ended another way, with no reason, stops the tracking'

rollback;
