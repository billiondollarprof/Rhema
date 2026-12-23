-- =============================================================================
-- 103_bills_locked_and_deposits.sql: tests for bills_locked_and_deposits
-- (request 365, 2026-12-23).
--
-- What this proves:
--   1. Nobody holds rights they should not have.
--   2. The Front Desk takes exactly what is left on a bill, and the payment's
--      lines come from the bill, not from the screen.
--   3. Its maker and an admin change a bill; nobody else; what it said before
--      is kept; not once paid or cancelled.
--   4. A discount while preparing, and by the maker after.
--   5. Part of an outpatient's bill is a deposit: it is taken off what is left,
--      in the debts too; the bill cannot be cancelled or cut below it.
--   6. A patient who is in: a bill's deposit is the stay's.
--   7. Home owing: the deposit counts, and the last payment closes the stay.
--   8. A stay's line taken off a bill waits for the next bill.
--   9. A standard price is locked at the Front Desk; an admin may change it.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000103' || n)::uuid, 't103-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001031', 'T103 Desk',   't103-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001032', 'T103 Admin',  't103-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001033', 'T103 Doctor', 't103-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001034', 'T103 Other',  't103-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001035', 'T103 Nurse',  't103-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000103_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000103_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000103' || n || '"}', true);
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
select 'T103 ' || n, '1980-01-01', 'female', '00000000-0000-0000-0000-000000001031'
from unnest(array['Out', 'Edit', 'Part', 'Stay', 'Home']) n;


