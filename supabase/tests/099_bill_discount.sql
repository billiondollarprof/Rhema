-- =============================================================================
-- 099_bill_discount.sql: tests for bill_discount (request 356).
--
-- What this proves:
--   1. Nobody holds rights they should not have (no direct write, the helper
--      is closed).
--   2. The bill's maker gives a discount; not another doctor, not an admin
--      (request 372), not the Front Desk.
--   3. The discount must be above 0 and below the total; negative and equal
--      are refused. Clearing it (0 or empty) puts the full amount back.
--   4. The stay's statement, the stay's balance and the debts list all use
--      the lines less the discount; the lines themselves do not change.
--   5. A paid bill cannot be changed; the change is in the activity log.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000991', 't099-doctor@test.rhema'),
  ('00000000-0000-0000-0000-000000000992', 't099-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000993', 't099-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000994', 't099-other@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000991', 'T99 Doctor', 't099-doctor@test.rhema', 'doctor',     true),
  ('00000000-0000-0000-0000-000000000992', 'T99 Desk',   't099-desk@test.rhema',   'front_desk', false),
  ('00000000-0000-0000-0000-000000000993', 'T99 Admin',  't099-admin@test.rhema',  'admin',      true),
  ('00000000-0000-0000-0000-000000000994', 'T99 Other',  't099-other@test.rhema',  'doctor',     true);

insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T99 Stay',  '1980-01-01', 'female', '00000000-0000-0000-0000-000000000992'),
  ('T99 Out',   '1981-01-01', 'male',   '00000000-0000-0000-0000-000000000992');
create temporary table t99 as
  select max(id) filter (where full_name = 'T99 Stay') as stay,
         max(id) filter (where full_name = 'T99 Out')  as outp
  from public.patients where full_name like 'T99 %';
grant select on t99 to authenticated;

-- The stay: a 50,000 deposit, then an 80,000 bill.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
select private.admit_patient(stay) from t99;
select public.take_payment(stay, 'deposit', '[{"label": "Deposit", "amount": 50000}]', 'cash') from t99;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.add_bill(stay, '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 80000}]', 'T99 stay') from t99;
select public.add_bill(outp, '[{"kind": "procedure", "item": "Dressing", "amount": 6000}]', 'T99 out') from t99;
reset role;
create temporary table b99 as
  select max(id) filter (where patient_id = (select stay from t99)) as stay_bill,
         max(id) filter (where patient_id = (select outp from t99)) as out_bill
  from public.bills where note like 'T99 %';
grant select on b99 to authenticated;


