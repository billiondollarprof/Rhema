-- =============================================================================
-- 092_baby_name_and_family.sql: tests for Add name on a baby's file
-- (request 335).
--
-- What this is: proves
--   1. only signed in staff can call it;
--   2. the window gets the mother's surname as the family name;
--   3. staff who may not use the record cannot add a name;
--   4. an empty name is refused;
--   5. adding the name renames the file and makes the antenatal family with
--      the mother and her babies, logged;
--   6. a second tap changes nothing;
--   7. the twin named next joins the same family, with no second family;
--   8. a mother already in a family keeps it, and no new family is made;
--   9. a file that is not a baby born here is never renamed.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff, two mothers, and their babies =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000921', 't092-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000922', 't092-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000923', 't092-lab@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000921', 'T92 Nurse', 't092-nurse@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000922', 'T92 Desk',  't092-desk@test.rhema',  'front_desk'),
  ('00000000-0000-0000-0000-000000000923', 'T92 Lab',   't092-lab@test.rhema',   'laboratory');

-- The Front Desk registers them (created_by is the signed in person).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000922"}', true);

create temporary table t (name text primary key, id bigint);
grant select, insert on t to anon, authenticated;

-- A family the second mother already belongs to.
insert into public.families (name, created_by) values ('Bello', '00000000-0000-0000-0000-000000000922');
insert into t select 'Bello family', id from public.families where name = 'Bello';

with made as (
  insert into public.patients (full_name, date_of_birth, sex, phone, address, family_id) values
    ('Adaeze Okafor', '1994-05-05', 'female', '08030009201', '4 Made Up Street', null),
    ('Funmi Bello',   '1992-03-03', 'female', '08030009202', null, (select id from t where name = 'Bello family')),
    ('Baby of Somebody Typed', '2026-12-01', 'male', '08030009203', null, null)
  returning id, full_name
)
insert into t select full_name, id from made;

-- The nurse has the mothers' records open, sets the due dates, and records
-- the births: twins for Adaeze, one baby for Funmi.
insert into public.record_openings (staff_id, patient_id)
select '00000000-0000-0000-0000-000000000921', id from t where name in ('Adaeze Okafor', 'Funmi Bello', 'Baby of Somebody Typed');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
insert into t select 'pregnancy Adaeze', public.set_due_date((select id from t where name = 'Adaeze Okafor'), 8::smallint);
insert into t select 'pregnancy Funmi', public.set_due_date((select id from t where name = 'Funmi Bello'), 8::smallint);
select public.record_birth((select id from t where name = 'pregnancy Adaeze'),
  (now() at time zone 'Africa/Lagos')::date - 1, '10:00', '[{"sex":"male"},{"sex":"female"}]'::jsonb);
select public.record_birth((select id from t where name = 'pregnancy Funmi'),
  (now() at time zone 'Africa/Lagos')::date - 1, '11:00', '[{"sex":"female"}]'::jsonb);
reset role;
insert into t select 'Twin Boy', b.baby_id from public.births b join public.patients p on p.id = b.baby_id
  where b.mother_id = (select id from t where name = 'Adaeze Okafor') and p.sex = 'male';
insert into t select 'Twin Girl', b.baby_id from public.births b join public.patients p on p.id = b.baby_id
  where b.mother_id = (select id from t where name = 'Adaeze Okafor') and p.sex = 'female';
insert into t select 'Funmi Baby', baby_id from public.births where mother_id = (select id from t where name = 'Funmi Bello');
-- The nurse opens the babies' files too.
insert into public.record_openings (staff_id, patient_id)
select '00000000-0000-0000-0000-000000000921', id from t where name in ('Twin Boy', 'Twin Girl', 'Funmi Baby');


