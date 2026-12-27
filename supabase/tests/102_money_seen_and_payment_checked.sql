-- =============================================================================
-- 102_money_seen_and_payment_checked.sql: tests for request 363.
--
-- What this proves:
--   1. Nobody outside signed in staff can run the new functions.
--   2. Anybody with admin access sees money; seeing never lets them take it.
--   3. History: a nurse with admin access sees everybody's total; a plain
--      nurse is refused; the Front Desk still sees only their own.
--   4. A stay's bill, the debts list and one debt open for a nurse with admin
--      access, not for a plain nurse. Everybody who may discharge can read
--      the stay's bill (discharging needs it).
--   5. An outpatient's bill is paid only at the amount the screen was opened
--      with; when a discount changed it, nothing is recorded.
--   6. A stay: a discount on its OTHER bill, or a deposit, stops it too.
--   7. A stopped patient stays stopped on a number that had started again.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000102' || n)::uuid, 't102-' || n || '@test.rhema'
from generate_series(1, 8) as n;
insert into public.staff (id, full_name, email, role, can_admin, can_medical, is_active) values
  ('00000000-0000-0000-0000-000000001021', 'T102 Desk',        't102-1@test.rhema', 'front_desk', false, false, true),
  ('00000000-0000-0000-0000-000000001022', 'T102 Admin',       't102-2@test.rhema', 'admin',      true,  false, true),
  ('00000000-0000-0000-0000-000000001023', 'T102 Doctor',      't102-3@test.rhema', 'doctor',     false, true,  true),
  ('00000000-0000-0000-0000-000000001024', 'T102 Nurse admin', 't102-4@test.rhema', 'nurse',      true,  true,  true),
  ('00000000-0000-0000-0000-000000001025', 'T102 Nurse',       't102-5@test.rhema', 'nurse',      false, true,  true),
  ('00000000-0000-0000-0000-000000001026', 'T102 Lab admin',   't102-6@test.rhema', 'laboratory', true,  false, true),
  ('00000000-0000-0000-0000-000000001027', 'T102 Off admin',   't102-7@test.rhema', 'nurse',      true,  true,  false),
  ('00000000-0000-0000-0000-000000001028', 'T102 Desk two',    't102-8@test.rhema', 'front_desk', false, false, true);

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000102' || n || '"}', true);
  set local role authenticated;
end $$;
-- True when the database refuses this person ("42501").
create function pg_temp.refused(n int, ask text) returns boolean language plpgsql as $$
begin
  perform pg_temp.be(n);
  begin
    execute ask;
  exception when insufficient_privilege then
    reset role;
    return true;
  end;
  reset role;
  return false;
end $$;

insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T102 Stay', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001021'),
  ('T102 Out',  '1981-01-01', 'male',   '00000000-0000-0000-0000-000000001021');
create temporary table t102 as
  select max(id) filter (where full_name = 'T102 Stay') as stay,
         max(id) filter (where full_name = 'T102 Out')  as outp
  from public.patients where full_name like 'T102 %';
grant select on t102 to authenticated;

select pg_temp.be(1);
select private.admit_patient(stay) from t102;
select public.take_payment(stay, 'deposit', '[{"label": "Deposit", "amount": 5000}]', 'cash') from t102;
reset role;
select pg_temp.be(3);
select public.add_bill(stay, '[{"kind": "bed_regular", "item": "Bed space: Regular", "amount": 40000}]', 'T102 first') from t102;
select public.add_bill(outp, '[{"kind": "procedure", "item": "Dressing", "amount": 30000}, {"kind": "procedure", "item": "Other", "amount": 15000}]', 'T102 out') from t102;
reset role;
-- The stay's second bill, older than the double tap check.
insert into public.bills (patient_id, note, status, created_by, admission_id)
select patient_id, 'T102 second', 'awaiting_payment', created_by, admission_id from public.bills where note = 'T102 first';
insert into public.bill_lines (bill_id, kind, item, amount)
select id, 'procedure', 'Wound dressing', 20000 from public.bills where note = 'T102 second';
create temporary table b102 as
  select max(id) filter (where note = 'T102 first')  as first,
         max(id) filter (where note = 'T102 second') as second,
         max(id) filter (where note = 'T102 out')    as outp
  from public.bills where note like 'T102 %';
grant select on b102 to authenticated;


