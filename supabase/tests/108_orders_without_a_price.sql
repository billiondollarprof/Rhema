-- =============================================================================
-- 108_orders_without_a_price.sql: tests for orders_without_a_price (request
-- 368, 2026-12-24).
--
-- What this proves:
--   1. A doctor sends a prescription and lab requests with some prices, or
--      none.
--   2. The Front Desk puts the price the doctor left out, also not the
--      standard one, and cannot change the one the doctor set.
--   3. The last amount used: the last paid, else the last one a doctor set; a
--      cancelled payment does not count; only for who takes payment.
--   4. What is left when a bill is cancelled, for a stay and without one, and
--      only for its maker and who takes payment.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000108' || n)::uuid, 't108-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001081', 'T108 Desk',   't108-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001082', 'T108 Admin',  't108-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001083', 'T108 Doctor', 't108-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001084', 'T108 Other',  't108-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001085', 'T108 Nurse',  't108-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000108_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000108_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000108' || n || '"}', true);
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
values ('T108 One', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001081');


-- ===== 1. Sent with some prices, or none =====
do $$
declare who bigint := pg_temp.pat('T108 One');
begin
  perform pg_temp.be(2);
  perform public.set_price('drug', 'T108 B 5 mg', 900);
  perform public.set_price('lab_test', 'T108 Y', 2000);
  reset role;
  perform pg_temp.be(3);
  if public.prescribe(who, '[{"drug": "T108 A", "price": 500}, {"drug": "T108 B", "strength": "5 mg"}]', 'T108 rx', 'front_desk') <> 'sent'
     or public.prescribe(who, '[{"drug": "T108 C", "price": null}, {"drug": "T108 D", "price": ""}]', 'T108 rx none', 'front_desk') <> 'sent'
     or public.request_lab(who, array['T108 X', 'T108 Y'], 'T108 lab', 'both', '{"T108 X": 100}') <> 'sent'
     or public.request_lab(who, array['T108 Y'], 'T108 total', 'both') <> 'sent'
     or public.request_lab(who, array['T108 X'], 'T108 x', 'both', '{"T108 X": 150}') <> 'sent' then
    raise exception 'FAIL 1: an order without a price was refused';
  end if;
  reset role;
  if (select string_agg(coalesce(i.price::text, 'none'), ',' order by i.id) from public.prescription_items i
      join public.prescriptions p on p.id = i.prescription_id where p.note like 'T108 rx%') <> '500.00,none,none,none'
     or (select prices from public.lab_requests where note = 'T108 lab') <> '{"T108 X": 100}' then
    raise exception 'FAIL 1: the prices kept are not the ones given';
  end if;
end $$;
\echo 'PASS 1: a doctor sends with some prices, or none'


-- ===== 3a. The last amount used, before anything is paid =====
do $$
begin
  perform pg_temp.be(1);
  if public.last_prices('drug', array['t108 a ', 'T108 C']) <> '{"t108 a ": 500}'
     or public.last_prices('lab_test', array['T108 X', 'T108 A']) <> '{"T108 X": 150}'
     or public.last_prices('drug', '{}') <> '{}' then
    raise exception 'FAIL 3: not the last price a doctor set';
  end if;
  reset role;
  -- Another doctor's price, set later, is the one suggested; an older is not.
  insert into public.my_prices (staff_id, kind, item, amount, updated_at) values
    ('00000000-0000-0000-0000-000000001084', 'drug', 't108 a', 650, now() + interval '1 hour'),
    ('00000000-0000-0000-0000-000000001084', 'lab_test', 't108 x', 90, now() - interval '1 hour');
  perform pg_temp.be(1);
  if public.last_prices('drug', array['T108 A']) <> '{"T108 A": 650}'
     or public.last_prices('lab_test', array['T108 X']) <> '{"T108 X": 150}' then
    raise exception 'FAIL 3: not the newest price';
  end if;
  reset role;
end $$;


-- ===== 2. The Front Desk =====
do $$
declare
  rx bigint := (select id from public.prescriptions where note = 'T108 rx');
  lab bigint := (select id from public.lab_requests where note = 'T108 lab');
begin
  perform pg_temp.be(1);
  if public.pay_prescription(rx, '[{"label": "T108 A", "amount": 400}, {"label": "T108 B 5 mg", "amount": 700}]', 'cash') <> 'price_set'
     or public.pay_lab_request_lines(lab, '[{"label": "T108 X", "amount": 90}, {"label": "T108 Y", "amount": 1800}]', 'cash') <> 'price_set'
     or public.pay_lab_request((select id from public.lab_requests where note = 'T108 x'), 100, 'cash') <> 'price_set' then
    raise exception 'FAIL 2: the doctor''s price was changed';
  end if;
  if public.pay_prescription(rx, '[{"label": "T108 A", "amount": 500}, {"label": "T108 B 5 mg", "amount": 700}]', 'cash') <> 'paid'
     or public.pay_lab_request_lines(lab, '[{"label": "T108 X", "amount": 100}, {"label": "T108 Y", "amount": 1800}]', 'cash') <> 'paid'
     or public.pay_lab_request_lines((select id from public.lab_requests where note = 'T108 total'), '[{"label": "T108 Y", "amount": 1700}]', 'cash') <> 'paid' then
    raise exception 'FAIL 2: the Front Desk could not put the price left out';
  end if;
  reset role;
  if not pg_temp.refused(1, format('select public.pay_prescription(%s, ''[{"label": "T108 C", "amount": 0}, {"label": "T108 D", "amount": 5}]'', ''cash'')',
                                   (select id from public.prescriptions where note = 'T108 rx none'))) then
    raise exception 'FAIL 2: paid with no amount';
  end if;
end $$;
\echo 'PASS 2: the Front Desk puts the price left out, never changes the doctor''s'


-- ===== 3b. The last amount used, after paying =====
do $$
begin
  perform pg_temp.be(1);
  if public.last_prices('lab_test', array['T108 X', 't108 y']) <> '{"T108 X": 100, "t108 y": 1700}'
     or public.last_prices('drug', array['T108 B 5 mg', 'T108 Y']) <> '{"T108 B 5 mg": 700}' then
    raise exception 'FAIL 3: not the last amount paid: %', public.last_prices('lab_test', array['T108 X', 't108 y']);
  end if;
  reset role;
  update public.payments set voided_at = now(), voided_by = '00000000-0000-0000-0000-000000001082', void_reason = 'T108'
  where id = (select payment_id from public.lab_requests where note = 'T108 lab');
  perform pg_temp.be(1);
  if public.last_prices('lab_test', array['T108 X', 'T108 Y']) <> '{"T108 X": 150, "T108 Y": 1700}' then
    raise exception 'FAIL 3: a cancelled payment counted';
  end if;
  reset role;
  if not pg_temp.refused(3, 'select public.last_prices(''drug'', array[''T108 A''])')
     or not pg_temp.refused(1, 'select public.last_prices(''card'', array[''T108 A''])') then
    raise exception 'FAIL 3: somebody who takes no payment read the amounts';
  end if;
end $$;
\echo 'PASS 3: the last amount used is suggested'


-- ===== 4. What is left when a bill is cancelled =====
do $$
declare who bigint := pg_temp.pat('T108 One');
begin
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "other", "item": "T108 one", "amount": 4000}]', 'T108 b1');
  reset role;
  perform pg_temp.be(3);
  if public.left_if_cancelled(pg_temp.bill('T108 b1')) <> 0 then
    raise exception 'FAIL 4: something is left with no other bill';
  end if;
  perform public.add_bill(who, '[{"kind": "other", "item": "T108 two", "amount": 7000}]', 'T108 b2');
  reset role;
  perform pg_temp.be(1);
  perform public.take_bill_deposit(pg_temp.bill('T108 b2'), 2000, 'cash');
  if public.left_if_cancelled(pg_temp.bill('T108 b1')) <> 5000 then
    raise exception 'FAIL 4: not the rest of the other bill';
  end if;
  reset role;
  -- A cancelled bill asks for nothing.
  perform pg_temp.be(3);
  perform public.add_bill(who, '[{"kind": "other", "item": "T108 three", "amount": 300}]', 'T108 gone');
  perform private.void_bill(pg_temp.bill('T108 gone'));
  if public.left_if_cancelled(pg_temp.bill('T108 b1')) <> 5000 then
    raise exception 'FAIL 4: a cancelled bill counts';
  end if;
  reset role;
  if not pg_temp.refused(4, 'select public.left_if_cancelled(pg_temp.bill(''T108 b1''))')
     or not pg_temp.refused(3, 'select public.left_if_cancelled(0)') then
    raise exception 'FAIL 4: another doctor read it';
  end if;

  -- A stay: 6,000 and 9,000 on two bills, 12,000 paid.
  insert into public.patients (full_name, date_of_birth, sex, created_by)
  values ('T108 In', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001081');
  insert into public.admissions (patient_id, admitted_by) values (pg_temp.pat('T108 In'), '00000000-0000-0000-0000-000000001083');
  perform pg_temp.be(3);
  perform public.add_bill(pg_temp.pat('T108 In'), '[{"kind": "bed", "item": "T108 bed", "amount": 6000}]', 'T108 s1');
  perform public.add_bill(pg_temp.pat('T108 In'), '[{"kind": "other", "item": "T108 more", "amount": 9000}]', 'T108 s2');
  if public.left_if_cancelled(pg_temp.bill('T108 s1')) <> 9000 then
    raise exception 'FAIL 4: not the rest of the stay';
  end if;
  reset role;
  perform pg_temp.be(1);
  perform public.take_payment(pg_temp.pat('T108 In'), 'deposit', '[{"label": "Deposit", "amount": 5000}]', 'cash');
  if public.left_if_cancelled(pg_temp.bill('T108 s1')) <> 4000
     or public.left_if_cancelled(pg_temp.bill('T108 s2')) <> 1000 then
    raise exception 'FAIL 4: what was paid is not taken off';
  end if;
  perform public.take_payment(pg_temp.pat('T108 In'), 'deposit', '[{"label": "Deposit", "amount": 7000}]', 'pos');
  if public.left_if_cancelled(pg_temp.bill('T108 s2')) <> 0 then
    raise exception 'FAIL 4: below 0';
  end if;
  reset role;
  if (select count(*) from public.bills where note like 'T108 %' and note <> 'T108 gone' and status = 'voided') > 0 then
    raise exception 'FAIL 4: reading it cancelled a bill';
  end if;
end $$;
\echo 'PASS 4: what is left when a bill is cancelled'

rollback;
