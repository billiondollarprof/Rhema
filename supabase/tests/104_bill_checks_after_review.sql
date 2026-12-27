-- =============================================================================
-- 104_bill_checks_after_review.sql: tests for bill_checks_after_review
-- (request 365, 2026-12-23).
--
-- What this proves:
--   1. The new functions are closed to those who should not call them.
--   2. A deposit paid while in pays for the drugs and tests when a discount
--      closes the bill after the patient went home: nobody pays twice.
--   3. After going home, a change, a discount or a cancelled bill cannot take
--      the stay below the deposits on its bills.
--   4. A cancelled bill closes the stay's others when they are covered.
--   5. Medicines given stay on a bill while a later bill counts from it.
--   6. A change made from an old screen is refused.
--   7. The admin's download has what bills said before.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000104' || n)::uuid, 't104-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001041', 'T104 Desk',   't104-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001042', 'T104 Admin',  't104-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001043', 'T104 Doctor', 't104-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001044', 'T104 Other',  't104-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001045', 'T104 Nurse',  't104-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000104_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000104_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000104' || n || '"}', true);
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
select 'T104 ' || n, '1980-01-01', 'female', '00000000-0000-0000-0000-000000001041'
from unnest(array['Drugs', 'Cut', 'Cancel', 'Doses', 'Stale']) n;

-- Admitted 4 days ago; what was paid then was paid 3 days ago.
create function pg_temp.admit(words text) returns void language plpgsql as $$
begin
  perform pg_temp.be(1);
  perform private.admit_patient(pg_temp.pat(words));
  reset role;
  update public.admissions set admitted_at = now() - interval '4 days'
   where patient_id = pg_temp.pat(words) and discharged_at is null;
end $$;
-- Gone home owing, 2 days ago.
create function pg_temp.home(words text) returns void language plpgsql as $$
begin
  update public.payments set received_at = now() - interval '3 days' where patient_id = pg_temp.pat(words);
  update public.admissions set discharged_at = now() - interval '2 days', discharged_by = '00000000-0000-0000-0000-000000001043'
   where patient_id = pg_temp.pat(words) and discharged_at is null;
end $$;


-- ===== 1. Rights =====
do $$
begin
  if has_function_privilege('authenticated', 'private.below_deposits(bigint, numeric)', 'EXECUTE')
     or has_function_privilege('anon', 'public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer)', 'EXECUTE')
     or has_function_privilege('anon', 'private.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer)', 'EXECUTE') then
    raise exception 'FAIL 1: a function is open to the wrong people';
  end if;
end $$;
\echo 'PASS 1: the new functions are closed to the wrong people'


-- ===== 2. Nobody pays twice for drugs or tests =====
do $$
declare who bigint := pg_temp.pat('T104 Drugs'); one bigint; rx bigint; lab bigint; before integer;
begin
  perform pg_temp.admit('T104 Drugs');
  perform pg_temp.be(1);
  perform public.take_payment(who, 'deposit', '[{"label": "Deposit", "amount": 8000}]', 'cash');
  reset role;
  perform pg_temp.be(3);
  perform public.prescribe(who, '[{"drug": "T104 Amoxil", "price": 7000}]', 'T104 rx', 'front_desk');
  perform public.request_lab(who, array['Widal'], 'T104 lab', 'both', '{"Widal": 3000}');
  perform public.add_bill(who, '[{"kind": "take_home_drugs", "item": "Take Home Drugs", "amount": 7000},
    {"kind": "lab_tests", "item": "Laboratory tests", "amount": 3000}]', 'T104 drugs');
  reset role;
  one := pg_temp.bill('T104 drugs');
  rx := (select id from public.prescriptions where note = 'T104 rx');
  lab := (select id from public.lab_requests where note = 'T104 lab');
  perform pg_temp.home('T104 Drugs');
  -- Not these: another patient's deposit, and one paid after going home.
  perform pg_temp.be(1);
  perform public.take_payment(pg_temp.pat('T104 Stale'), 'deposit', '[{"label": "Deposit", "amount": 500}]', 'cash');
  perform public.take_payment(who, 'deposit', '[{"label": "Deposit", "amount": 600}]', 'cash');
  reset role;
  update public.payments set received_at = now() - interval '60 hours' where patient_id = pg_temp.pat('T104 Stale');
  perform pg_temp.be(3);
  if public.set_bill_discount(one, 2000) <> 'saved' then raise exception 'FAIL 2: the discount was not saved'; end if;
  reset role;
  if (select status from public.bills where id = one) <> 'paid'
     or (select status::text || (payment_id is not null) from public.prescriptions where id = rx) <> 'awaiting_dispensetrue'
     or (select status::text || (payment_id is not null) from public.lab_requests where id = lab) <> 'awaiting_testtrue' then
    raise exception 'FAIL 2: covered drugs or tests still wait for payment';
  end if;
  if (select p.amount from public.payments p join public.prescriptions x on x.payment_id = p.id where x.id = rx) is distinct from 8000 then
    raise exception 'FAIL 2: the drugs point at the wrong payment';
  end if;
  select count(*) into before from public.payments where patient_id = who;
  perform pg_temp.be(1);
  if public.pay_prescription(rx, '[{"label": "a", "amount": 7000}]', 'cash') <> 'already_paid'
     or public.pay_lab_request_lines(lab, '[{"label": "Widal", "amount": 3000}]', 'cash') <> 'already_paid' then
    raise exception 'FAIL 2: the same drugs or tests were paid twice';
  end if;
  reset role;
  if (select count(*) from public.payments where patient_id = who) <> before then
    raise exception 'FAIL 2: a second payment was written';
  end if;
