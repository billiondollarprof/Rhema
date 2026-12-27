-- =============================================================================
-- 101_patient_details_lock.sql: tests for the lock on a patient's name, date
-- of birth and phone, and for the patient's other numbers (request 358).
--
-- What this is: proves
--   1. within the hour the Front Desk corrects all three;
--   2. after the hour none of the three changes, and the rest still does;
--   3. the hour cannot be stretched from the app;
--   4. an empty date of birth is filled in, corrected for an hour, then locked;
--   5. a named baby's name has an hour from the naming;
--   6. only the Front Desk adds a number, and nobody writes the table directly;
--   7. adding, making main, and a second tap;
--   8. a stopped patient stays stopped, and old numbers still find them;
--   9. the download carries the numbers.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001011', 't101-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000001012', 't101-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000001013', 't101-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000001014', 't101-closed@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000001011', 'T101 Desk',  't101-desk@test.rhema',  'front_desk'),
  ('00000000-0000-0000-0000-000000001012', 'T101 Nurse', 't101-nurse@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000001013', 'T101 Admin', 't101-admin@test.rhema', 'admin'),
  ('00000000-0000-0000-0000-000000001014', 'T101 Closed', 't101-closed@test.rhema', 'laboratory');
update public.staff set can_patients = false where id = '00000000-0000-0000-0000-000000001014';
update public.staff set can_admin = true, pin_hash = extensions.crypt('4821', extensions.gen_salt('bf'))
where id = '00000000-0000-0000-0000-000000001013';
insert into public.patients (full_name, date_of_birth, sex, phone, created_by, created_at) values
  ('T101 New', '1990-01-01', 'female', '08031010001', '00000000-0000-0000-0000-000000001011', now() - interval '59 minutes'),
  ('T101 Old', '1990-01-01', 'female', '08031010002', '00000000-0000-0000-0000-000000001011', now() - interval '61 minutes'),
  ('T101 Nophone', '1990-01-01', 'female', null, '00000000-0000-0000-0000-000000001011', now() - interval '2 days');
insert into public.patients (full_name, phone, from_old_file, created_by, created_at) values
  ('T101 Paper', '08031010003', true, '00000000-0000-0000-0000-000000001011', now() - interval '2 days');
insert into public.patients (full_name, date_of_birth, sex, created_by, created_at) values
  ('Baby of T101 Old', (now() at time zone 'Africa/Lagos')::date, 'male', '00000000-0000-0000-0000-000000001011', now() - interval '2 days');

create function pg_temp.pid(who text) returns bigint language sql security definer as
  $$ select id from public.patients where full_name = who $$;
-- Tries one change as the Front Desk; true when the lock refused it.
create function pg_temp.refused(change text) returns boolean language plpgsql as $$
begin
  execute change;
  return false;
exception when insufficient_privilege then
  if sqlerrm not like 'details locked%' then raise; end if;
  return true;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001011"}', true);
set local role authenticated;

-- ===== 1. Within the hour =====
update public.patients set full_name = 'T101 New Right', date_of_birth = '1991-02-02', phone = '08031010011'
where full_name = 'T101 New';
do $$ begin
  if not exists (select 1 from public.patients where full_name = 'T101 New Right'
                 and date_of_birth = '1991-02-02' and phone = '08031010011') then
    raise exception 'FAIL 1: a mistake could not be corrected within the hour';
  end if;
end $$;
\echo 'PASS 1: within the hour, all three are corrected'

-- ===== 2. After the hour =====
do $$ begin
  if not pg_temp.refused($q$update public.patients set full_name = 'X Y' where full_name = 'T101 Old'$q$) then
    raise exception 'FAIL 2: the name changed after the hour'; end if;
  if not pg_temp.refused($q$update public.patients set date_of_birth = '1980-01-01' where full_name = 'T101 Old'$q$) then
    raise exception 'FAIL 2: the date of birth changed after the hour'; end if;
  if not pg_temp.refused($q$update public.patients set phone = '08031010099' where full_name = 'T101 Old'$q$) then
    raise exception 'FAIL 2: the phone changed after the hour'; end if;
  if not pg_temp.refused($q$update public.patients set phone = null where full_name = 'T101 Old'$q$) then
    raise exception 'FAIL 2: the phone was emptied after the hour'; end if;
