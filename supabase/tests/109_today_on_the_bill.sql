-- =============================================================================
-- 109_today_on_the_bill.sql: tests for today_on_the_bill (request 370,
-- 2026-12-26).
--
-- What this proves:
--   1. Today is the calendar day in Nigeria, whatever clock the database uses:
--      one second before midnight is not today, midnight is.
--   2. Paid, not paid and no price yet are told apart; each thing counts once;
--      a cancelled order, bill or payment does not count.
--   3. Only the people who see a bill read it, and the look is written down.
--   4. What is left when a bill of a stay is cancelled is right when an order
--      on it was already paid by itself.
--   5. A bill of a stay, and an order on a live bill, are not today's; an order
--      from yesterday paid today is not either.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000109' || n)::uuid, 't109-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001091', 'T109 Desk',   't109-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001092', 'T109 Admin',  't109-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001093', 'T109 Doctor', 't109-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001094', 'T109 Other',  't109-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001095', 'T109 Nurse',  't109-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000109_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000109_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000109' || n || '"}', true);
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
values ('T109 One', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001091');


insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T109 Two', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001091');
create function pg_temp.midnight() returns timestamptz language sql as
$$ select ((now() at time zone 'Africa/Lagos')::date)::timestamp at time zone 'Africa/Lagos' $$;
-- One thing of today, by its words; null when it is not there.
create function pg_temp.thing(who bigint, said text) returns jsonb language sql as
$$ select one from jsonb_array_elements(public.bill_today(who)) one where one ->> 'words' = said $$;


-- ===== 1. Today is the day in Nigeria =====
insert into public.prescriptions (patient_id, note, status, prescribed_by, prescribed_at)
select pg_temp.pat('T109 One'), n.note, 'awaiting_payment', '00000000-0000-0000-0000-000000001093', n.at
from (values ('T109 yesterday', pg_temp.midnight() - interval '1 second'),
             ('T109 midnight', pg_temp.midnight())) n(note, at);
insert into public.prescription_items (prescription_id, drug, price)
select id, note, 100 from public.prescriptions where note in ('T109 yesterday', 'T109 midnight');
insert into public.lab_requests (patient_id, tests, prices, status, requested_by, requested_at)
select pg_temp.pat('T109 One'), array[n.test], jsonb_build_object(n.test, 100), 'awaiting_payment',
       '00000000-0000-0000-0000-000000001093', n.at
from (values ('T109 old test', pg_temp.midnight() - interval '1 second'),
             ('T109 new test', pg_temp.midnight())) n(test, at);
insert into public.payments (patient_id, amount, purpose, mode, description, received_by, received_at)
select pg_temp.pat('T109 One'), 50, 'consultation', 'cash', n.words, '00000000-0000-0000-0000-000000001091', n.at
from (values ('T109 paid before', pg_temp.midnight() - interval '1 second'),
             ('T109 paid today', pg_temp.midnight())) n(words, at);
insert into public.bills (patient_id, note, created_by, created_at)
select pg_temp.pat('T109 One'), n.note, '00000000-0000-0000-0000-000000001093', n.at
from (values ('T109 old bill', pg_temp.midnight() - interval '1 second'),
             ('T109 new bill', pg_temp.midnight())) n(note, at);
insert into public.bill_lines (bill_id, kind, item, amount)
select id, 'other', note, 700 from public.bills where note in ('T109 old bill', 'T109 new bill');

do $$
declare
  who bigint := pg_temp.pat('T109 One');
  clock text;
  found text;
begin
  foreach clock in array array['UTC', 'America/Los_Angeles', 'Africa/Lagos', 'Pacific/Auckland'] loop
    perform set_config('timezone', clock, true);
    perform pg_temp.be(3);
    select string_agg(one ->> 'words', ', ' order by one ->> 'words') into found
    from jsonb_array_elements(public.bill_today(who)) one;
    reset role;
    if found is distinct from 'T109 midnight, T109 new bill, T109 new test, T109 paid today' then
      raise exception 'FAIL 1: today is wrong on a % clock: %', clock, found;
    end if;
  end loop;
end $$;
\echo 'PASS 1: today starts at midnight in Nigeria, on any clock'


-- ===== 2. Paid, not paid, no price, and each thing once =====
do $$
declare
  who bigint := pg_temp.pat('T109 Two');
  one jsonb;
