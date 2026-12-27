-- =============================================================================
-- 111_patient_details_two_edits.sql: tests for the 2 edits of a patient's name,
-- date of birth and sex, and for the log of them (request 373).
--
-- What this is: proves
--   1. nobody touches the log directly;
--   2. two edits pass, the third is refused, for an admin too;
--   3. the log says what was registered, and only what changed;
--   4. filling in an empty detail, or saving the rest, is not an edit;
--   5. a baby is named with Add name only, and that is not an edit;
--   6. who may edit, and who reads the log;
--   7. the activity log and the download.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff and patients =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001111', 't111-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000001112', 't111-deskadmin@test.rhema'),
  ('00000000-0000-0000-0000-000000001113', 't111-doctor@test.rhema'),
  ('00000000-0000-0000-0000-000000001114', 't111-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000001115', 't111-closed@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000001111', 'T111 Desk', 't111-desk@test.rhema', 'front_desk'),
  ('00000000-0000-0000-0000-000000001112', 'T111 Desk Admin', 't111-deskadmin@test.rhema', 'front_desk'),
  ('00000000-0000-0000-0000-000000001113', 'T111 Doctor', 't111-doctor@test.rhema', 'doctor'),
  ('00000000-0000-0000-0000-000000001114', 'T111 Admin', 't111-admin@test.rhema', 'admin'),
  ('00000000-0000-0000-0000-000000001115', 'T111 Closed', 't111-closed@test.rhema', 'front_desk');
update public.staff set can_admin = true, pin_hash = extensions.crypt('4821', extensions.gen_salt('bf'))
where id in ('00000000-0000-0000-0000-000000001112', '00000000-0000-0000-0000-000000001114');
update public.staff set can_patients = false where id = '00000000-0000-0000-0000-000000001115';
insert into public.patients (full_name, date_of_birth, sex, created_by, created_at) values
  ('T111 Ada Obi', '1990-01-01', 'female', '00000000-0000-0000-0000-000000001111', now() - interval '90 days'),
  ('T111 Mother', '1995-01-01', 'female', '00000000-0000-0000-0000-000000001111', now() - interval '90 days'),
  ('Baby of T111 Mother', (now() at time zone 'Africa/Lagos')::date, 'male', '00000000-0000-0000-0000-000000001111', now()),
  ('Baby of T111 Visitor', (now() at time zone 'Africa/Lagos')::date, 'male', '00000000-0000-0000-0000-000000001111', now());
insert into public.patients (full_name, from_old_file, created_by, created_at) values
  ('T111 Paper', true, '00000000-0000-0000-0000-000000001111', now() - interval '90 days');
create temp table who on commit drop as
  select id, full_name as called from public.patients where full_name like '%T111%';
grant select on who to authenticated;
create function pg_temp.pid(c text) returns bigint language sql as $$ select id from who where called = c $$;
-- Tries one change; true when the limit refused it.
create function pg_temp.refused(change text) returns boolean language plpgsql as $$
begin
  execute change;
  return false;
exception when insufficient_privilege then
  if sqlerrm not like 'details locked%' then raise; end if;
  return true;
end $$;