-- ===== 1. Nobody holds rights they should not have =====
do $$
begin
  if has_table_privilege('authenticated', 'public.bills', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: signed in users write bills directly';
  end if;
  if has_function_privilege('authenticated', 'private.bill_total(bigint)', 'EXECUTE') then
    raise exception 'FAIL 1: signed in users call bill_total directly';
  end if;
  if has_function_privilege('anon', 'public.set_bill_discount(bigint, numeric)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can give a discount';
  end if;
end $$;
\echo 'PASS 1: nobody holds rights they should not have'


-- ===== 2. Not another doctor, not an admin, not the Front Desk =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000994"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_bill_discount((select stay_bill from b99), 5000);
    raise exception 'FAIL 2: another doctor gave a discount';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000993"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_bill_discount((select stay_bill from b99), 5000);
    raise exception 'FAIL 2: an admin gave a discount';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.set_bill_discount((select stay_bill from b99), 5000);
    raise exception 'FAIL 2: the Front Desk gave a discount';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: another doctor, an admin and the Front Desk cannot give a discount'


-- ===== 3. Above 0, below the total; clearing puts the amount back =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
do $$
declare billid bigint := (select stay_bill from b99);
begin
  begin
    perform public.set_bill_discount(billid, 80000);
    raise exception 'FAIL 3: a discount equal to the total was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_bill_discount(billid, 90000);
    raise exception 'FAIL 3: a discount above the total was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.set_bill_discount(billid, -1);
    raise exception 'FAIL 3: a negative discount was accepted';
  exception when invalid_parameter_value then null;
  end;
  if public.set_bill_discount(billid, 5000) <> 'saved' then
    raise exception 'FAIL 3: the maker could not give 5000';
  end if;
  if (select discount from public.bills where id = billid) <> 5000
     or (select discount_by from public.bills where id = billid) <> '00000000-0000-0000-0000-000000000991' then
    raise exception 'FAIL 3: the discount or who gave it is not saved';
  end if;
  if (select sum(amount) from public.bill_lines where bill_id = billid) <> 80000 then
    raise exception 'FAIL 3: the discount changed the lines';
  end if;
end $$;
reset role;
\echo 'PASS 3: only above 0 and below the total, saved with who gave it, lines untouched'


-- ===== 4. Everything that adds up what is owed uses it =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
do $$
declare
  stay bigint := (select stay from t99);
begin
  -- 80,000 less 5,000 is 75,000; less the 50,000 deposit is 25,000.
  if (public.bill_statement(stay) ->> 'billed')::numeric <> 75000 then
    raise exception 'FAIL 4: the statement billed is not 75000: %', public.bill_statement(stay) ->> 'billed';
  end if;
  if (public.bill_statement(stay) ->> 'balance')::numeric <> 25000 then
    raise exception 'FAIL 4: the statement balance is not 25000';
  end if;
  if not exists (select 1 from public.outstanding_debts() where patient_id = stay and owed = 25000) then
    raise exception 'FAIL 4: the debts list does not show 25000';
  end if;
end $$;
reset role;
do $$
begin
  if private.admission_balance((select id from public.admissions where patient_id = (select stay from t99))) <> 25000 then
    raise exception 'FAIL 4: the stay balance is not 25000';
  end if;
end $$;

-- Clearing it, with 0, puts the full amount back; so does an empty one.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.set_bill_discount((select stay_bill from b99), 0);
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
do $$
begin
  if (public.bill_statement((select stay from t99)) ->> 'billed')::numeric <> 80000 then
    raise exception 'FAIL 4: clearing the discount did not bring back 80000';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.set_bill_discount((select stay_bill from b99), 5000);
select public.set_bill_discount((select stay_bill from b99), null);
do $$
begin
  if (select discount from public.bills where id = (select stay_bill from b99)) <> 0
     or (select discount_by from public.bills where id = (select stay_bill from b99)) is not null then
    raise exception 'FAIL 4: an empty discount did not clear it';
  end if;
end $$;
reset role;
\echo 'PASS 4: statement, stay balance and debts use the discount; clearing brings the full amount back'


-- ===== 5. A paid bill cannot be changed; the change is logged =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.set_bill_discount((select out_bill from b99), 1000);
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
select public.pay_bill((select out_bill from b99), '[{"label": "After the discount", "amount": 5000}]', 'cash');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
do $$
begin
  if public.set_bill_discount((select out_bill from b99), 3000) <> 'already_paid' then
    raise exception 'FAIL 5: a paid bill took a new discount';
  end if;
  if (select discount from public.bills where id = (select out_bill from b99)) <> 1000 then
    raise exception 'FAIL 5: a paid bill''s discount changed';
  end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.activity_log
                 where table_name = 'bills' and record_id = (select out_bill from b99)::text
                   and actor_id = '00000000-0000-0000-0000-000000000991') then
    raise exception 'FAIL 5: the discount is not in the activity log';
  end if;
end $$;
\echo 'PASS 5: a paid bill cannot be changed, and the discount is logged'


-- ===== 6. An outpatient's old unpaid bill is owed less the discount =====
insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T99 Debt', '1983-01-01', 'male', '00000000-0000-0000-0000-000000000992');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.add_bill((select id from public.patients where full_name = 'T99 Debt'),
  '[{"kind": "procedure", "item": "Suturing", "amount": 8000}]', 'T99 debt');
reset role;
-- Older than a day, so it counts as owed.
update public.bills set created_at = now() - interval '3 days' where note = 'T99 debt';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.set_bill_discount((select id from public.bills where note = 'T99 debt'), 2000);
do $$
begin
  if not exists (select 1 from public.outstanding_debts()
                 where patient_id = (select id from public.patients where full_name = 'T99 Debt') and owed = 6000) then
    raise exception 'FAIL 6: the old outpatient bill is not owed 6000 after a 2000 discount';
  end if;
end $$;
reset role;
reset role;
-- The stay's bill in the opened debt shows 75,000 once 5,000 is taken off it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000991"}', true);
set local role authenticated;
select public.set_bill_discount((select stay_bill from b99), 5000);
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000992"}', true);
set local role authenticated;
do $$
begin
  if not exists (select 1 from jsonb_array_elements(public.debt_detail((select stay from t99)) -> 'items') i
                 where i ->> 'kind' = 'bill' and (i ->> 'amount')::numeric = 75000) then
    raise exception 'FAIL 6: the stay''s bill in the opened debt is not 75000';
  end if;
end $$;
reset role;
\echo 'PASS 6: owed amounts use the discount, in the list and in the opened debt'

rollback;