begin
  perform pg_temp.be(3);
  perform public.prescribe(who, '[{"drug": "T109 A", "price": 3000}]', 'T109 paid rx', 'front_desk');
  perform public.prescribe(who, '[{"drug": "T109 B", "strength": "5 mg", "price": 1000}, {"drug": "T109 C"}]', 'T109 half', 'front_desk');
  perform public.request_lab(who, array['T109 X'], 'T109 lab', 'both', '{"T109 X": 2000}');
  perform public.request_lab(who, array['T109 Y'], 'T109 no price', 'both');
  perform public.prescribe(who, '[{"drug": "T109 gone", "price": 10}]', 'T109 gone rx', 'front_desk');
  perform public.add_bill(who, '[{"kind": "other", "item": "T109 bed", "amount": 7000}, {"kind": "other", "item": "T109 care", "amount": 1000}]', 'T109 b', 500);
  perform public.add_bill(who, '[{"kind": "other", "item": "T109 void", "amount": 99}]', 'T109 v');
  perform private.void_bill(pg_temp.bill('T109 v'));
  reset role;
  update public.prescriptions set status = 'voided' where note = 'T109 gone rx';
  perform pg_temp.be(1);
  perform public.pay_prescription((select id from public.prescriptions where note = 'T109 paid rx'), '[{"label": "T109 A", "amount": 3000}]', 'cash');
  perform public.take_bill_deposit(pg_temp.bill('T109 b'), 2500, 'cash');
  reset role;
  perform pg_temp.be(3);
  if jsonb_array_length(public.bill_today(who)) <> 5 then
    raise exception 'FAIL 2: something is missing, or there twice: %', public.bill_today(who);
  end if;
  one := pg_temp.thing(who, 'T109 A');
  if (one ->> 'amount')::numeric is distinct from 3000 or (one ->> 'left')::numeric is distinct from 0 then
    raise exception 'FAIL 2: paid drugs: %', one;
  end if;
  one := pg_temp.thing(who, 'T109 B 5 mg, T109 C');
  if one ->> 'amount' is not null or one ->> 'left' is not null or one -> 'unpriced' <> '["T109 C"]' then
    raise exception 'FAIL 2: drugs with one price missing: %', one;
  end if;
  one := pg_temp.thing(who, 'T109 X');
  if (one ->> 'amount')::numeric is distinct from 2000 or (one ->> 'left')::numeric is distinct from 2000 then
    raise exception 'FAIL 2: a test not paid: %', one;
  end if;
  if pg_temp.thing(who, 'T109 Y') -> 'unpriced' is distinct from '["T109 Y"]' then
    raise exception 'FAIL 2: a test with no price: %', pg_temp.thing(who, 'T109 Y');
  end if;
  -- 8,000 less 500 discount, 2,500 already paid on it.
  one := pg_temp.thing(who, 'T109 bed, T109 care');
  if (one ->> 'amount')::numeric is distinct from 7500 or (one ->> 'left')::numeric is distinct from 5000 then
    raise exception 'FAIL 2: a bill: %', one;
  end if;
  reset role;
  -- Paid in full, and a cancelled payment is not paid.
  perform pg_temp.be(1);
  perform public.pay_lab_request_lines((select id from public.lab_requests where note = 'T109 lab'), '[{"label": "T109 X", "amount": 2000}]', 'cash');
  perform public.pay_bill(pg_temp.bill('T109 b'), '[{"label": "T109", "amount": 5000}]', 'cash');
  reset role;
  update public.payments set voided_at = now(), voided_by = '00000000-0000-0000-0000-000000001092', void_reason = 'T109'
  where id = (select payment_id from public.prescriptions where note = 'T109 paid rx');
  perform pg_temp.be(3);
  if (pg_temp.thing(who, 'T109 bed, T109 care') ->> 'left')::numeric is distinct from 0
     or (pg_temp.thing(who, 'T109 X') ->> 'left')::numeric is distinct from 0
     or (pg_temp.thing(who, 'T109 A') ->> 'left')::numeric is distinct from 3000
     or jsonb_array_length(public.bill_today(who)) <> 5 then
    raise exception 'FAIL 2: after paying and a cancelled payment: %', public.bill_today(who);
  end if;
  reset role;
end $$;
\echo 'PASS 2: paid, not paid and no price are told apart, each once'