-- ===== 1. Nobody touches the log directly =====
do $$ begin
  if has_table_privilege('anon', 'public.patient_details_edits', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('authenticated', 'public.patient_details_edits', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: the log can be read or written without its functions'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.patient_details_edits'::regclass) then
    raise exception 'FAIL 1: RLS is off'; end if;
  if has_function_privilege('anon', 'public.patient_details_log(bigint)', 'EXECUTE')
     or has_function_privilege('anon', 'private.patient_details_log(bigint)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.keep_patient_edit()', 'EXECUTE') then
    raise exception 'FAIL 1: somebody holds a function they should not'; end if;
end $$;
\echo 'PASS 1: nobody touches the log directly'

-- ===== 2. Two edits, never a third =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001111"}', true);
set local role authenticated;
-- Months after registering, one save with two changes: one edit.
update public.patients set full_name = 'T111 Ada Okafor', date_of_birth = '1991-02-02' where id = pg_temp.pid('T111 Ada Obi');
do $$ begin
  if jsonb_array_length(public.patient_details_log(pg_temp.pid('T111 Ada Obi')) -> 'edits') <> 1 then
    raise exception 'FAIL 2: one save was not one edit'; end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001112"}', true);
update public.patients set full_name = 'T111 Adaeze Okafor', sex = 'male' where id = pg_temp.pid('T111 Ada Obi');
do $$ declare p bigint := pg_temp.pid('T111 Ada Obi'); begin
  -- This person is at the Front Desk and has admin access.
  if not pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'X Y', p)) then
    raise exception 'FAIL 2: a third edit of the name passed'; end if;
  if not pg_temp.refused(format('update public.patients set date_of_birth = %L where id = %s', '1980-01-01', p)) then
    raise exception 'FAIL 2: a third edit of the date of birth passed'; end if;
  if not pg_temp.refused(format('update public.patients set date_of_birth = null where id = %s', p)) then
    raise exception 'FAIL 2: the date of birth was emptied'; end if;
  if not pg_temp.refused(format('update public.patients set sex = %L where id = %s', 'female', p)) then
    raise exception 'FAIL 2: a third edit of the sex passed'; end if;
  -- Another patient still has both.
  if pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'T111 Mum', pg_temp.pid('T111 Mother'))) then
    raise exception 'FAIL 2: one patient used up another patient''s edits'; end if;
end $$;
\echo 'PASS 2: two edits pass and a third is refused, for an admin too'

-- ===== 3. What the log says =====
do $$ declare log jsonb := public.patient_details_log(pg_temp.pid('T111 Ada Obi')); begin
  if log -> 'registered_with' <> '{"full_name":"T111 Ada Obi","date_of_birth":"1990-01-01","sex":"female"}'::jsonb
     or log ->> 'registered_by' <> 'T111 Desk' or (log ->> 'registered_at')::timestamptz > now() - interval '89 days' then
    raise exception 'FAIL 3: the log lost what they were registered with: %', log; end if;
  if log -> 'edits' -> 0 -> 'was' <> '{"full_name":"T111 Ada Obi","date_of_birth":"1990-01-01"}'::jsonb
     or log -> 'edits' -> 0 -> 'became' <> '{"full_name":"T111 Ada Okafor","date_of_birth":"1991-02-02"}'::jsonb
     or log -> 'edits' -> 0 ->> 'edited_by' <> 'T111 Desk' or (log -> 'edits' -> 0 ->> 'edit_no')::int <> 1 then
    raise exception 'FAIL 3: the first edit is wrong: %', log; end if;
  if log -> 'edits' -> 1 -> 'was' <> '{"full_name":"T111 Ada Okafor","sex":"female"}'::jsonb
     or log -> 'edits' -> 1 -> 'became' <> '{"full_name":"T111 Adaeze Okafor","sex":"male"}'::jsonb
     or log -> 'edits' -> 1 ->> 'edited_by' <> 'T111 Desk Admin' then
    raise exception 'FAIL 3: the second edit is wrong: %', log; end if;
end $$;
\echo 'PASS 3: the log says what was registered, and only what changed'

-- ===== 4. What is not an edit =====
update public.patients set address = '1 Made Up Road', full_name = full_name where id = pg_temp.pid('T111 Ada Obi');
update public.patients set date_of_birth = '1970-01-01', sex = 'male' where id = pg_temp.pid('T111 Paper');
do $$ begin
  if (select address from public.patients where id = pg_temp.pid('T111 Ada Obi')) is distinct from '1 Made Up Road' then
    raise exception 'FAIL 4: the rest can no longer be edited'; end if;
  if jsonb_array_length(public.patient_details_log(pg_temp.pid('T111 Paper')) -> 'edits') <> 0 then
    raise exception 'FAIL 4: filling in an empty detail used an edit'; end if;
