-- =============================================================================
-- 098_immunisation_switch.sql: tests for immunisation_switch (request 354).
--
-- What this proves:
--   1. Nobody holds rights they should not have on feature_switches.
--   2. Staff read the switches; nobody writes them directly; Immunisation
--      starts OFF.
--   3. Only an admin changes a switch; an unknown switch is refused; the
--      change is logged.
--   4. While off: vaccines cannot be recorded, removed or changed, and the
--      list of a baby's visits is empty.
--   5. While off: no vaccine reminder is worked out, even with the two
--      messages switched on. Switched on: the day-before reminder appears.
--      Other messages are not affected.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000981', 't098-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000982', 't098-admin@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000981', 'T98 Nurse', 't098-nurse@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000982', 'T98 Admin', 't098-admin@test.rhema', 'admin');


-- ===== 1. Nobody holds rights they should not have =====
do $$
begin
  if has_table_privilege('anon', 'public.feature_switches', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: the public has rights on feature_switches';
  end if;
  if has_table_privilege('authenticated', 'public.feature_switches', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: signed in users can write feature_switches directly';
  end if;
  if has_function_privilege('authenticated', 'private.feature_on(text)', 'EXECUTE') then
    raise exception 'FAIL 1: signed in users can call feature_on directly';
  end if;
  if has_function_privilege('anon', 'public.set_feature(text, boolean)', 'EXECUTE')
     and has_function_privilege('anon', 'private.set_feature(text, boolean)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can call set_feature';
  end if;
end $$;
\echo 'PASS 1: nobody holds rights they should not have'


-- ===== 2. Staff read it; nobody writes it directly; it starts off =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000981"}', true);
set local role authenticated;
do $$
begin
  if (select switched_on from public.feature_switches where key = 'immunisation') is distinct from false then
    raise exception 'FAIL 2: Immunisation does not start off, or staff cannot read it';
  end if;
  begin
    update public.feature_switches set switched_on = true where key = 'immunisation';
    raise exception 'FAIL 2: a nurse changed a switch directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: staff read the switch, nobody writes it directly, it starts off'


-- ===== 3. Only an admin changes it, and it is logged =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000981"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_feature('immunisation', true);
    raise exception 'FAIL 3: a nurse changed a switch';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000982"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_feature('no_such_switch', true);
    raise exception 'FAIL 3: an unknown switch was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_feature('immunisation', null);
    raise exception 'FAIL 3: a null answer was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.set_feature('immunisation', true);
  if not (select switched_on from public.feature_switches where key = 'immunisation') then
    raise exception 'FAIL 3: the admin could not switch it on';
  end if;
  perform public.set_feature('immunisation', false);
  if (select switched_on from public.feature_switches where key = 'immunisation') then
    raise exception 'FAIL 3: the admin could not switch it off';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.activity_log
      where table_name = 'feature_switches' and record_id = 'immunisation'
        and actor_id = '00000000-0000-0000-0000-000000000982') <> 2 then
    raise exception 'FAIL 3: the two changes are not in the activity log';
  end if;
end $$;
\echo 'PASS 3: only an admin changes it, and it is logged'


-- ===== 4. While off, the vaccine doors refuse =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000981"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.record_vaccines(1, 'birth', array['BCG'], (now() at time zone 'Africa/Lagos')::date);
    raise exception 'FAIL 4: a vaccine was recorded while off';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Immunisation is switched off' then raise; end if;
  end;
  begin
    perform public.void_vaccines(1, 'wrong baby');
    raise exception 'FAIL 4: a vaccine was removed while off';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Immunisation is switched off' then raise; end if;
  end;
  if exists (select 1 from public.vaccines_state(1)) then
    raise exception 'FAIL 4: the visits list is not empty while off';
  end if;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000982"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_vaccine_visit('birth', array['BCG']);
    raise exception 'FAIL 4: the admin changed a vaccine list while off';
  exception when invalid_parameter_value then
    if sqlerrm <> 'Immunisation is switched off' then raise; end if;
  end;
end $$;
reset role;
\echo 'PASS 4: while off, the vaccine doors refuse'


-- ===== 5. Reminders are worked out only while it is on =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000981"}', true);
create temporary table t (name text primary key, id bigint);
create temporary table d as select (now() at time zone 'Africa/Lagos')::date as today;

with made as (
  insert into public.patients (full_name, date_of_birth, sex, phone) values
    ('T98 Baby', (select today - 30 from d), 'female', '08030009801'),
    ('T98 Adult', '1980-01-02', 'male', '08030009802')
  returning id, full_name
)
insert into t select full_name, id from made;

-- A first vaccine recorded, so the baby is on the schedule (6 weeks is day 42).
insert into public.vaccinations (baby_id, visit_key, vaccines, given_on, recorded_by)
values ((select id from t where name = 'T98 Baby'), 'birth', array['BCG'],
        (select today - 30 from d), '00000000-0000-0000-0000-000000000981');

update public.message_kinds set switched_on = true
where key in ('vaccine_tomorrow', 'vaccine_missed', 'birthday');

-- Off: the day before the 6 week visit (day 41), nothing about the baby.
do $$
declare
  eve date := (select today - 30 + 41 from d);
begin
  if exists (select 1 from private.messages_due(eve)
             where patient_id = (select id from t where name = 'T98 Baby')
               and kind = 'vaccine_tomorrow') then
    raise exception 'FAIL 5: a vaccine reminder was worked out while off';
  end if;
end $$;

-- Other messages are not affected: a birthday still comes up while off.
do $$
begin
  if not exists (select 1 from private.messages_due('2027-01-02')
                 where patient_id = (select id from t where name = 'T98 Adult')
                   and kind = 'birthday') then
    raise exception 'FAIL 5: switching Immunisation off stopped another message';
  end if;
end $$;

-- On: the reminder appears.
update public.feature_switches set switched_on = true where key = 'immunisation';
do $$
declare
  eve date := (select today - 30 + 41 from d);
begin
  if not exists (select 1 from private.messages_due(eve)
                 where patient_id = (select id from t where name = 'T98 Baby')
                   and kind = 'vaccine_tomorrow') then
    raise exception 'FAIL 5: no vaccine reminder while on';
  end if;
end $$;
\echo 'PASS 5: reminders are worked out only while on, other messages unaffected'

rollback;
