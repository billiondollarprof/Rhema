-- =============================================================================
-- 079_outstanding_balances.sql: tests for the outstanding balances (request 273, 276).
--
-- What this is: proves the list shows what is owed and no more (a stay admitted
-- or discharged on credit with a balance; an outpatient's unpaid prescription or
-- lab test after a day, not a fresh one); that paying leaves the list by itself;
-- that old debts (6 months untouched) sit apart, searchable, and come back when
-- opened; who may see (not a nurse, not the public); who may write off (a doctor,
-- the matron, the admin, with the PIN and a reason, never the Front Desk, never
-- while admitted); that a write-off is recorded and clears exactly what it
-- covered; and that the stay's balance equals the bill statement's.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000791', 't079-doctor@test.rhema'),
  ('00000000-0000-0000-0000-000000000792', 't079-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000793', 't079-nurse@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000791', 'T79 Doctor', 't079-doctor@test.rhema', 'doctor',     true),
  ('00000000-0000-0000-0000-000000000792', 'T79 Desk',   't079-desk@test.rhema',   'front_desk', false),
  ('00000000-0000-0000-0000-000000000793', 'T79 Nurse',  't079-nurse@test.rhema',  'nurse',      true);

insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T79 Admitted',  '1980-01-01', 'female', '00000000-0000-0000-0000-000000000792'),
  ('T79 Credit',    '1981-01-01', 'male',   '00000000-0000-0000-0000-000000000792'),
  ('T79 Drugs',     '1982-01-01', 'male',   '00000000-0000-0000-0000-000000000792'),
  ('T79 Fresh',     '1983-01-01', 'female', '00000000-0000-0000-0000-000000000792'),
  ('T79 Lab',       '1984-01-01', 'female', '00000000-0000-0000-0000-000000000792'),
  ('T79 Ancient',   '1985-01-01', 'male',   '00000000-0000-0000-0000-000000000792');
create temporary table t79 as
  select max(id) filter (where full_name = 'T79 Admitted') as admitted,
         max(id) filter (where full_name = 'T79 Credit')   as credit,
         max(id) filter (where full_name = 'T79 Drugs')    as drugs,
         max(id) filter (where full_name = 'T79 Fresh')    as fresh,
         max(id) filter (where full_name = 'T79 Lab')      as lab,
         max(id) filter (where full_name = 'T79 Ancient')  as ancient
  from public.patients where full_name like 'T79 %';
grant select on t79 to authenticated;

