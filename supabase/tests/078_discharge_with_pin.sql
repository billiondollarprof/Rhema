-- =============================================================================
-- 078_discharge_with_pin.sql: tests for discharging with a PIN (request 260).
--
-- What this is: proves who may discharge (the Front Desk, a doctor, the matron,
-- the admin; nobody else), the money rules (the Front Desk needs a prepared bill
-- and nothing owed and never discharges on credit; others discharge when nothing
-- is owed, or on credit when asked), the PIN as the last step (none, wrong, and
-- locked after 5 wrong tries answer without discharging), the old one-argument
-- door only saying "pin_needed", and that the public cannot call it.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000781', 't078-doctor@test.rhema'),
  ('00000000-0000-0000-0000-000000000782', 't078-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000783', 't078-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000784', 't078-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000785', 't078-doctor2@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000781', 'T78 Doctor',  't078-doctor@test.rhema',  'doctor',     true),
  ('00000000-0000-0000-0000-000000000782', 'T78 Desk',    't078-desk@test.rhema',    'front_desk', false),
  ('00000000-0000-0000-0000-000000000783', 'T78 Nurse',   't078-nurse@test.rhema',   'nurse',      true),
  ('00000000-0000-0000-0000-000000000784', 'T78 Admin',   't078-admin@test.rhema',   'admin',      true),
  ('00000000-0000-0000-0000-000000000785', 'T78 Doctor 2', 't078-doctor2@test.rhema', 'doctor',    true);
update public.staff set can_admin = true where id = '00000000-0000-0000-0000-000000000784';

insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T78 Owing',  '1980-01-01', 'female', '00000000-0000-0000-0000-000000000782'),
  ('T78 Paid',   '1981-01-01', 'male',   '00000000-0000-0000-0000-000000000782'),
  ('T78 Desk',   '1982-01-01', 'male',   '00000000-0000-0000-0000-000000000782'),
  ('T78 Admin',  '1983-01-01', 'female', '00000000-0000-0000-0000-000000000782'),
  ('T78 Lock',   '1984-01-01', 'female', '00000000-0000-0000-0000-000000000782');
create temporary table t78 as
  select max(id) filter (where full_name = 'T78 Owing')  as owing,
         max(id) filter (where full_name = 'T78 Paid')   as paid,
         max(id) filter (where full_name = 'T78 Desk')   as desk_pt,
         max(id) filter (where full_name = 'T78 Admin')  as admin_pt,
         max(id) filter (where full_name = 'T78 Lock')   as lock_pt
  from public.patients where full_name like 'T78 %';
grant select on t78 to authenticated;

-- Everybody is admitted by the Front Desk, who also takes a 50,000 deposit.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000782"}', true);
set local role authenticated;
select private.admit_patient(owing), private.admit_patient(paid), private.admit_patient(desk_pt),
       private.admit_patient(admin_pt), private.admit_patient(lock_pt) from t78;
