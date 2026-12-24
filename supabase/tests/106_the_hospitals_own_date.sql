-- =============================================================================
-- 106_the_hospitals_own_date.sql: tests for the_hospitals_own_date (request 366).
--
-- What this proves:
--   1. Nothing in the database uses its own date, which is 1 hour behind
--      Nigeria: no rule, no default, no function, no view, no access rule.
--      The hour itself cannot be waited for, so this looks at the words.
--   2. All 9 rules are there, checked against what was saved, on Nigeria's date.
--   3. Today is taken and tomorrow refused, for a person and an announcement.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000106' || n)::uuid, 't106-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001061', 'T106 Desk',   't106-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001062', 'T106 Admin',  't106-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001063', 'T106 Doctor', 't106-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001064', 'T106 Other',  't106-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001065', 'T106 Nurse',  't106-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000106_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000106_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000106' || n || '"}', true);
  set local role authenticated;
end $$;
-- True when this person is refused.
create function pg_temp.refused(n int, what text) returns boolean language plpgsql as $$
begin
  perform pg_temp.be(n);
  begin
    execute what;
  exception when insufficient_privilege or invalid_parameter_value then
    reset role;
    return true;
  end;
  reset role;
  return false;
end $$;
create function pg_temp.bill(words text) returns bigint language sql security definer as
$$ select id from public.bills where note = words $$;
create function pg_temp.pat(words text) returns bigint language sql security definer as
$$ select id from public.patients where full_name = words $$;

insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T106 One', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001061');


-- ===== 1. The words =====
do $$
declare found text;
begin
  select string_agg(place, ', ') into found from (
    select conrelid::regclass || ' ' || conname as place, pg_get_constraintdef(oid) as words
    from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace
    union all
    select adrelid::regclass || ' default', pg_get_expr(adbin, adrelid) from pg_attrdef
    join pg_class on pg_class.oid = adrelid where relnamespace = 'public'::regnamespace
    union all
    select oid::regprocedure::text, pg_get_functiondef(oid) from pg_proc
    where prokind = 'f' and pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    union all
    select viewname, definition from pg_views where schemaname in ('public', 'private')
    union all
    select policyname, coalesce(qual, '') || coalesce(with_check, '') from pg_policies
    where schemaname = 'public'
  ) everything
  where words ~* 'current_date|now\(\)::date|current_timestamp::date';
  if found is not null then
    raise exception 'FAIL 1: these use the database''s own date, not Nigeria''s: %', found;
  end if;
end $$;
\echo 'PASS 1: nothing uses the database''s own date'


-- ===== 2. The 9 rules =====
do $$
declare
  rule text;
begin
  foreach rule in array array[
    'patients_date_of_birth_check',
    'patients_first_registered_on_check',
    'medical_profiles_last_menstrual_period_check',
    'antenatal_visits_visit_on_check',
    'antenatal_tests_tested_on_check',
    'previous_pregnancies_born_on_check',
    'operation_consents_consented_on_check',
    'operation_consents_witnessed_on_check',
    'media_consents_consented_on_check'
  ] loop
    if not exists (
      select 1 from pg_constraint where conname = rule and convalidated
        and pg_get_constraintdef(oid) ~ '<= \(\(?now\(\) AT TIME ZONE ''Africa/Lagos'
    ) then
      raise exception 'FAIL 2: % is missing, or not on Nigeria''s date', rule;
    end if;
  end loop;
end $$;
\echo 'PASS 2: the 9 rules are there, on Nigeria''s date'


-- ===== 3. Today, and not tomorrow =====
do $$
declare
  today constant date := (now() at time zone 'Africa/Lagos')::date;
  sent bigint;
begin
  insert into public.patients (full_name, date_of_birth, first_registered_on, sex, created_by)
  values ('T106 Newborn', today, today, 'female', '00000000-0000-0000-0000-000000001061');
  begin
    insert into public.patients (full_name, date_of_birth, sex, created_by)
    values ('T106 Tomorrow', today + 1, 'female', '00000000-0000-0000-0000-000000001061');
    raise exception 'FAIL 3: somebody born tomorrow was saved';
  exception when check_violation then null;
  end;
  begin
    update public.patients set first_registered_on = '1949-12-31' where full_name = 'T106 Newborn';
    raise exception 'FAIL 3: a card from before 1950 was saved';
  exception when check_violation then null;
  end;

  update public.staff set can_announce = true where id = '00000000-0000-0000-0000-000000001062';
  perform pg_temp.be(2);
  sent := public.send_announcement('T106 no date', null, gen_random_uuid());
  perform public.send_announcement('T106 today', today, gen_random_uuid());
  perform public.send_announcement('T106 last day', today + 90, gen_random_uuid());
  reset role;
  if (select show_until from public.announcements where id = sent) <> today + 7 then
    raise exception 'FAIL 3: an announcement does not show for 7 days';
  end if;
  if not pg_temp.refused(2, format('select public.send_announcement(''T106 a'', %L, gen_random_uuid())', today - 1))
     or not pg_temp.refused(2, format('select public.send_announcement(''T106 b'', %L, gen_random_uuid())', today + 91)) then
    raise exception 'FAIL 3: an announcement for a day outside the 90 was sent';
  end if;
end $$;
\echo 'PASS 3: today is taken, tomorrow is refused'

rollback;