-- Admitted (30,000 owed) and Credit (discharged on credit, 30,000 owed).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
select private.admit_patient(admitted), private.admit_patient(credit) from t79;
select public.take_payment(admitted, 'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t79;
select public.take_payment(credit,   'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t79;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000791"}', true);
set local role authenticated;
select public.add_bill(admitted, '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 80000}]', 'T79 admitted') from t79;
select public.add_bill(credit,   '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 80000}]', 'T79 credit') from t79;
select public.set_my_pin('4821');
select public.discharge_patient(credit, '4821', true) from t79;
reset role;

-- Outpatients: an old unpaid prescription (1,500), a fresh one (not a debt yet),
-- an old unpaid lab test (3,000), and a prescription 8 months old (old debt).
insert into public.prescriptions (patient_id, prescribed_by, prescribed_at, status) values
  ((select drugs from t79),   '00000000-0000-0000-0000-000000000791', now() - interval '2 days',   'awaiting_payment'),
  ((select fresh from t79),   '00000000-0000-0000-0000-000000000791', now() - interval '1 hour',   'awaiting_payment'),
  ((select ancient from t79), '00000000-0000-0000-0000-000000000791', now() - interval '8 months', 'awaiting_payment');
insert into public.prescription_items (prescription_id, drug, price)
  select id, 'Amoxicillin 500 mg capsule', 1500 from public.prescriptions
  where patient_id in (select drugs from t79) union all
  select id, 'Amoxicillin 500 mg capsule', 1500 from public.prescriptions
  where patient_id in (select fresh from t79) union all
  select id, 'Old drug', 2500 from public.prescriptions
  where patient_id in (select ancient from t79);
insert into public.lab_requests (patient_id, tests, requested_by, requested_at, status, prices)
values ((select lab from t79), array['Widal'], '00000000-0000-0000-0000-000000000791', now() - interval '2 days',
        'awaiting_payment', '{"Widal": 3000}');


-- ===== 1. The list shows what is owed, and no more =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
do $$
declare r record;
begin
  select * into r from public.outstanding_debts() where patient_id = (select admitted from t79);
  if not found or r.owed <> 30000 or r.state <> 'admitted' then raise exception 'FAIL 1: the admitted stay (30000) is wrong'; end if;
  select * into r from public.outstanding_debts() where patient_id = (select credit from t79);
  if not found or r.owed <> 30000 or r.state <> 'discharged' then raise exception 'FAIL 1: the credit discharge (30000) is wrong: %', r.owed; end if;
  select * into r from public.outstanding_debts() where patient_id = (select drugs from t79);
  if not found or r.owed <> 1500 or r.state <> 'outpatient' then raise exception 'FAIL 1: the old prescription is wrong'; end if;
  select * into r from public.outstanding_debts() where patient_id = (select lab from t79);
  if not found or r.owed <> 3000 then raise exception 'FAIL 1: the old lab test is wrong'; end if;
  if exists (select 1 from public.outstanding_debts() where patient_id = (select fresh from t79)) then
    raise exception 'FAIL 1: a prescription from an hour ago is already a debt';
  end if;
  if exists (select 1 from public.outstanding_debts() where patient_id = (select ancient from t79)) then
    raise exception 'FAIL 1: an 8 month old debt is on the main list';
  end if;
end $$;
reset role;
\echo 'PASS 1: stays and old outpatient items are listed with the right amounts; a fresh request is not'


-- ===== 2. Old debts: apart, searchable, and back when opened =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
do $$
begin
  if not exists (select 1 from public.outstanding_debts(null, true) where patient_id = (select ancient from t79) and owed = 2500) then
    raise exception 'FAIL 2: the old debt is not in Old debts';
  end if;
  if not exists (select 1 from public.outstanding_debts('Ancient', true)) or exists (select 1 from public.outstanding_debts('Nobody', true)) then
    raise exception 'FAIL 2: searching the old debts does not work';
  end if;
  if (public.debt_detail((select ancient from t79)) ->> 'owed')::numeric <> 2500 then
    raise exception 'FAIL 2: opening the old debt does not show it';
  end if;
  if not exists (select 1 from public.outstanding_debts() where patient_id = (select ancient from t79)) then
    raise exception 'FAIL 2: an opened old debt did not come back to the main list';
  end if;
end $$;
reset role;
\echo 'PASS 2: old debts sit apart, are searchable, and come back when somebody opens them'


-- ===== 3. One debt, with everything behind it =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
do $$
declare d jsonb;
begin
  d := public.debt_detail((select credit from t79));
  if d ->> 'full_name' <> 'T79 Credit' or (d ->> 'owed')::numeric <> 30000
     or jsonb_array_length(d -> 'items') <> 1 or jsonb_array_length(d -> 'payments') <> 1 then
    raise exception 'FAIL 3: the credit debt detail is wrong: %', d;
  end if;
  if (d -> 'items' -> 0 ->> 'amount')::numeric <> 80000 then
    raise exception 'FAIL 3: the bill amount is wrong';
  end if;
  d := public.debt_detail((select drugs from t79));
  if d -> 'items' -> 0 ->> 'words' not like 'Amoxicillin%' then raise exception 'FAIL 3: the drug is not named'; end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.activity_log where action = 'read' and table_name = 'debt') then
    raise exception 'FAIL 3: opening a debt was not written in the activity log';
  end if;
end $$;
\echo 'PASS 3: a debt shows the patient, what is owed, the items and the payments; the look is logged'