end $$;
update public.patients set full_name = full_name, phone = phone, address = '1 Made Up Road', sex = 'female'
where full_name = 'T101 Old';
do $$ begin
  if (select address from public.patients where full_name = 'T101 Old') is distinct from '1 Made Up Road' then
    raise exception 'FAIL 2: the address can no longer be edited'; end if;
end $$;
\echo 'PASS 2: after the hour the three are locked, and the rest is edited as before'

-- ===== 3. The hour cannot be stretched =====
insert into public.patients (full_name, date_of_birth, sex, created_by, created_at, name_saved_at, birth_saved_at)
values ('T101 Clock', '1990-01-01', 'female', '00000000-0000-0000-0000-000000001011',
        now() + interval '1 year', now() + interval '1 year', now() + interval '1 year');
do $$ begin
  if exists (select 1 from public.patients where full_name = 'T101 Clock'
             and (created_at > now() or name_saved_at is not null or birth_saved_at is not null)) then
    raise exception 'FAIL 3: the app chose when the hour starts'; end if;
  begin
    update public.patients set name_saved_at = now() where full_name = 'T101 Old';
    raise exception 'FAIL 3: the app moved the clock';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 3: the app cannot stretch the hour'

-- ===== 4. An empty date of birth =====
update public.patients set date_of_birth = '1970-01-01', sex = 'male' where full_name = 'T101 Paper';
update public.patients set date_of_birth = '1970-01-02' where full_name = 'T101 Paper';
do $$ begin
  if (select date_of_birth from public.patients where full_name = 'T101 Paper') is distinct from '1970-01-02'::date then
    raise exception 'FAIL 4: the date of birth filled in late could not be corrected'; end if;
  if not pg_temp.refused($q$update public.patients set full_name = 'X Y' where full_name = 'T101 Paper'$q$) then
    raise exception 'FAIL 4: filling in the date of birth opened the name'; end if;
end $$;
reset role;
update public.patients set birth_saved_at = now() - interval '61 minutes' where full_name = 'T101 Paper';
set local role authenticated;
do $$ begin
  if not pg_temp.refused($q$update public.patients set date_of_birth = '1970-01-03' where full_name = 'T101 Paper'$q$) then
    raise exception 'FAIL 4: the late date of birth was never locked'; end if;
end $$;
\echo 'PASS 4: an empty date of birth is filled in, corrected for an hour, then locked'

-- ===== 5. A named baby =====
do $$ begin
  if not pg_temp.refused($q$update public.patients set full_name = 'X Y' where full_name = 'Baby of T101 Old'$q$) then
    raise exception 'FAIL 5: the baby was renamed on the form, not with Add name'; end if;
end $$;
reset role;
-- As Add name does it: the system's own function, not the signed in person.
update public.patients set full_name = 'T101 Chidi' where full_name = 'Baby of T101 Old';
set local role authenticated;
update public.patients set full_name = 'T101 Chidinma' where full_name = 'T101 Chidi';
do $$ begin
  if pg_temp.pid('T101 Chidinma') is null then
    raise exception 'FAIL 5: a baby name typed wrong could not be corrected'; end if;
end $$;
\echo 'PASS 5: a baby name has its own hour from the naming'

-- ===== 6. Who may add a number =====
do $$ begin
  if has_table_privilege('authenticated', 'public.patient_phones', 'insert, update, delete, truncate')
     or has_table_privilege('anon', 'public.patient_phones', 'select, insert, update, delete, truncate') then
    raise exception 'FAIL 6: the numbers can be written to or read without the button'; end if;
  begin
    insert into public.patient_phones (patient_id, phone, added_by)
    values (pg_temp.pid('T101 Old'), '08031010020', '00000000-0000-0000-0000-000000001011');
    raise exception 'FAIL 6: a number was written straight to the table';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001012"}', true);