-- ===== 1. Rights =====
do $$
declare f text;
begin
  if has_table_privilege('anon', 'public.bill_edits', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
     or has_table_privilege('authenticated', 'public.bill_edits', 'INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: bill_edits can be written directly, or read by the public';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.bill_edits'::regclass) then
    raise exception 'FAIL 1: bill_edits has no row rules';
  end if;
  foreach f in array array['edit_bill(bigint, jsonb, text, numeric)', 'bill_to_pay(bigint)',
      'take_bill_deposit(bigint, numeric, public.payment_mode)', 'add_bill(bigint, jsonb, text, numeric)'] loop
    if has_function_privilege('anon', 'public.' || f, 'EXECUTE') or has_function_privilege('anon', 'private.' || f, 'EXECUTE') then
      raise exception 'FAIL 1: the public can call %', f;
    end if;
  end loop;
  foreach f in array array['bill_left(bigint)', 'lock_bill(bigint)', 'close_if_covered(bigint)', 'may_change_bill(uuid)',
      'standard_price(text, text)', 'card_price(bigint)', 'check_bill_lines(jsonb, text)', 'apply_due_prices()'] loop
    if has_function_privilege('authenticated', 'private.' || f, 'EXECUTE') then
      raise exception 'FAIL 1: signed in users can call %', f;
    end if;
  end loop;
end $$;
\echo 'PASS 1: nobody holds rights they should not have'


-- ===== 2. The Front Desk takes exactly what is left =====
do $$
declare got text; one bigint;
begin
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T103 Out'), '[{"kind": "dressing", "item": "T103 Dressing", "amount": 4000},
    {"kind": "bed", "item": "T103 Bed", "amount": 6000}]', 'T103 out');
  reset role;
  one := pg_temp.bill('T103 out');
  perform pg_temp.be(1);
  if public.bill_to_pay(one) <> 10000 then raise exception 'FAIL 2: left to pay is not 10,000'; end if;
  foreach got in array array[
    public.pay_bill(one, '[{"label": "T103 Dressing", "amount": 9000}]', 'cash'),
    public.pay_bill(one, '[{"label": "T103 Dressing", "amount": 11000}]', 'cash'),
    public.pay_bill(one, '[]', 'cash'),
    -- The amount due is right, but the lines are not.
    public.pay_bill_if_same(one, '[{"label": "T103 Dressing", "amount": 9000}]', 'cash', 10000),
    -- The lines are right, but the screen was opened at another amount.
    public.pay_bill_if_same(one, '[{"label": "T103 Dressing", "amount": 10000}]', 'cash', 9000)] loop
    if got <> 'changed' then raise exception 'FAIL 2: another amount went through (%)', got; end if;
  end loop;
  got := public.pay_bill_if_same(one, '[{"label": "Anything typed", "amount": 10000}]', 'cash', 10000);
  if got <> 'paid' then raise exception 'FAIL 2: the right amount did not go through (%)', got; end if;
  reset role;
  if (select string_agg(l.label || ' ' || l.amount, ', ' order by l.id) from public.payment_lines l
      join public.bills b on b.payment_id = l.payment_id where b.id = one) <> 'T103 Dressing 4000.00, T103 Bed 6000.00' then
    raise exception 'FAIL 2: the payment''s lines are not the bill''s';
  end if;
  if not pg_temp.refused(3, format('select public.bill_to_pay(%s)', one))
     or not pg_temp.refused(5, format('select public.take_bill_deposit(%s, 100, ''cash'')', one)) then
    raise exception 'FAIL 2: somebody who takes no money got in';
  end if;
end $$;
\echo 'PASS 2: the Front Desk takes exactly what is left; the lines are the bill''s own'


-- ===== 3. Changing a bill =====
do $$
declare one bigint; n int; good text;
begin
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T103 Edit'), '[{"kind": "dressing", "item": "T103 Dressing", "amount": 4000}]', 'T103 edit');
  reset role;
  one := pg_temp.bill('T103 edit');
  good := format('select public.edit_bill(%s, ''[{"kind": "dressing", "item": "Hacked", "amount": 1}]'', ''T103 edit'', 0)', one);
  foreach n in array array[1, 4, 5] loop
    if not pg_temp.refused(n, good) then raise exception 'FAIL 3: person % changed the doctor''s bill', n; end if;
  end loop;
  -- A maker who no longer prepares bills.
  update public.staff set role = 'nurse' where id = '00000000-0000-0000-0000-000000001033';
  if not pg_temp.refused(3, good) then raise exception 'FAIL 3: a maker who no longer prepares bills changed one'; end if;
  update public.staff set role = 'doctor' where id = '00000000-0000-0000-0000-000000001033';
  -- Bad lines, or a discount that takes it all.
  if not pg_temp.refused(3, format('select public.edit_bill(%s, ''[]'', null, 0)', one))
     or not pg_temp.refused(3, format('select public.edit_bill(%s, null, null, 0)', one))
     or not pg_temp.refused(3, format('select public.edit_bill(%s, ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 0}]'', null, 0)', one))
     or not pg_temp.refused(3, format('select public.edit_bill(%s, ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 500}]'', null, 500)', one))
     or not pg_temp.refused(3, format('select public.edit_bill(%s, ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 500}]'', null, -1)', one)) then
    raise exception 'FAIL 3: a wrong change went through';
  end if;
  -- The maker, then the same again (a second tap), then an admin.
  perform pg_temp.be(3);
  if public.edit_bill(one, '[{"kind": "dressing", "item": "T103 Dressing", "amount": 5000}, {"kind": "bed", "item": "T103 Bed", "amount": 2000}]', 'T103 edit', 500) <> 'saved'
     or public.edit_bill(one, '[{"kind": "dressing", "item": "T103 Dressing", "amount": 5000}, {"kind": "bed", "item": "T103 Bed", "amount": 2000}]', 'T103 edit', 500) <> 'saved' then
    raise exception 'FAIL 3: the maker could not change the bill';
  end if;
  reset role;
  if (select count(*) from public.bill_edits where bill_id = one) <> 1 then
    raise exception 'FAIL 3: the change is not kept once';
  end if;
  if not exists (select 1 from public.bill_edits where bill_id = one and edited_by = '00000000-0000-0000-0000-000000001033'
                 and discount_before = 0 and note_before = 'T103 edit'
                 and lines_before = '[{"kind": "dressing", "item": "T103 Dressing", "amount": 4000}]') then
    raise exception 'FAIL 3: what the bill said before is not kept';
  end if;
  if (select discount_by from public.bills where id = one) <> '00000000-0000-0000-0000-000000001033' then
    raise exception 'FAIL 3: who gave the discount is not kept';
  end if;
  perform pg_temp.be(2);
  if public.edit_bill(one, '[{"kind": "dressing", "item": "T103 Dressing", "amount": 6000}]', 'T103 edit', 0) <> 'saved' then
    raise exception 'FAIL 3: an admin could not change the bill';
  end if;
  reset role;
  perform pg_temp.be(1);
  if (select count(*) from public.bill_edits where bill_id = one) <> 2 then raise exception 'FAIL 3: staff cannot read the changes'; end if;
  if public.bill_to_pay(one) <> 6000 then raise exception 'FAIL 3: the changed amount is not what is left'; end if;
  perform public.pay_bill_if_same(one, '[{"label": "x", "amount": 6000}]', 'cash', 6000);
  reset role;
  perform pg_temp.be(2);
  if public.edit_bill(one, '[{"kind": "dressing", "item": "T103 Dressing", "amount": 1}]', null, 0) <> 'already_paid' then
    raise exception 'FAIL 3: a paid bill was changed';
  end if;
  reset role;
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T103 Edit'), '[{"kind": "dressing", "item": "T103 Dressing", "amount": 4100}]', 'T103 gone');
  perform private.void_bill(pg_temp.bill('T103 gone'));
  if public.edit_bill(pg_temp.bill('T103 gone'), '[{"kind": "dressing", "item": "T103 Dressing", "amount": 1}]', null, 0) <> 'voided' then
    raise exception 'FAIL 3: a cancelled bill was changed';
  end if;
  reset role;
  -- Somebody switched off reads nothing.
  update public.staff set is_active = false where id = '00000000-0000-0000-0000-000000001035';
  perform pg_temp.be(5);
  if exists (select 1 from public.bill_edits) then raise exception 'FAIL 3: somebody switched off reads the changes'; end if;
  reset role;
  if not exists (select 1 from public.activity_log where table_name = 'bill_edits' and action = 'insert') then
    raise exception 'FAIL 3: a change is not in the activity log';
  end if;
end $$;
\echo 'PASS 3: the maker and an admin change a bill, nobody else; what it said before is kept'


-- ===== 4. Discounts by whoever prepares the bill; then deposits on it =====
do $$
declare one bigint;
begin
  if not pg_temp.refused(3, 'select public.add_bill(pg_temp.pat(''T103 Part''), ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 500}]'', null, 500)')
     or not pg_temp.refused(3, 'select public.add_bill(pg_temp.pat(''T103 Part''), ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 500}]'', null, -5)')
     or not pg_temp.refused(3, 'select public.add_bill(pg_temp.pat(''T103 Part''), null, null, 0)')
     or not pg_temp.refused(1, 'select public.add_bill(pg_temp.pat(''T103 Part''), ''[{"kind": "dressing", "item": "T103 Dressing", "amount": 500}]'', null, 5)') then
    raise exception 'FAIL 4: a wrong discount, or the Front Desk, went through';
  end if;
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T103 Part'), '[{"kind": "procedure", "item": "T103 Stitches", "amount": 45000}]', 'T103 part', 5000);
  reset role;
  one := pg_temp.bill('T103 part');
  if (select discount from public.bills where id = one) <> 5000
     or (select discount_by from public.bills where id = one) <> '00000000-0000-0000-0000-000000001033' then
    raise exception 'FAIL 4: the discount did not go with the bill';
  end if;
  if not pg_temp.refused(4, format('select public.set_bill_discount(%s, 6000)', one)) then
    raise exception 'FAIL 4: another doctor changed the discount';
  end if;
  perform pg_temp.be(3);
  if public.set_bill_discount(one, 4000) <> 'saved' then raise exception 'FAIL 4: the maker could not change the discount'; end if;
  perform public.set_bill_discount(one, 5000);
  reset role;
end $$;
\echo 'PASS 4: whoever prepares the bill gives the discount, while preparing it or after'


-- ===== 5. Part of a bill is a deposit =====
do $$
declare one bigint := pg_temp.bill('T103 part'); got text;
begin
  perform pg_temp.be(1);
  if public.take_bill_deposit(one, 15000, 'cash') <> 'taken' then raise exception 'FAIL 5: the deposit was not taken'; end if;
  if public.take_bill_deposit(one, 15000, 'cash') <> 'already_taken' then raise exception 'FAIL 5: a second tap took it twice'; end if;
  if public.bill_to_pay(one) <> 25000 then raise exception 'FAIL 5: 40,000 less 15,000 is not 25,000'; end if;
  if public.take_bill_deposit(one, 25000, 'pos') <> 'covers_it' then raise exception 'FAIL 5: the whole amount went as a deposit'; end if;
  reset role;
  if not pg_temp.refused(1, format('select public.take_bill_deposit(%s, 0, ''cash'')', one))
     or not pg_temp.refused(1, format('select public.take_bill_deposit(%s, null, ''cash'')', one))
     or not pg_temp.refused(3, format('select public.take_bill_deposit(%s, 10, ''cash'')', one)) then
    raise exception 'FAIL 5: no amount, or a doctor, went through';
  end if;
  -- What the patient owes, a day later.
  update public.bills set created_at = now() - interval '2 days' where id = one;
  if (select amount from private.debt_items() where kind = 'bill' and item_id = one) <> 25000 then
    raise exception 'FAIL 5: the debt does not count the deposit';
  end if;
  perform pg_temp.be(3);
  if private.void_bill(one) <> 'has_deposit' then raise exception 'FAIL 5: a bill with a deposit was cancelled'; end if;
  if public.set_bill_discount(one, 31000) <> 'below_deposit'
     or public.edit_bill(one, '[{"kind": "procedure", "item": "T103 Stitches", "amount": 14000}]', 'T103 part', 0) <> 'below_deposit' then
    raise exception 'FAIL 5: the bill was cut below its deposit';
  end if;
  reset role;
  perform pg_temp.be(1);
  if public.pay_bill_if_same(one, '[{"label": "x", "amount": 40000}]', 'cash', 40000) <> 'changed' then
    raise exception 'FAIL 5: the full amount was taken over the deposit';
  end if;
  got := public.pay_bill_if_same(one, '[{"label": "x", "amount": 25000}]', 'cash', 25000);
  if got <> 'paid' then raise exception 'FAIL 5: what was left was not taken (%)', got; end if;
  if public.take_bill_deposit(one, 5, 'cash') <> 'already_paid' then raise exception 'FAIL 5: a deposit on a paid bill'; end if;
  reset role;
  if (select sum(amount) from public.payments where patient_id = pg_temp.pat('T103 Part')) <> 40000 then
    raise exception 'FAIL 5: the patient did not pay 40,000 in all';
  end if;
  -- The rest given off as a discount closes the bill.
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T103 Part'), '[{"kind": "procedure", "item": "T103 Stitches", "amount": 9000}]', 'T103 rest');
  reset role;
  perform pg_temp.be(1);
  perform public.take_bill_deposit(pg_temp.bill('T103 rest'), 8000, 'cash');
  reset role;
  perform pg_temp.be(3);
  perform public.set_bill_discount(pg_temp.bill('T103 rest'), 1000);
  reset role;
  if (select status from public.bills where note = 'T103 rest') <> 'paid' then
    raise exception 'FAIL 5: a discount for the rest did not close the bill';
  end if;
end $$;
\echo 'PASS 5: part of a bill is a deposit, taken off what is left'


-- ===== 6. A patient who is in =====
do $$
declare one bigint; s jsonb;
begin
  perform pg_temp.be(1);
  perform private.admit_patient(pg_temp.pat('T103 Stay'));
  reset role;
  perform pg_temp.be(3);
  perform public.request_lab(pg_temp.pat('T103 Stay'), array['Widal'], 'T103 lab', 'both', '{"Widal": 3000}');
  perform public.add_bill(pg_temp.pat('T103 Stay'), '[{"kind": "bed_regular", "item": "Bed", "amount": 47000},
    {"kind": "lab_tests", "item": "Laboratory tests", "amount": 3000}]', 'T103 stay');
  reset role;
  one := pg_temp.bill('T103 stay');
  if cardinality((select covers_labs from public.bills where id = one)) <> 1 then raise exception 'FAIL 6: the test is not on the bill'; end if;
  perform pg_temp.be(1);
  if public.take_bill_deposit(one, 20000, 'cash') <> 'taken' then raise exception 'FAIL 6: the deposit was not taken'; end if;
  if public.take_bill_deposit(one, 20000, 'cash') <> 'already_taken' then raise exception 'FAIL 6: a second tap took it twice'; end if;
  s := public.bill_statement(pg_temp.pat('T103 Stay'));
  if (s ->> 'deposits')::numeric <> 20000 or (s ->> 'balance')::numeric <> 30000 or public.bill_to_pay(one) <> 30000 then
    raise exception 'FAIL 6: the stay does not count the deposit once: %', s;
  end if;
  reset role;
  if (select deposited from public.bills where id = one) <> 0 then raise exception 'FAIL 6: the stay''s deposit is on the bill too'; end if;

  -- ===== 8. A stay's line taken off waits for the next bill =====
  perform pg_temp.be(3);
  if public.edit_bill(one, '[{"kind": "bed_regular", "item": "Bed", "amount": 47000}]', 'T103 stay', 0) <> 'saved' then
    raise exception 'FAIL 8: the line could not be taken off';
  end if;
  s := public.bill_statement(pg_temp.pat('T103 Stay'));
  reset role;
  if jsonb_array_length(s -> 'labs') <> 1 or (s ->> 'balance')::numeric <> 27000 then
    raise exception 'FAIL 8: the test does not wait for the next bill: %', s;
  end if;
  if not pg_temp.refused(3, format('select public.edit_bill(%s, ''[{"kind": "bed_regular", "item": "Bed", "amount": 47000}, {"kind": "lab_tests", "item": "Laboratory tests", "amount": 3000}]'', null, 0)', one)) then
    raise exception 'FAIL 8: a stay''s line was added to an old bill';
  end if;
  -- A discount that brings the balance to nil: the bill closes at discharge.
  perform pg_temp.be(3);
  perform public.set_bill_discount(one, 27000);
  reset role;
  if (select status from public.bills where id = one) <> 'awaiting_payment' then
    raise exception 'FAIL 6: the bill closed while the patient is in';
  end if;
  perform pg_temp.be(1);
  if public.pay_bill_if_same(one, '[]', 'cash', 0) <> 'changed'
     or public.pay_bill(one, '[{"label": "x", "amount": 0}]', 'cash') <> 'changed' then raise exception 'FAIL 6: a payment of nothing was recorded'; end if;
  reset role;
end $$;
\echo 'PASS 6: a deposit while in is the stay''s, counted once'
\echo 'PASS 8: a stay''s line taken off waits for the next bill'


-- ===== 7. Home owing =====
do $$
declare one bigint; two bigint; stay_id bigint;
begin
  perform pg_temp.be(1);
  perform private.admit_patient(pg_temp.pat('T103 Home'));
  perform public.take_payment(pg_temp.pat('T103 Home'), 'deposit', '[{"label": "Deposit", "amount": 10000}]', 'cash');
  reset role;
  perform pg_temp.be(3);
  perform public.request_lab(pg_temp.pat('T103 Home'), array['Widal'], 'T103 home lab', 'both', '{"Widal": 3000}');
  perform public.add_bill(pg_temp.pat('T103 Home'), '[{"kind": "bed_regular", "item": "Bed", "amount": 30000}]', 'T103 home 1');
  perform public.add_bill(pg_temp.pat('T103 Home'), '[{"kind": "lab_tests", "item": "Laboratory tests", "amount": 3000}]', 'T103 home 2');
  reset role;
  one := pg_temp.bill('T103 home 1'); two := pg_temp.bill('T103 home 2');
  -- The first stay was 3 days ago (one test runs at one clock time).
  update public.payments set received_at = now() - interval '3 days' where patient_id = pg_temp.pat('T103 Home');
  update public.admissions set admitted_at = now() - interval '4 days', discharged_at = now() - interval '2 days', discharged_by = '00000000-0000-0000-0000-000000001033'
   where patient_id = pg_temp.pat('T103 Home') returning id into stay_id;
  perform pg_temp.be(1);
  -- 33,000 billed, 10,000 paid as a deposit: 23,000, not the bill's 30,000.
  if public.bill_to_pay(one) <> 23000 then raise exception 'FAIL 7: the stay''s deposit is not counted after going home'; end if;
  if public.take_bill_deposit(one, 8000, 'transfer') <> 'taken' then raise exception 'FAIL 7: no deposit once home'; end if;
  if public.bill_to_pay(two) <> 15000 then raise exception 'FAIL 7: the new deposit is not counted'; end if;
  reset role;
  -- Back in for a new stay: the old bill's deposit is not the new stay's.
  perform pg_temp.be(1);
  perform private.admit_patient(pg_temp.pat('T103 Home'));
  perform public.take_bill_deposit(one, 5000, 'cash');
  if (public.bill_statement(pg_temp.pat('T103 Home')) ->> 'deposits')::numeric <> 0 then
    raise exception 'FAIL 7: a deposit for the old stay went to the new one';
  end if;
  if public.pay_bill_if_same(one, '[{"label": "x", "amount": 10000}]', 'cash', 10000) <> 'paid' then
    raise exception 'FAIL 7: the last payment was not taken';
  end if;
  reset role;
  if (select count(*) from public.bills where admission_id = stay_id and status = 'paid') <> 2 then
    raise exception 'FAIL 7: the stay''s other bill is still waiting';
  end if;
  if (select status::text || (payment_id is not null) from public.lab_requests where note = 'T103 home lab') <> 'awaiting_testtrue' then
    raise exception 'FAIL 7: the test on the other bill is not paid';
  end if;
  if private.admission_balance(stay_id) <> 0 then
    raise exception 'FAIL 7: the stay does not end at nil: %', private.admission_balance(stay_id);
  end if;
end $$;
\echo 'PASS 7: home owing, the deposits count and the last payment closes the stay'


-- ===== 9. Standard prices at the Front Desk =====
do $$
declare lab bigint; rx bigint; two bigint; who bigint := pg_temp.pat('T103 Out');
begin
  perform pg_temp.be(2);
  perform public.set_price('lab_test', 'T103 Genotype', 2500);
  perform public.set_price('drug', 'T103 Amoxil 500 mg', 1200);
  perform public.set_price('card', 'Card (Individual)', 3000);
  perform public.set_price('consultation', 'Consultation', 5000);
  reset role;
  -- A nurse asks without prices (switched off in an earlier step).
  update public.staff set is_active = true where id = '00000000-0000-0000-0000-000000001035';
  perform pg_temp.be(5);
  perform public.request_lab(who, array['T103 Genotype', 'T103 New test'], 'T103 std', 'both', '{}');
  perform public.request_lab(who, array['T103 genotype '], 'T103 total', 'both', '{}');
  reset role;
  perform pg_temp.be(3);
  perform public.request_lab(who, array['T103 Genotype'], 'T103 own', 'both', '{"T103 Genotype": 2000}');
  perform public.prescribe(who, '[{"drug": "T103 Vitamin C", "price": 1}, {"drug": "T103 Amoxil", "strength": "500 mg", "price": 1}]', 'T103 rx', 'front_desk');
  reset role;
  -- As one sent before a price was needed (20261223234500).
  update public.prescription_items set price = null where drug like 'T103 %';
  lab := (select id from public.lab_requests where note = 'T103 std');
  rx := (select id from public.prescriptions where note = 'T103 rx');
  two := (select id from public.lab_requests where note = 'T103 own');
  perform pg_temp.be(1);
  if public.pay_lab_request_lines(lab, '[{"label": "T103 Genotype", "amount": 2400}, {"label": "T103 New test", "amount": 700}]', 'cash') <> 'price_set'
     or public.pay_lab_request_lines(lab, '[{"label": "T103 New test", "amount": 700}, {"label": "T103 Genotype", "amount": 2500}]', 'cash') <> 'price_set'
     or public.pay_lab_request_lines(lab, '[{"label": "T103 Genotype", "amount": 2500}, {"label": "T103 New test", "amount": 700}, {"label": "Extra", "amount": 1}]', 'cash') <> 'price_set'
     or public.pay_lab_request((select id from public.lab_requests where note = 'T103 total'), 100, 'cash') <> 'price_set' then
    raise exception 'FAIL 9: the Front Desk changed a standard test price';
  end if;
  -- No price set for the new test: the Front Desk types it.
  if public.pay_lab_request_lines(lab, '[{"label": "T103 Genotype", "amount": 2500}, {"label": "T103 New test", "amount": 700}]', 'cash') <> 'paid' then
    raise exception 'FAIL 9: the set price with a typed one was refused';
  end if;
  -- The doctor's price for this patient comes before the standard one.
  if public.pay_lab_request_lines(two, '[{"label": "T103 Genotype", "amount": 2500}]', 'cash') <> 'price_set'
     or public.pay_lab_request_lines(two, '[{"label": "T103 Genotype", "amount": 2000}]', 'cash') <> 'paid' then
    raise exception 'FAIL 9: the doctor''s price did not come first';
  end if;
  if public.pay_prescription(rx, '[{"label": "a", "amount": 300}, {"label": "b", "amount": 1000}]', 'cash') <> 'price_set'
     or public.pay_prescription(rx, '[{"label": "a", "amount": 300}, {"label": "b", "amount": 1200}, {"label": "c", "amount": 9}]', 'cash') <> 'price_set'
     or public.pay_prescription(rx, '[{"label": "a", "amount": 300}, {"label": "b", "amount": 1200}]', 'cash') <> 'paid' then
    raise exception 'FAIL 9: a drug''s standard price is not kept';
  end if;
  perform public.take_payment(who, 'registration_card', '[{"label": "Registration card", "amount": 3000}]', 'cash');
  perform public.take_payment(who, 'consultation', '[{"label": "Consultation", "amount": 5000}, {"label": "After hours", "amount": 800}]', 'cash');
  reset role;
  if not pg_temp.refused(1, format('select public.take_payment(%s, ''registration_card'', ''[{"label": "Registration card", "amount": 2000}]'', ''cash'')', who))
     -- "Card" is what the form calls it.
     or not pg_temp.refused(1, format('select public.take_payment(%s, ''registration_card'', ''[{"label": "Card", "amount": 2000}]'', ''cash'')', who))
     or not pg_temp.refused(1, format('select public.take_payment(%s, ''consultation'', ''[{"label": "Consultation", "amount": 4000}]'', ''cash'')', who))
     or not pg_temp.refused(1, format('select public.take_payment(%s, ''lab_test'', ''[{"label": "T103 genotype", "amount": 4000}]'', ''cash'')', who)) then
    raise exception 'FAIL 9: the Front Desk changed a standard price in Take payment';
  end if;
  -- An admin at the desk may.
  perform pg_temp.be(2);
  perform public.take_payment(who, 'consultation', '[{"label": "Consultation", "amount": 4000}]', 'cash');
  if public.pay_lab_request((select id from public.lab_requests where note = 'T103 total'), 100, 'cash') <> 'paid' then
    raise exception 'FAIL 9: an admin could not change the price';
  end if;
  reset role;
end $$;
\echo 'PASS 9: a set price is taken as it is at the Front Desk; an admin may change it'

rollback;