-- ===== 1. Nobody holds rights they should not have =====
do $$
begin
  if has_function_privilege('anon', 'private.sees_money()', 'EXECUTE')
     or has_function_privilege('anon', 'public.pay_bill_if_same(bigint, jsonb, public.payment_mode, numeric)', 'EXECUTE')
     or has_function_privilege('anon', 'private.pay_bill_if_same(bigint, jsonb, public.payment_mode, numeric)', 'EXECUTE')
     or has_function_privilege('anon', 'private.money_summary(timestamptz, timestamptz, boolean, uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'private.bill_statement(bigint)', 'EXECUTE')
     or has_function_privilege('anon', 'private.outstanding_debts(text, boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'private.debt_detail(bigint)', 'EXECUTE')
     or has_function_privilege('anon', 'private.add_patient_phone(bigint, text, boolean)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can run one of the functions';
  end if;
end $$;
\echo 'PASS 1: nobody holds rights they should not have'

-- ===== 2. Seeing is not taking =====
do $$
declare
  one record;
  sees boolean;
  takes boolean;
begin
  for one in select * from (values
      (1, true, true), (2, true, true), (3, false, false), (4, true, false),
      (5, false, false), (6, true, false), (7, false, false)) as want(n, sees, takes) loop
    perform pg_temp.be(one.n);
    sees := private.sees_money();
    takes := private.can_take_payment();
    reset role;
    if sees is distinct from one.sees then raise exception 'FAIL 2: person % sees money: %', one.n, sees; end if;
    if takes is distinct from one.takes then raise exception 'FAIL 2: person % takes payment: %', one.n, takes; end if;
  end loop;
end $$;
\echo 'PASS 2: admin access sees money, and still cannot take it'

-- ===== 3. The History totals =====
do $$
declare got jsonb;
begin
  perform pg_temp.be(4);
  got := public.money_summary(now() - interval '1 hour', now() + interval '1 hour', false, '00000000-0000-0000-0000-000000001021');
  reset role;
  if (got ->> 'total')::numeric <> 5000 then raise exception 'FAIL 3: a nurse with admin access sees %', got ->> 'total'; end if;
  -- Another Front Desk person asks for everybody, and gets only their own.
  perform pg_temp.be(8);
  got := public.money_summary(now() - interval '1 hour', now() + interval '1 hour', false, null);
  reset role;
  if (got ->> 'total')::numeric <> 0 then raise exception 'FAIL 3: the Front Desk sees another person''s money'; end if;
  if not pg_temp.refused(5, 'select public.money_summary(now() - interval ''1 hour'', now(), false, null)') then
    raise exception 'FAIL 3: a plain nurse sees the money';
  end if;
  if not pg_temp.refused(7, 'select public.money_summary(now() - interval ''1 hour'', now(), false, null)') then
    raise exception 'FAIL 3: a switched off person sees the money';
  end if;
end $$;
\echo 'PASS 3: History shows the totals to admin access, not to a plain nurse'

-- ===== 4. The stay's bill, the debts, and discharging =====
do $$
declare
  ask text;
  n int;
  may boolean;
begin
  foreach ask in array array[
    'select public.bill_statement((select stay from t102))',
    'select * from public.outstanding_debts(null, false)',
    'select public.debt_detail((select stay from t102))'] loop
    if pg_temp.refused(4, ask) or pg_temp.refused(6, ask) or pg_temp.refused(1, ask) or pg_temp.refused(3, ask) then
      raise exception 'FAIL 4: refused to somebody who should see it: %', ask;
    end if;
    if not pg_temp.refused(5, ask) then raise exception 'FAIL 4: a plain nurse got: %', ask; end if;
  end loop;
  for n in 1..7 loop
    perform pg_temp.be(n);
    may := private.can_discharge();
    reset role;
    if may and pg_temp.refused(n, 'select private.bill_statement((select stay from t102))') then
      raise exception 'FAIL 4: person % may discharge but cannot read the bill it needs', n;
    end if;
  end loop;
end $$;
\echo 'PASS 4: whoever may discharge can read the stay''s bill'

-- ===== 5. An outpatient's bill: the amount must be the same =====
do $$
declare
  one bigint := (select outp from b102);
  got text;
begin
  if not pg_temp.refused(4, 'select public.pay_bill_if_same((select outp from b102), ''[{"label": "x", "amount": 45000}]'', ''cash'', 45000)') then
    raise exception 'FAIL 5: a nurse with admin access took a payment';
  end if;
  -- Refused before anything is looked at, also when the amount is wrong.
  if not pg_temp.refused(4, 'select public.pay_bill_if_same((select outp from b102), ''[{"label": "x", "amount": 1}]'', ''cash'', 1)') then
    raise exception 'FAIL 5: a nurse with admin access got past the first check';
  end if;
  -- The Front Desk opened it at 45,000. Then the admin gave 5,000 off.
  perform pg_temp.be(2);
  perform private.set_bill_discount(one, 5000);
  reset role;
  perform pg_temp.be(1);
  got := public.pay_bill_if_same(one, '[{"label": "x", "amount": 45000}]', 'cash', 45000);
  if got <> 'changed' then raise exception 'FAIL 5: the old amount went through (%)', got; end if;
  got := public.pay_bill_if_same(one, '[{"label": "x", "amount": 45000}]', 'cash', null);
  if got <> 'changed' then raise exception 'FAIL 5: no amount went through (%)', got; end if;
  reset role;
  if (select status from public.bills where id = one) <> 'awaiting_payment'
     or exists (select 1 from public.payments where patient_id = (select outp from t102)) then
    raise exception 'FAIL 5: something was recorded all the same';
  end if;
  perform pg_temp.be(1);
  got := public.pay_bill_if_same(one, '[{"label": "After the discount", "amount": 40000}]', 'cash', 40000);
  if got <> 'paid' then raise exception 'FAIL 5: the right amount did not go through (%)', got; end if;
  got := public.pay_bill_if_same(one, '[{"label": "After the discount", "amount": 40000}]', 'cash', 40000);
  if got <> 'already_paid' then raise exception 'FAIL 5: paid twice (%)', got; end if;
  reset role;
  if (select sum(amount) from public.payments where patient_id = (select outp from t102)) <> 40000 then
    raise exception 'FAIL 5: the payment is not 40,000';
  end if;
end $$;
\echo 'PASS 5: an outpatient''s bill is paid only at the amount on the screen'

-- ===== 6. A stay: anything that changes the balance stops it =====
do $$
declare
  one bigint := (select first from b102);
  got text;
begin
  -- 60,000 billed, 5,000 deposited: the Front Desk opened it at 55,000.
  perform pg_temp.be(2);
  perform private.set_bill_discount((select second from b102), 2000);
  reset role;
  perform pg_temp.be(1);
  got := public.pay_bill_if_same(one, '[{"label": "Balance", "amount": 55000}]', 'cash', 55000);
  if got <> 'changed' then raise exception 'FAIL 6: the other bill''s discount was missed (%)', got; end if;
  perform public.take_payment((select stay from t102), 'deposit', '[{"label": "Deposit", "amount": 3000}]', 'transfer');
  got := public.pay_bill_if_same(one, '[{"label": "Balance", "amount": 53000}]', 'cash', 53000);
  if got <> 'changed' then raise exception 'FAIL 6: the new deposit was missed (%)', got; end if;
  got := public.pay_bill_if_same(one, '[{"label": "Balance", "amount": 50000}]', 'cash', 50000);
  if got <> 'paid' then raise exception 'FAIL 6: the right balance did not go through (%)', got; end if;
  if (public.bill_statement((select stay from t102)) ->> 'balance')::numeric <> 0 then
    raise exception 'FAIL 6: the balance is not nil after paying it';
  end if;
  reset role;
end $$;
\echo 'PASS 6: a discount on another bill, or a deposit, stops a stay''s old balance'

-- ===== 7. Stopped stays stopped =====
update public.patients set phone = '08031020020' where id = (select outp from t102);
insert into public.message_stops (phone, stopped, how) values
  ('08031020020', true,  'whatsapp'),
  ('08031020040', false, 'front_desk'),
  ('08031020050', false, 'front_desk');
update public.staff set can_patients = true where id = '00000000-0000-0000-0000-000000001021';
do $$
begin
  perform pg_temp.be(1);
  if public.add_patient_phone((select outp from t102), '08031020040', true) <> 'main' then
    raise exception 'FAIL 7: the number was not changed';
  end if;
  reset role;
  if not private.phone_stopped('08031020040') then
    raise exception 'FAIL 7: a stopped patient gets messages again on the new number';
  end if;
  if private.phone_stopped('08031020050') then raise exception 'FAIL 7: another number was stopped'; end if;
end $$;
\echo 'PASS 7: a stopped patient stays stopped on a number that had started again'

rollback;