do $$ begin
  begin
    perform public.add_patient_phone(pg_temp.pid('T101 Old'), '08031010020', true);
    raise exception 'FAIL 6: a nurse changed a phone number';
  exception when insufficient_privilege then null; end;
end $$;
\echo 'PASS 6: only the Front Desk adds a number, and only through its button'

-- ===== 7. Adding, and the main number =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001011"}', true);
do $$
declare p bigint := pg_temp.pid('T101 Old');
begin
  if public.add_patient_phone(p, '12345', false) <> 'bad_phone' then raise exception 'FAIL 7: a bad number was kept'; end if;
  if public.add_patient_phone(p, '08031010002', true) <> 'already' then raise exception 'FAIL 7: the main number was added again'; end if;
  if public.add_patient_phone(p, '+234 803 101 0020', false) <> 'added' then raise exception 'FAIL 7: not added'; end if;
  if public.add_patient_phone(p, '08031010020', false) <> 'already' then raise exception 'FAIL 7: a second tap added it twice'; end if;
  if (select phone from public.patients where id = p) <> '08031010002' then raise exception 'FAIL 7: the main number moved by itself'; end if;
  if public.add_patient_phone(p, '08031010020', true) <> 'main' then raise exception 'FAIL 7: not made main'; end if;
  if (select phone from public.patients where id = p) <> '08031010020' then raise exception 'FAIL 7: messages still go to the old number'; end if;
  if not exists (select 1 from public.patient_phones where patient_id = p and phone = '08031010002') then
    raise exception 'FAIL 7: the old number was lost'; end if;
  if public.add_patient_phone(pg_temp.pid('T101 Nophone'), '08031010030', false) <> 'main' then
    raise exception 'FAIL 7: a first number is the main number'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001014"}', true);
do $$ begin
  if exists (select 1 from public.patient_phones) then
    raise exception 'FAIL 7: somebody who may not see patients reads their numbers'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001012"}', true);
do $$ begin
  if not exists (select 1 from public.patient_phones where phone = '08031010002') then
    raise exception 'FAIL 7: a nurse cannot see the other number'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001011"}', true);
\echo 'PASS 7: a number is added once, and the new main number gets the messages'

-- ===== 8. Stopped stays stopped, and old numbers still find the patient =====
reset role;
insert into public.message_stops (phone, stopped, how) values ('08031010020', true, 'whatsapp');
set local role authenticated;
do $$ begin
  perform public.add_patient_phone(pg_temp.pid('T101 Old'), '08031010040', true);
end $$;
reset role;
do $$ begin
  if not private.phone_stopped('08031010040') then
    raise exception 'FAIL 8: a patient who said stop would be messaged on the new number'; end if;
  if private.phone_stopped('08031010030') then raise exception 'FAIL 8: somebody else was stopped'; end if;
  if private.patient_of_phone('08031010002') is distinct from pg_temp.pid('T101 Old')
     or private.patient_of_phone('08031010040') is distinct from pg_temp.pid('T101 Old') then
    raise exception 'FAIL 8: a message from one of their numbers is not theirs'; end if;
end $$;
insert into public.patient_messages (phone, direction, channel, body, provider_id)
values ('08031010002', 'in', 'whatsapp', 'Hi', 't101-1');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001013"}', true);
set local role authenticated;
do $$ begin
  if (select names from public.messages_inbox() where phone = '08031010002') is distinct from 'T101 Old' then
    raise exception 'FAIL 8: the conversation on the old number lost its name'; end if;
end $$;
\echo 'PASS 8: stopped stays stopped, and the old number still belongs to them'

-- ===== 9. The download =====
do $$ begin
  if coalesce(jsonb_array_length(public.export_everything('4821') -> 'tables' -> 'patient_phones'), 0) < 3 then
    raise exception 'FAIL 9: the numbers are missing from the download'; end if;
end $$;
reset role;
\echo 'PASS 9: the download carries the numbers'

rollback;