select public.take_payment(owing,   'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t78;
select public.take_payment(paid,    'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t78;
select public.take_payment(desk_pt, 'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t78;
select public.take_payment(admin_pt,'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t78;
select public.take_payment(lock_pt, 'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t78;
select public.set_my_pin('4821');
reset role;


-- ===== 1. The old one-argument door only says a PIN is needed =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000781"}', true);
set local role authenticated;
do $$
begin
  if public.discharge_patient((select owing from t78)) <> 'pin_needed' then
    raise exception 'FAIL 1: the old door still discharges';
  end if;
  if exists (select 1 from public.admissions where patient_id = (select owing from t78) and discharged_at is not null) then
    raise exception 'FAIL 1: the old door discharged somebody';
  end if;
end $$;
reset role;
\echo 'PASS 1: the one-argument door only answers pin_needed'


-- ===== 2. A nurse is refused; the public cannot call it =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000783"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.discharge_patient((select owing from t78), '4821', false);
    raise exception 'FAIL 2: a nurse discharged a patient';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.discharge_patient(bigint, text, boolean)', 'execute') then
    raise exception 'FAIL 2: the public can call discharge';
  end if;
end $$;
\echo 'PASS 2: a nurse is refused and the public has no door'


-- ===== 3. The Front Desk needs a prepared bill, and nothing owed =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000782"}', true);
set local role authenticated;
do $$
begin
  if public.discharge_patient((select desk_pt from t78), '4821', false) <> 'no_bill' then
    raise exception 'FAIL 3: the Front Desk discharged without a prepared bill';
  end if;
end $$;
reset role;
-- The doctor prepares the bills: Paid 20,000 (deposit covers it), Owing 80,000
-- (deposit 50,000, so 30,000 owed), Desk 20,000, Admin 20,000.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000781"}', true);
set local role authenticated;
select public.add_bill((select paid    from t78), '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 20000}]', 'T78 paid');
select public.add_bill((select owing   from t78), '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 80000}]', 'T78 owing');
select public.add_bill((select desk_pt from t78), '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 20000}]', 'T78 desk');
select public.add_bill((select admin_pt from t78), '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 20000}]', 'T78 admin');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000782"}', true);
set local role authenticated;
do $$
begin
  -- Owing: refused by the Front Desk, even asking for credit.
  if public.discharge_patient((select owing from t78), '4821', false) <> 'owes'
     or public.discharge_patient((select owing from t78), '4821', true) <> 'owes' then
    raise exception 'FAIL 3: the Front Desk discharged somebody who owes, or on credit';
  end if;
end $$;
reset role;
\echo 'PASS 3: the Front Desk is refused without a bill, and when money is owed (credit too)'


-- ===== 4. The PIN is the last step: wrong, then right =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000782"}', true);
set local role authenticated;
do $$
declare discharged_at_now timestamptz;
begin
  if public.discharge_patient((select desk_pt from t78), '0000', false) <> 'wrong_pin' then
    raise exception 'FAIL 4: a wrong PIN was not refused';
  end if;
  if exists (select 1 from public.admissions where patient_id = (select desk_pt from t78) and discharged_at is not null) then
    raise exception 'FAIL 4: a wrong PIN still discharged';
  end if;
  if public.discharge_patient((select desk_pt from t78), '4821', false) <> 'discharged' then
    raise exception 'FAIL 4: the Front Desk could not discharge a paid patient with a prepared bill';
  end if;
  if public.discharge_patient((select desk_pt from t78), '4821', false) <> 'not_admitted' then
    raise exception 'FAIL 4: a second tap was not answered not_admitted';
  end if;
end $$;
reset role;
\echo 'PASS 4: a wrong PIN discharges nobody; the right one lets the Front Desk discharge once'


-- ===== 5. No PIN yet; then the doctor discharges on credit =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000781"}', true);
set local role authenticated;
do $$
begin
  if public.discharge_patient((select owing from t78), '4821', true) <> 'no_pin' then
    raise exception 'FAIL 5: a person with no PIN was not told no_pin';
  end if;
  perform public.set_my_pin('4821');
  if public.discharge_patient((select owing from t78), '4821', false) <> 'owes' then
    raise exception 'FAIL 5: a doctor discharged somebody who owes without asking for credit';
  end if;
  if public.discharge_patient((select owing from t78), '4821', true) <> 'discharged' then
    raise exception 'FAIL 5: the doctor could not discharge on credit';
  end if;
  if public.discharge_patient((select paid from t78), '4821', false) <> 'discharged' then
    raise exception 'FAIL 5: the doctor could not discharge a paid patient';
  end if;
end $$;
reset role;
do $$
begin
  if (select status from public.bills where note = 'T78 owing') <> 'awaiting_payment' then
    raise exception 'FAIL 5: a credit discharge settled a bill that is still owed';
  end if;
  if (select status from public.bills where note = 'T78 paid') <> 'paid' then
    raise exception 'FAIL 5: a paid discharge left its bill open';
  end if;
  if (select discharged_by from public.admissions where patient_id = (select owing from t78) and discharged_at is not null)
     <> '00000000-0000-0000-0000-000000000781' then
    raise exception 'FAIL 5: the discharge does not carry the doctor''s name';
  end if;
end $$;
\echo 'PASS 5: no PIN, then owes, then credit works; the bill stays owed; the name is kept'


-- ===== 6. The admin discharges =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000784"}', true);
set local role authenticated;
do $$
begin
  perform public.set_my_pin('4821');
  if public.discharge_patient((select admin_pt from t78), '4821', false) <> 'discharged' then
    raise exception 'FAIL 6: the admin could not discharge';
  end if;
end $$;
reset role;
\echo 'PASS 6: the admin discharges with their PIN'


-- ===== 7. Five wrong tries lock the PIN, and the right one no longer works =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000785"}', true);
set local role authenticated;
do $$
declare answer text;
begin
  perform public.set_my_pin('4821');
  for i in 1..4 loop
    if public.discharge_patient((select lock_pt from t78), '1111', false) <> 'wrong_pin' then
      raise exception 'FAIL 7: try % was not wrong_pin', i;
    end if;
  end loop;
  if public.discharge_patient((select lock_pt from t78), '1111', false) <> 'locked' then
    raise exception 'FAIL 7: the fifth wrong try did not lock';
  end if;
  if public.discharge_patient((select lock_pt from t78), '4821', false) <> 'locked' then
    raise exception 'FAIL 7: a locked PIN still worked';
  end if;
  if exists (select 1 from public.admissions where patient_id = (select lock_pt from t78) and discharged_at is not null) then
    raise exception 'FAIL 7: a locked PIN discharged';
  end if;
end $$;
reset role;
\echo 'PASS 7: five wrong tries lock the PIN and nobody is discharged'

rollback;