end $$;
update public.patients set date_of_birth = '1970-01-02' where id = pg_temp.pid('T111 Paper');
do $$ begin
  if jsonb_array_length(public.patient_details_log(pg_temp.pid('T111 Paper')) -> 'edits') <> 1 then
    raise exception 'FAIL 4: changing it afterwards was not an edit'; end if;
end $$;
do $$ declare p bigint := pg_temp.pid('T111 Paper'); begin
  -- One edit is still left here, so only the rule about emptying refuses it.
  if not pg_temp.refused(format('update public.patients set date_of_birth = null where id = %s', p))
     or not pg_temp.refused(format('update public.patients set sex = null where id = %s', p)) then
    raise exception 'FAIL 4: a detail was emptied, to be filled in again uncounted'; end if;
end $$;
\echo 'PASS 4: filling in what was empty, and the rest of the card, are not edits'

-- ===== 5. Babies =====
reset role;
insert into public.pregnancies (mother_id, gone_months, due_on, state, ended_on)
select pg_temp.pid('T111 Mother'), 9, d, 'delivered', d from (select (now() at time zone 'Africa/Lagos')::date as d) as today;
insert into public.births (pregnancy_id, mother_id, baby_id, born_on, sex)
select g.id, g.mother_id, pg_temp.pid('Baby of T111 Mother'), (now() at time zone 'Africa/Lagos')::date, 'male'
from public.pregnancies g where g.mother_id = pg_temp.pid('T111 Mother');
set local role authenticated;
do $$ declare b bigint := pg_temp.pid('Baby of T111 Mother'); begin
  if not pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'X Y', b)) then
    raise exception 'FAIL 5: a baby was renamed without Add name'; end if;
  if public.add_baby_name(b, 'Chidi', 'Mum') <> 'named' then raise exception 'FAIL 5: Add name broke'; end if;
  if jsonb_array_length(public.patient_details_log(b) -> 'edits') <> 0 then
    raise exception 'FAIL 5: naming the baby used an edit'; end if;
  if pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'Chidinma Mum', b)) then
    raise exception 'FAIL 5: a baby name typed wrong could not be edited'; end if;
  if not pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'Baby of X', b)) then
    raise exception 'FAIL 5: a named baby went back to Baby of, to be named again uncounted'; end if;
  -- A baby registered here but born elsewhere has no Add name button.
  if pg_temp.refused(format('update public.patients set full_name = %L where id = %s', 'T111 Obi', pg_temp.pid('Baby of T111 Visitor'))) then
    raise exception 'FAIL 5: a baby born elsewhere can never get a name'; end if;
end $$;
\echo 'PASS 5: a baby is named with Add name, and that is not an edit'

-- ===== 6. Who edits, and who reads the log =====
do $$
declare
  p bigint := pg_temp.pid('T111 Paper');
  n text;
  before_name text;
begin
  foreach n in array array['3', '4', '5'] loop
    perform set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-00000000111%s"}', n), true);
    update public.patients set full_name = 'X Y' where id = p;
    if found then raise exception 'FAIL 6: person % edited a name', n; end if;
    if (public.patient_details_log(p) is not null) <> (n = '4') then
      raise exception 'FAIL 6: person % and the log', n; end if;
  end loop;
end $$;
\echo 'PASS 6: only the Front Desk edits; the Front Desk and the admin read the log'

-- ===== 7. The activity log and the download =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001114"}', true);
do $$ begin
  if coalesce(jsonb_array_length(public.export_everything('4821') -> 'tables' -> 'patient_details_edits'), 0) < 4 then
    raise exception 'FAIL 7: the log is missing from the download'; end if;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.activity_log where table_name = 'patients' and action = 'update'
                 and patient_id = pg_temp.pid('T111 Ada Obi') and changed_fields = array['date_of_birth', 'full_name']) then
    raise exception 'FAIL 7: the edit is not in the activity log'; end if;
  if exists (select 1 from public.activity_log a where a::text like '%T111%') then
    raise exception 'FAIL 7: a name reached the activity log'; end if;
end $$;
\echo 'PASS 7: the edit is logged by field name, never by value, and downloaded'

rollback;