end $$;
\echo 'PASS 2: a deposit paid while in pays for the drugs and tests; nobody pays twice'


-- ===== 3. A bill of a stay that ended is not cut below its deposits =====
do $$
declare who bigint := pg_temp.pat('T104 Cut'); one bigint;
begin
  perform pg_temp.admit('T104 Cut');
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "bed_regular", "item": "Bed", "amount": 10000}]', 'T104 cut');
  reset role;
  one := pg_temp.bill('T104 cut');
  perform pg_temp.home('T104 Cut');
  perform pg_temp.be(1);
  if public.take_bill_deposit(one, 6000, 'cash') <> 'taken' then raise exception 'FAIL 3: the deposit was not taken'; end if;
  reset role;
  perform pg_temp.be(3);
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 3000}]', 'T104 cut', 0) <> 'below_deposit'
     or public.set_bill_discount(one, 5000) <> 'below_deposit'
     or private.void_bill(one) <> 'has_deposit' then
    raise exception 'FAIL 3: a bill went below the deposit on it';
  end if;
  -- Down to the deposit is allowed, and closes it.
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 6000}]', 'T104 cut', 0) <> 'saved' then
    raise exception 'FAIL 3: a change down to the deposit was refused';
  end if;
  reset role;
  if (select status from public.bills where id = one) <> 'paid'
     or private.admission_balance((select admission_id from public.bills where id = one)) <> 0 then
    raise exception 'FAIL 3: the covered bill did not close at nil';
  end if;
end $$;
\echo 'PASS 3: after going home, a bill does not go below the deposits'


-- ===== 4. Cancelling one bill of a stay that ended =====
do $$
declare who bigint := pg_temp.pat('T104 Cancel'); one bigint; two bigint; three bigint;
begin
  perform pg_temp.admit('T104 Cancel');
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "bed_regular", "item": "Bed", "amount": 10000}]', 'T104 c1');
  perform public.add_bill(who, '[{"kind": "oxygen", "item": "Oxygen", "amount": 4000}]', 'T104 c2');
  perform public.add_bill(who, '[{"kind": "dressing", "item": "Dressing", "amount": 2000}]', 'T104 c3');
  reset role;
  one := pg_temp.bill('T104 c1'); two := pg_temp.bill('T104 c2'); three := pg_temp.bill('T104 c3');
  perform pg_temp.home('T104 Cancel');
  perform pg_temp.be(1);
  perform public.take_bill_deposit(two, 7000, 'cash');
  reset role;
  perform pg_temp.be(3);
  -- 16,000 billed, 7,000 paid: without the first, only 6,000 is left billed.
  if private.void_bill(two) <> 'has_deposit' then
    raise exception 'FAIL 4: a bill with a deposit on it was cancelled';
  end if;
  if private.void_bill(one) <> 'has_deposit' then
    raise exception 'FAIL 4: a cancelled bill left the stay below its deposits';
  end if;
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}]', 'T104 c1', 0) <> 'saved' then
    raise exception 'FAIL 4: the change was refused';
  end if;
  reset role;
  if (select count(*) from public.bills where id in (one, two, three) and status = 'paid') <> 3 then
    raise exception 'FAIL 4: covered bills still wait';
  end if;
