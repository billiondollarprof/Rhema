-- =============================================================================
-- 093_pin_before_yes.sql: tests for the PIN before the 7 yes-only actions
-- (request 334).
--
-- What this is: proves
--   1. the old doors without a PIN are gone, and the public cannot call the
--      new ones;
--   2. every one of the 7 doors checks the PIN before it acts;
--   3. a wrong PIN does nothing and says so (Admit, Stop messages);
--   4. a person with no PIN is told to set one;
--   5. the right PIN does the action as before;
--   6. 5 wrong PINs lock it, and then even the right PIN is refused.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: an admin and a front desk with a PIN, a nurse without one, a patient =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000931', 't093-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000932', 't093-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000933', 't093-nurse@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000931', 'T93 Admin', 't093-admin@test.rhema', 'admin',      true),
  ('00000000-0000-0000-0000-000000000932', 'T93 Desk',  't093-desk@test.rhema',  'front_desk', false),
  ('00000000-0000-0000-0000-000000000933', 'T93 Nurse', 't093-nurse@test.rhema', 'nurse',      true);
update public.staff set can_admin = true where id = '00000000-0000-0000-0000-000000000931';

insert into public.patients (full_name, date_of_birth, sex, phone, created_by) values
  ('T93 Patient', '1990-01-01', 'male', '08030009301', '00000000-0000-0000-0000-000000000932');
create temporary table t93 as
  select max(id) as pt from public.patients where full_name = 'T93 Patient';
grant select on t93 to authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000931"}', true);

set local role authenticated;
select public.set_my_pin('4821');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000932"}', true);
set local role authenticated;
select public.set_my_pin('4821');
reset role;


-- ===== 1. The old doors are gone; the public cannot call the new ones =====
do $$
declare
  door text;
begin
  foreach door in array array[
    'public.admit_patient(bigint)', 'public.set_patient_messages(bigint, boolean)',
    'public.end_pregnancy(bigint)', 'public.void_bill(bigint)',
    'public.cancel_lab_result(bigint, text)', 'public.disconnect_drive()',
    'public.set_message_kind(text, boolean, text)'] loop
    if to_regprocedure(door) is not null then
      raise exception 'FAIL 1: the old door % without a PIN is still there', door;
    end if;
  end loop;
  foreach door in array array[
    'public.admit_patient(bigint, text)', 'public.set_patient_messages(bigint, boolean, text)',
    'public.end_pregnancy(bigint, text)', 'public.void_bill(bigint, text)',
    'public.cancel_lab_result(bigint, text, text)', 'public.disconnect_drive(text)',
    'public.set_message_kind(text, boolean, text, text)'] loop
    if has_function_privilege('anon', door, 'EXECUTE') then
      raise exception 'FAIL 1: the public can call %', door;
    end if;
    if not has_function_privilege('authenticated', door, 'EXECUTE') then
      raise exception 'FAIL 1: staff cannot call %', door;
    end if;
  end loop;
end $$;
\echo 'PASS 1: the old doors are gone, and only staff call the new ones'


-- ===== 2. Every door checks the PIN before it acts =====
do $$
declare
  door text;
  body text;
begin
  foreach door in array array[
    'public.admit_patient(bigint, text)', 'public.set_patient_messages(bigint, boolean, text)',
    'public.end_pregnancy(bigint, text)', 'public.void_bill(bigint, text)',
    'public.cancel_lab_result(bigint, text, text)', 'public.disconnect_drive(text)',
    'public.set_message_kind(text, boolean, text, text)'] loop
    body := pg_get_functiondef(door::regprocedure);
    if position('private.pin_first(pin)' in body) = 0
       or position('if gate <> ''ok'' then return gate; end if;' in body) = 0
       or position('private.pin_first(pin)' in body) > position('if gate <> ''ok''' in body) then
      raise exception 'FAIL 2: % does not check the PIN first', door;
    end if;
  end loop;
end $$;
\echo 'PASS 2: every one of the 7 doors checks the PIN first'


-- ===== 3. A wrong PIN does nothing and says so =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000931"}', true);
set local role authenticated;
do $$
begin
  if public.admit_patient((select pt from t93), '0000') <> 'wrong_pin' then
    raise exception 'FAIL 3: Admit with a wrong PIN was not refused';
  end if;
  if public.set_patient_messages((select pt from t93), true, '0000') <> 'wrong_pin' then
    raise exception 'FAIL 3: Stop messages with a wrong PIN was not refused';
  end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.admissions where patient_id = (select pt from t93)) then
    raise exception 'FAIL 3: a wrong PIN admitted the patient';
  end if;
  if exists (select 1 from public.message_stops where phone = '08030009301') then
    raise exception 'FAIL 3: a wrong PIN stopped the messages';
  end if;
end $$;
\echo 'PASS 3: a wrong PIN does nothing and says so'


-- ===== 4. A person with no PIN is told to set one =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000933"}', true);
set local role authenticated;
do $$
begin
  if public.set_patient_messages((select pt from t93), true, '4821') <> 'no_pin' then
    raise exception 'FAIL 4: a person with no PIN was not told no_pin';
  end if;
end $$;
reset role;
\echo 'PASS 4: a person with no PIN is told to set one'


-- ===== 5. The right PIN does the action as before =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000932"}', true);
set local role authenticated;
do $$
begin
  if public.admit_patient((select pt from t93), '4821') <> 'admitted' then
    raise exception 'FAIL 5: Admit with the right PIN did not admit';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000931"}', true);
set local role authenticated;
do $$
begin
  if public.set_patient_messages((select pt from t93), true, '4821') <> 'stopped' then
    raise exception 'FAIL 5: Stop messages with the right PIN did not stop them';
  end if;
  if public.set_message_kind('birthday', false, 'sms', '4821') is null then
    raise exception 'FAIL 5: switching a message with the right PIN answered nothing';
  end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.admissions where patient_id = (select pt from t93) and discharged_at is null) then
    raise exception 'FAIL 5: the patient is not admitted';
  end if;
  if not (select stopped from public.message_stops where phone = '08030009301') then
    raise exception 'FAIL 5: the messages are not stopped';
  end if;
end $$;
\echo 'PASS 5: the right PIN does the action as before'


-- ===== 6. 5 wrong PINs lock it; then even the right one is refused =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000931"}', true);
set local role authenticated;
do $$
begin
  for i in 1..5 loop
    perform public.set_patient_messages((select pt from t93), false, '1111');
  end loop;
  if public.set_patient_messages((select pt from t93), false, '4821') <> 'locked' then
    raise exception 'FAIL 6: after 5 wrong PINs the right PIN was not refused as locked';
  end if;
end $$;
reset role;
do $$
begin
  if not (select stopped from public.message_stops where phone = '08030009301') then
    raise exception 'FAIL 6: a locked PIN started the messages again';
  end if;
end $$;
\echo 'PASS 6: 5 wrong PINs lock it'

rollback;