-- ===== 3. Who reads it, and the log =====
do $$
declare who bigint := pg_temp.pat('T109 Two');
begin
  if not pg_temp.refused(5, format('select public.bill_today(%s)', who)) then
    raise exception 'FAIL 3: a nurse read the amounts';
  end if;
  if has_function_privilege('anon', 'public.bill_today(bigint)', 'execute')
     or has_function_privilege('anon', 'private.bill_today(bigint)', 'execute') then
    raise exception 'FAIL 3: somebody not signed in may call it';
  end if;
  perform pg_temp.be(1);
  perform public.bill_today(who);
  reset role;
  if not exists (select 1 from public.activity_log where table_name = 'bill_today' and patient_id = who
                 and actor_id = '00000000-0000-0000-0000-000000001091' and action = 'read') then
    raise exception 'FAIL 3: the look was not written down';
  end if;
end $$;
\echo 'PASS 3: only who sees a bill reads it, and it is written down'


-- ===== 4. A stay: drugs paid by themselves, on a bill that is cancelled =====
insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T109 Three', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001091');
insert into public.admissions (patient_id, admitted_by)
values (pg_temp.pat('T109 Three'), '00000000-0000-0000-0000-000000001091');
do $$
declare who bigint := pg_temp.pat('T109 Three');
begin
  perform pg_temp.be(3);
  perform public.prescribe(who, '[{"drug": "T109 S", "price": 3000}]', 'T109 stay rx', 'front_desk');
  perform public.request_lab(who, array['T109 Z'], 'T109 stay lab', 'both', '{"T109 Z": 400}');
  reset role;
  perform pg_temp.be(1);
  perform public.pay_prescription((select id from public.prescriptions where note = 'T109 stay rx'), '[{"label": "T109 S", "amount": 3000}]', 'cash');
  reset role;
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "take_home_drugs", "item": "Take Home Drugs", "amount": 3000}, {"kind": "lab_tests", "item": "Laboratory tests", "amount": 400}, {"kind": "other", "item": "T109 bed", "amount": 6600}]', 'T109 A');
  perform public.add_bill(who, '[{"kind": "other", "item": "T109 other", "amount": 5000}]', 'T109 B');
  if public.left_if_cancelled(pg_temp.bill('T109 A')) <> 5000 then
    raise exception 'FAIL 4: left % and not 5000', public.left_if_cancelled(pg_temp.bill('T109 A'));
  end if;
  -- The other bill has nothing paid by itself: 15,000 less 3,000 less 5,000.
  if public.left_if_cancelled(pg_temp.bill('T109 B')) <> 7000 then
    raise exception 'FAIL 4: the other bill: %', public.left_if_cancelled(pg_temp.bill('T109 B'));
  end if;
  -- The bill screen's today: neither the stay's bills nor what is on them.
  if pg_temp.thing(who, 'T109 S') is not null or pg_temp.thing(who, 'T109 Z') is not null then
    raise exception 'FAIL 5: an order on a live bill is there by itself too';
  end if;
  if (select count(*) from jsonb_array_elements(public.bill_today(who)) one where one ->> 'kind' = 'bill') <> 0 then
    raise exception 'FAIL 5: a bill of the stay is there: %', public.bill_today(who);
  end if;
  -- And it is what the stay owes once it is really cancelled.
  perform private.void_bill(pg_temp.bill('T109 A'));
  if (pg_temp.thing(who, 'T109 S') ->> 'left')::numeric is distinct from 0 or pg_temp.thing(who, 'T109 Z') is null then
    raise exception 'FAIL 5: with its bill cancelled, an order is there by itself again';
  end if;
  reset role;
  if private.admission_balance((select id from public.admissions where patient_id = who and discharged_at is null)) <> 5000 then
    raise exception 'FAIL 4: not what the stay owes after';
  end if;
end $$;
\echo 'PASS 4: what is left after cancelling is right'

do $$
declare who bigint := pg_temp.pat('T109 One');
begin
  perform pg_temp.be(1);
  perform public.pay_prescription((select id from public.prescriptions where note = 'T109 yesterday'), '[{"label": "T109", "amount": 100}]', 'cash');
  reset role;
  perform pg_temp.be(3);
  if jsonb_array_length(public.bill_today(who)) <> 4 then
    raise exception 'FAIL 5: a prescription from yesterday paid today is there: %', public.bill_today(who);
  end if;
  reset role;
end $$;
\echo 'PASS 5: nothing of a stay bill, a live bill or yesterday is counted'

rollback;