end $$;
do $$
declare who bigint := pg_temp.pat('T104 Cancel'); one bigint; two bigint;
begin
  -- A second stay: its deposit was paid while in, and covers the second bill.
  perform pg_temp.admit('T104 Cancel');
  update public.admissions set admitted_at = now() - interval '36 hours' where patient_id = who and discharged_at is null;
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "bed_regular", "item": "Bed", "amount": 9000}]', 'T104 d1');
  perform public.add_bill(who, '[{"kind": "oxygen", "item": "Oxygen", "amount": 4100}]', 'T104 d2');
  reset role;
  one := pg_temp.bill('T104 d1'); two := pg_temp.bill('T104 d2');
  perform pg_temp.be(1);
  perform public.take_payment(who, 'deposit', '[{"label": "Deposit", "amount": 4100}]', 'cash');
  reset role;
  update public.payments set received_at = now() - interval '30 hours'
   where patient_id = who and purpose = 'deposit' and for_bill is null;
  update public.admissions set discharged_at = now() - interval '1 day', discharged_by = '00000000-0000-0000-0000-000000001043'
   where patient_id = who and discharged_at is null;
  perform pg_temp.be(3);
  if private.void_bill(one) <> 'voided' then raise exception 'FAIL 4: the bill was not cancelled'; end if;
  reset role;
  if (select status from public.bills where id = two) is distinct from 'paid' then
    raise exception 'FAIL 4: a covered bill waits with nothing to pay';
  end if;
  if (select status from public.bills where id = one) <> 'voided' then
    raise exception 'FAIL 4: the cancelled bill was marked paid';
  end if;
end $$;
\echo 'PASS 4: a cancelled bill closes the others when they are covered'


-- ===== 5. Medicines given, with a later bill =====
do $$
declare who bigint := pg_temp.pat('T104 Doses'); one bigint; two bigint;
begin
  perform pg_temp.admit('T104 Doses');
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}, {"kind": "medicines_given", "item": "Medicines given", "amount": 500}]', 'T104 m1');
  perform public.add_bill(who, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}, {"kind": "medicines_given", "item": "Medicines given", "amount": 700}]', 'T104 m2');
  reset role;
  one := pg_temp.bill('T104 m1'); two := pg_temp.bill('T104 m2');
  update public.bills set medicines_until = now() - interval '2 days' where id = one;
  update public.bills set medicines_until = now() - interval '1 day' where id = two;
  perform pg_temp.be(3);
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}]', 'T104 m1', 0) <> 'later_bill' then
    raise exception 'FAIL 5: doses were left on no bill';
  end if;
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 1200}, {"kind": "medicines_given", "item": "Medicines given", "amount": 500}]', 'T104 m1', 0) <> 'saved'
     or public.edit_bill(two, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}]', 'T104 m2', 0) <> 'saved'
     or public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 1000}]', 'T104 m1', 0) <> 'saved' then
    raise exception 'FAIL 5: a change that loses nothing was refused';
  end if;
  reset role;
end $$;
\echo 'PASS 5: medicines given stay on a bill while a later bill counts from it'


-- ===== 6. A change made from an old screen =====
do $$
declare one bigint; next_lines jsonb := '[{"kind": "dressing", "item": "T104 Dressing", "amount": 9000}]';
begin
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T104 Stale'), '[{"kind": "dressing", "item": "T104 Dressing", "amount": 8000}]', 'T104 stale');
  reset role;
  one := pg_temp.bill('T104 stale');
  -- The discount was given on another device.
  perform pg_temp.be(3);
  perform public.set_bill_discount(one, 2000);
  reset role;
  perform pg_temp.be(3);
  if public.edit_bill_if_same(one, next_lines, 'T104 stale', 0, 0, 0) <> 'changed' then
    raise exception 'FAIL 6: an old screen took a newer discount away';
  end if;
  if public.edit_bill_if_same(one, next_lines, 'T104 stale', 2000, 2000, 0) <> 'saved' then
    raise exception 'FAIL 6: a change from the newest screen was refused';
  end if;
  if public.edit_bill_if_same(one, next_lines, 'T104 other', 2000, 2000, 0) <> 'changed' then
    raise exception 'FAIL 6: an old screen wrote over a newer change';
  end if;
  reset role;
  if not pg_temp.refused(4, format('select public.edit_bill_if_same(%s, ''[]'', null, 0, 2000, 1)', one))
     or not pg_temp.refused(1, format('select public.edit_bill_if_same(%s, ''[]'', null, 0, 2000, 1)', one)) then
    raise exception 'FAIL 6: another doctor, or the Front Desk, reached the bill';
  end if;
end $$;
\echo 'PASS 6: a change made from an old screen is refused'


-- ===== 7. The download =====
do $$
begin
  if pg_get_functiondef('private.export_everything(text)'::regprocedure) not like '%''bill_edits''%' then
    raise exception 'FAIL 7: the download leaves out what bills said before';
  end if;
end $$;
\echo 'PASS 7: the download has what bills said before'

rollback;