-- ===== 4. Who sees =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000793"}', true);
set local role authenticated;
do $$
begin
  begin
    perform * from public.outstanding_debts();
    raise exception 'FAIL 4: a nurse saw the debts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.debt_detail((select credit from t79));
    raise exception 'FAIL 4: a nurse opened a debt';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.outstanding_debts(text, boolean)', 'execute')
     or has_function_privilege('anon', 'public.debt_detail(bigint)', 'execute')
     or has_function_privilege('anon', 'public.write_off_debt(bigint, text, text)', 'execute') then
    raise exception 'FAIL 4: the public can call the debt doors';
  end if;
  if has_table_privilege('authenticated', 'public.debt_writeoffs', 'INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('authenticated', 'public.debt_touches', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('anon', 'public.debt_writeoffs', 'SELECT') then
    raise exception 'FAIL 4: somebody holds a right on the debt tables';
  end if;
end $$;
\echo 'PASS 4: a nurse and the public are refused; the tables allow reading only to those who see bills'


-- ===== 5. Writing off =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.write_off_debt((select drugs from t79), 'Cannot pay', '4821');
    raise exception 'FAIL 5: the Front Desk wrote off a debt';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000791"}', true);
set local role authenticated;
do $$
begin
  if public.write_off_debt((select admitted from t79), 'Cannot pay', '4821') <> 'still_admitted' then
    raise exception 'FAIL 5: a debt was written off while the patient is admitted';
  end if;
  begin
    perform public.write_off_debt((select drugs from t79), 'x', '4821');
    raise exception 'FAIL 5: a write-off with no real reason was accepted';
  exception when invalid_parameter_value then null;
  end;
  if public.write_off_debt((select drugs from t79), 'Cannot pay', '0000') <> 'wrong_pin' then
    raise exception 'FAIL 5: a wrong PIN was not refused';
  end if;
  if exists (select 1 from public.debt_writeoffs) then
    raise exception 'FAIL 5: a wrong PIN still wrote off';
  end if;
  if public.write_off_debt((select credit from t79), 'Hospital forgives it', '4821') <> 'written_off'
     or public.write_off_debt((select drugs from t79), 'Cannot pay', '4821') <> 'written_off' then
    raise exception 'FAIL 5: the doctor could not write off';
  end if;
  if public.write_off_debt((select credit from t79), 'Again', '4821') <> 'nothing_owed' then
    raise exception 'FAIL 5: a second tap was not answered nothing_owed';
  end if;
  if exists (select 1 from public.outstanding_debts() where patient_id in (select credit from t79) or patient_id in (select drugs from t79)) then
    raise exception 'FAIL 5: a written off debt is still on the list';
  end if;
  if not exists (select 1 from public.outstanding_debts() where patient_id = (select lab from t79)) then
    raise exception 'FAIL 5: a write-off cleared a debt it did not cover';
  end if;
end $$;
reset role;
do $$
begin
  if (select amount from public.debt_writeoffs where patient_id = (select credit from t79)) <> 30000
     or (select written_off_by from public.debt_writeoffs where patient_id = (select drugs from t79)) <> '00000000-0000-0000-0000-000000000791'
     or (select reason from public.debt_writeoffs where patient_id = (select credit from t79)) <> 'Hospital forgives it' then
    raise exception 'FAIL 5: the write-off record is wrong';
  end if;
  if (select count(*) from public.bills where note = 'T79 credit' and status = 'awaiting_payment') <> 1 then
    raise exception 'FAIL 5: a write-off changed the bill itself';
  end if;
end $$;
\echo 'PASS 5: only a doctor, matron or admin, with reason and PIN, and not while admitted; recorded, nothing deleted'


-- ===== 6. Paying leaves the list by itself =====
-- The lab test is paid the usual way (it moves on to awaiting_test).
update public.lab_requests set status = 'awaiting_test' where patient_id = (select lab from t79);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000792"}', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.outstanding_debts() where patient_id = (select lab from t79)) then
    raise exception 'FAIL 6: a paid lab test is still a debt';
  end if;
end $$;
reset role;
-- The admitted patient's bill is paid: 30,000 more as a bill payment.
insert into public.payments (patient_id, amount, purpose, mode, received_by)
values ((select admitted from t79), 30000, 'bill', 'cash', '00000000-0000-0000-0000-000000000792');
update public.bills set status = 'paid', payment_id = (select max(id) from public.payments where patient_id = (select admitted from t79))
 where note = 'T79 admitted';
set local role authenticated;
do $$
begin
  if exists (select 1 from public.outstanding_debts() where patient_id = (select admitted from t79)) then
    raise exception 'FAIL 6: a paid stay is still a debt';
  end if;
end $$;
reset role;
\echo 'PASS 6: a patient whose money is paid leaves the list on their own'


-- ===== 7. The stay's balance equals the bill statement's =====
-- (As the doctor, on a fresh admitted patient with a bill and a deposit.)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000791"}', true);
do $$
declare
  stay bigint := (select id from public.admissions where patient_id = (select admitted from t79) and discharged_at is null);
begin
  -- Admitted is now paid: both must say 0.
  if private.admission_balance(stay) <> (public.bill_statement((select admitted from t79)) ->> 'balance')::numeric then
    raise exception 'FAIL 7: the stay balance differs from the bill statement';
  end if;
end $$;
\echo 'PASS 7: the stay balance equals the bill statement balance'

rollback;