-- ===== 1. Only signed in staff can call it =====
do $$
begin
  if has_function_privilege('anon', 'public.add_baby_name(bigint, text, text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.baby_name_start(bigint)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can call Add name';
  end if;
  if not has_function_privilege('authenticated', 'public.add_baby_name(bigint, text, text)', 'EXECUTE') then
    raise exception 'FAIL 1: staff cannot call Add name';
  end if;
end $$;
\echo 'PASS 1: only signed in staff can call Add name'


-- ===== 2. The window gets the mother's surname =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
do $$
declare
  start jsonb := public.baby_name_start((select id from t where name = 'Twin Boy'));
begin
  if start ->> 'family_name' is distinct from 'Okafor' or start ->> 'mother_name' is distinct from 'Adaeze Okafor' then
    raise exception 'FAIL 2: the family name offered is not the mother''s surname: %', start;
  end if;
  if public.baby_name_start((select id from t where name = 'Adaeze Okafor')) is not null then
    raise exception 'FAIL 2: Add name was offered on the mother''s own file';
  end if;
end $$;
reset role;
\echo 'PASS 2: the window offers the mother''s surname'


-- ===== 3. Staff who may not use the record cannot add a name =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000923"}', true);
set local role authenticated;
do $$
begin
  if public.baby_name_start((select id from t where name = 'Twin Boy')) is not null then
    raise exception 'FAIL 3: the laboratory was offered Add name';
  end if;
  perform public.add_baby_name((select id from t where name = 'Twin Boy'), 'Chidi', 'Okafor');
  raise exception 'FAIL 3: the laboratory added a baby''s name';
exception when insufficient_privilege then null;
end $$;
reset role;
\echo 'PASS 3: staff who may not use the record cannot add a name'


-- ===== 4. An empty name is refused =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
do $$
begin
  perform public.add_baby_name((select id from t where name = 'Twin Boy'), '   ', 'Okafor');
  raise exception 'FAIL 4: an empty name was accepted';
exception when sqlstate '22023' then null;
end $$;
do $$
begin
  perform public.add_baby_name((select id from t where name = 'Twin Boy'), 'Chidi', ' ');
  raise exception 'FAIL 4: an empty family name was accepted';
exception when sqlstate '22023' then null;
end $$;
reset role;
\echo 'PASS 4: an empty name or family name is refused'


-- ===== 5. Adding the name: the file, the antenatal family, the log =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
do $$
begin
  if public.add_baby_name((select id from t where name = 'Twin Boy'), '  Chidi   Emeka ', 'Okafor') <> 'named' then
    raise exception 'FAIL 5: the name was not added';
  end if;
end $$;
reset role;
do $$
declare
  mum bigint := (select id from t where name = 'Adaeze Okafor');
  fam public.families;
begin
  if (select full_name from public.patients where id = (select id from t where name = 'Twin Boy')) <> 'Chidi Emeka Okafor' then
    raise exception 'FAIL 5: the file is not "Chidi Emeka Okafor"';
  end if;
  select f.* into fam from public.families f join public.patients p on p.family_id = f.id where p.id = mum;
  if fam.id is null or fam.kind <> 'antenatal' or fam.name <> 'Okafor' or fam.phone <> '08030009201'
     or fam.address <> '4 Made Up Street' then
    raise exception 'FAIL 5: the mother is not in an antenatal family named Okafor with her phone and address';
  end if;
  if (select count(*) from public.patients where family_id = fam.id) <> 3 then
    raise exception 'FAIL 5: the mother and both twins are not in the family';
  end if;
  if not exists (select 1 from public.activity_log where table_name = 'families' and record_id = fam.id::text)
     or not exists (select 1 from public.activity_log where table_name = 'patients' and action = 'update'
                    and record_id = (select id from t where name = 'Twin Boy')::text and changed_fields = array['full_name']) then
    raise exception 'FAIL 5: the family or the name change was not logged';
  end if;
end $$;
\echo 'PASS 5: the name is added, the antenatal family is made with the mother and her babies, and logged'


-- ===== 6. A second tap changes nothing =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
do $$
begin
  if public.add_baby_name((select id from t where name = 'Twin Boy'), 'Other', 'Name') <> 'already_named' then
    raise exception 'FAIL 6: a second tap did not answer already_named';
  end if;
  if public.baby_name_start((select id from t where name = 'Twin Boy')) is not null then
    raise exception 'FAIL 6: Add name is still offered after the name was added';
  end if;
end $$;
reset role;
do $$
begin
  if (select full_name from public.patients where id = (select id from t where name = 'Twin Boy')) <> 'Chidi Emeka Okafor' then
    raise exception 'FAIL 6: a second tap renamed the baby';
  end if;
end $$;
\echo 'PASS 6: a second tap changes nothing'


-- ===== 7. The other twin, named by the Front Desk, joins the same family =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000922"}', true);
set local role authenticated;
select public.add_baby_name((select id from t where name = 'Twin Girl'), 'Ngozi', 'Okafor');
reset role;
do $$
begin
  if (select count(*) from public.families where kind = 'antenatal') <> 1 then
    raise exception 'FAIL 7: a second family was made';
  end if;
  if (select family_id from public.patients where id = (select id from t where name = 'Twin Girl'))
     is distinct from (select family_id from public.patients where id = (select id from t where name = 'Adaeze Okafor')) then
    raise exception 'FAIL 7: the second twin is not in the mother''s family';
  end if;
end $$;
\echo 'PASS 7: the other twin joins the same family, by the Front Desk'


-- ===== 8. A mother already in a family keeps it =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
select public.add_baby_name((select id from t where name = 'Funmi Baby'), 'Tolu', 'Bello');
reset role;
do $$
begin
  if (select family_id from public.patients where id = (select id from t where name = 'Funmi Baby'))
     is distinct from (select id from t where name = 'Bello family') then
    raise exception 'FAIL 8: the baby is not in the mother''s own family';
  end if;
  if (select count(*) from public.families) <> 2 then
    raise exception 'FAIL 8: a new family was made for a mother who has one';
  end if;
end $$;
\echo 'PASS 8: a mother already in a family keeps it'


-- ===== 9. A file that is not a baby born here is never renamed =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000921"}', true);
set local role authenticated;
do $$
begin
  if public.add_baby_name((select id from t where name = 'Baby of Somebody Typed'), 'Kola', 'Typed') <> 'not_a_baby' then
    raise exception 'FAIL 9: a file typed by hand as "Baby of" was renamed';
  end if;
  if public.add_baby_name((select id from t where name = 'Adaeze Okafor'), 'Kola', 'Typed') <> 'not_a_baby' then
    raise exception 'FAIL 9: the mother''s file was renamed';
  end if;
end $$;
reset role;
\echo 'PASS 9: only a baby born here is renamed'

rollback;
