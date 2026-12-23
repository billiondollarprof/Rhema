-- =============================================================================
-- 105_nothing_sent_without_a_price.sql: tests for nothing_sent_without_a_price
-- (request 365, 2026-12-23).
--
-- What this proves:
--   1. A prescription with a drug that has no price is refused, and nothing of
--      it is kept.
--   2. A doctor's lab request needs a price for every test, on both ways in.
--   3. A nurse, who cannot set prices, still asks for tests.
--   4. The Front Desk takes the doctor's price, and no other.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000105' || n)::uuid, 't105-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001051', 'T105 Desk',   't105-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001052', 'T105 Admin',  't105-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001053', 'T105 Doctor', 't105-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001054', 'T105 Other',  't105-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001055', 'T105 Nurse',  't105-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000105_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000105_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000105' || n || '"}', true);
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
values ('T105 One', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001051');


-- ===== 1. A prescription =====
do $$
begin
  if not pg_temp.refused(3, 'select public.prescribe(pg_temp.pat(''T105 One''), ''[{"drug": "T105 A", "price": 500}, {"drug": "T105 B"}]'', ''T105'', ''front_desk'')')
     or not pg_temp.refused(3, 'select public.prescribe(pg_temp.pat(''T105 One''), ''[{"drug": "T105 A", "price": ""}]'', ''T105'', ''front_desk'')')
     or not pg_temp.refused(3, 'select public.prescribe(pg_temp.pat(''T105 One''), ''[{"drug": "T105 A", "price": null}]'', ''T105'', ''pharmacy'')')
     or not pg_temp.refused(3, 'select public.prescribe(pg_temp.pat(''T105 One''), ''[{"drug": "T105 A", "price": 100000000}]'', ''T105'', ''front_desk'')') then
    raise exception 'FAIL 1: a drug went without a price';
  end if;
  if exists (select 1 from public.prescriptions where note = 'T105') then
    raise exception 'FAIL 1: part of a refused prescription was kept';
  end if;
  perform pg_temp.be(3);
  if public.prescribe(pg_temp.pat('T105 One'), '[{"drug": "T105 A", "price": 500}, {"drug": "T105 B", "price": 700}]', 'T105', 'front_desk') <> 'sent' then
    raise exception 'FAIL 1: a priced prescription was refused';
  end if;
  reset role;
end $$;
\echo 'PASS 1: a prescription goes only with a price for every drug'


-- ===== 2 and 3. A lab request =====
do $$
begin
  if not pg_temp.refused(3, 'select public.request_lab(pg_temp.pat(''T105 One''), array[''T105 X'', ''T105 Y''], ''T105 lab'', ''both'', ''{"T105 X": 100}'')')
     or not pg_temp.refused(3, 'select public.request_lab(pg_temp.pat(''T105 One''), array[''T105 X''], ''T105 lab'', ''both'', null)')
     or not pg_temp.refused(3, 'select public.request_lab(pg_temp.pat(''T105 One''), array[''T105 X''], ''T105 lab'', ''both'')') then
    raise exception 'FAIL 2: a doctor''s test went without a price';
  end if;
  perform pg_temp.be(3);
  if public.request_lab(pg_temp.pat('T105 One'), array['T105 X ', 'T105 Y'], 'T105 lab', 'both', '{"T105 X": 100, " T105 Y": 200}') <> 'sent' then
    raise exception 'FAIL 2: a priced request was refused';
  end if;
  reset role;
  perform pg_temp.be(5);
  if public.request_lab(pg_temp.pat('T105 One'), array['T105 X'], 'T105 nurse 1', 'both', null) <> 'sent'
     or public.request_lab(pg_temp.pat('T105 One'), array['T105 Y'], 'T105 nurse 2', 'both') <> 'sent' then
    raise exception 'FAIL 3: a nurse could not ask for a test';
  end if;
  reset role;
end $$;
\echo 'PASS 2: a doctor''s lab request goes only with a price for every test'
\echo 'PASS 3: a nurse still asks for tests without prices'


-- ===== 4. The Front Desk =====
do $$
declare rx bigint := (select id from public.prescriptions where note = 'T105');
begin
  perform pg_temp.be(1);
  if public.pay_prescription(rx, '[{"label": "a", "amount": 500}, {"label": "b", "amount": 600}]', 'cash') <> 'price_set'
     or public.pay_prescription(rx, '[{"label": "a", "amount": 500}, {"label": "b", "amount": 700}]', 'cash') <> 'paid' then
    raise exception 'FAIL 4: the doctor''s price was not what was taken';
  end if;
  reset role;
end $$;
\echo 'PASS 4: the Front Desk takes the doctor''s price and no other'

rollback;
