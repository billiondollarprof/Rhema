-- =============================================================================
-- 110_change_a_bill_with_pin.sql: tests for request 372.
--
-- What this proves:
--   1. The old doors without a PIN are gone; only staff call the new ones.
--   2. No PIN, a wrong PIN or an empty one: refused, and nothing changes.
--   3. The maker, an admin and a nurse with admin access change it with their
--      own PIN; the log says who. Another doctor, a nurse and the Front Desk
--      are refused with a right PIN.
--   4. Paid in part it still changes, never below what is paid; paid in full
--      nobody changes it.
--   5. Five wrong PINs lock it.
--   6. Each change, a discount on its own too, keeps the amount before it and
--      who made it; the same again keeps nothing.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin, 3 doctor, 4 another doctor, 5 nurse, 6 nurse with admin access, 7 doctor without a PIN =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000110' || n)::uuid, 't110-' || n || '@test.rhema'
from generate_series(1, 7) as n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001101', 'T110 Desk',   't110-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001102', 'T110 Admin',  't110-2@test.rhema', 'admin',      true,  true),
  ('00000000-0000-0000-0000-000000001103', 'T110 Doctor', 't110-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001104', 'T110 Other',  't110-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001105', 'T110 Nurse',  't110-5@test.rhema', 'nurse',      true,  false),
  ('00000000-0000-0000-0000-000000001106', 'T110 Both',   't110-6@test.rhema', 'nurse',      true,  true),
  ('00000000-0000-0000-0000-000000001107', 'T110 No PIN', 't110-7@test.rhema', 'doctor',     true,  false);
update public.staff set can_admin = (id::text like '%2' or id::text like '%6')
where id::text like '%00000110_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000110' || n || '"}', true);
  set local role authenticated;
end $$;
-- What the two doors answer this person; 'refused' for "42501".
create function pg_temp.change(n int, bill bigint, amount numeric, off numeric, pin text) returns text language plpgsql as $$
declare got text; seen numeric; edits int;
begin
  select b.discount into seen from public.bills b where b.id = bill;
  select count(*) into edits from public.bill_edits e where e.bill_id = bill;
  perform pg_temp.be(n);
  begin
    got := public.edit_bill_if_same(bill,
      jsonb_build_array(jsonb_build_object('kind', 'dressing', 'item', 'T110 Dressing', 'amount', amount)),
      'T110 one', off, seen, edits, pin);
  exception when insufficient_privilege then got := 'refused';
  end;
  reset role;
  return got;
end $$;
create function pg_temp.off(n int, bill bigint, amount numeric, pin text) returns text language plpgsql as $$
declare got text;
begin
  perform pg_temp.be(n);
  begin
    got := public.set_bill_discount(bill, amount, pin);
  exception when insufficient_privilege then got := 'refused';
  end;
  reset role;
  return got;
end $$;

do $$
begin
  for n in 1..6 loop
    perform pg_temp.be(n);
    perform public.set_my_pin('482' || n);
    reset role;
  end loop;
end $$;
insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T110 Pat', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001101');
create temporary table t110 as select id as pat from public.patients where full_name = 'T110 Pat';
grant select on t110 to authenticated;
select pg_temp.be(3);
select public.add_bill(pat, '[{"kind": "dressing", "item": "T110 Dressing", "amount": 10000}]', 'T110 one') from t110;
reset role;
select pg_temp.be(7);
select public.add_bill(pat, '[{"kind": "dressing", "item": "T110 Dressing", "amount": 7000}]', 'T110 two') from t110;
reset role;
create temporary table b110 as
  select max(id) filter (where note = 'T110 one') as one, max(id) filter (where note = 'T110 two') as two
  from public.bills where note like 'T110 %';


-- ===== 1. The doors =====
do $$
declare door text;
begin
  foreach door in array array['public.edit_bill(bigint, jsonb, text, numeric)', 'public.set_bill_discount(bigint, numeric)',
      'public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer)'] loop
    if to_regprocedure(door) is not null then
      raise exception 'FAIL 1: the old door % without a PIN is still there', door;
    end if;
  end loop;
  foreach door in array array['public.set_bill_discount(bigint, numeric, text)',
      'public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer, text)'] loop
    if has_function_privilege('anon', door, 'EXECUTE') then raise exception 'FAIL 1: the public can call %', door; end if;
    if not has_function_privilege('authenticated', door, 'EXECUTE') then raise exception 'FAIL 1: staff cannot call %', door; end if;
  end loop;
end $$;
\echo 'PASS 1: the old doors are gone, and only staff call the new ones'


-- ===== 2. Without the right PIN nothing changes =====
do $$
declare one bigint := (select b.one from b110 b); two bigint := (select b.two from b110 b);
begin
  if pg_temp.change(3, one, 12000, 0, '0000') <> 'wrong_pin' or pg_temp.off(3, one, 500, null) <> 'wrong_pin'
     -- Somebody else's PIN is a wrong PIN.
     or pg_temp.change(2, one, 12000, 0, '4823') <> 'wrong_pin' or pg_temp.off(2, one, 500, '') <> 'wrong_pin' then
    raise exception 'FAIL 2: a wrong PIN went through';
  end if;
  if pg_temp.change(7, two, 9000, 0, '1234') <> 'no_pin' or pg_temp.off(7, two, 500, '1234') <> 'no_pin' then
    raise exception 'FAIL 2: a person without a PIN went through';
  end if;
  if private.bill_left(one) <> 10000 or private.bill_left(two) <> 7000 or exists (select 1 from public.bill_edits where bill_id in (one, two)) then
    raise exception 'FAIL 2: a refused change was written';
  end if;
end $$;
\echo 'PASS 2: without their own right PIN nothing changes'


-- ===== 3. Who may, with the right PIN, and who it says did it =====
do $$
declare one bigint := (select b.one from b110 b); n int;
begin
  foreach n in array array[1, 4, 5] loop
    if pg_temp.change(n, one, 12000, 0, '482' || n) <> 'refused' or pg_temp.off(n, one, 1000, '482' || n) <> 'refused' then
      raise exception 'FAIL 3: person % changed the doctor''s bill', n;
    end if;
  end loop;
  foreach n in array array[3, 2, 6] loop
    if pg_temp.change(n, one, 12000 + n, 0, '482' || n) <> 'saved' or pg_temp.off(n, one, 1000 + n, '482' || n) <> 'saved' then
      raise exception 'FAIL 3: person % could not change the bill', n;
    end if;
    if private.bill_left(one) <> 11000
       or (select edited_by from public.bill_edits where bill_id = one order by id desc limit 1) <> ('00000000-0000-0000-0000-00000000110' || n)::uuid
       or (select discount_by from public.bills where id = one) <> ('00000000-0000-0000-0000-00000000110' || n)::uuid
       or not exists (select 1 from public.activity_log where table_name = 'bills' and record_id = one::text
                        and actor_id = ('00000000-0000-0000-0000-00000000110' || n)::uuid) then
      raise exception 'FAIL 3: the change by person % is not kept with their name', n;
    end if;
  end loop;
end $$;
\echo 'PASS 3: its maker and anybody with admin access change it, with their name kept; nobody else'


-- ===== 4. Paid in part, then in full =====
do $$
declare one bigint := (select b.one from b110 b);
begin
  update public.bills set deposited = 4000 where id = one;
  if pg_temp.change(2, one, 3000, 0, '4822') <> 'below_deposit' or pg_temp.off(3, one, 9000, '4823') <> 'below_deposit' then
    raise exception 'FAIL 4: the bill went below what is already paid';
  end if;
  if pg_temp.change(2, one, 11000, 1000, '4822') <> 'saved' then
    raise exception 'FAIL 4: a bill paid in part could not be changed';
  end if;
  -- Read on its own, after the change.
  if private.bill_left(one) <> 6000 then
    raise exception 'FAIL 4: what is left is not 6,000: %', private.bill_left(one);
  end if;
  update public.bills set status = 'paid' where id = one;
  if pg_temp.change(3, one, 9000, 0, '4823') <> 'already_paid' or pg_temp.off(2, one, 500, '4822') <> 'already_paid' then
    raise exception 'FAIL 4: a cleared bill was changed';
  end if;
end $$;
\echo 'PASS 4: paid in part it still changes, never below what is paid; once cleared nobody changes it'


-- ===== 5. Five wrong PINs =====
do $$
declare two bigint := (select b.two from b110 b); got text;
begin
  for n in 1..5 loop got := pg_temp.off(6, two, 500, '0000'); end loop;
  if got <> 'locked' or pg_temp.off(6, two, 500, '4826') <> 'locked' then
    raise exception 'FAIL 5: five wrong PINs do not lock it (%)', got;
  end if;
end $$;
\echo 'PASS 5: five wrong PINs lock it'


-- ===== 6. The amount before, with who changed it =====
do $$
declare
  two bigint := (select b.two from b110 b);
  kept text;
begin
  perform pg_temp.off(2, two, 1000, '4822');
  perform pg_temp.off(2, two, 1000, '4822');
  perform pg_temp.change(2, two, 9000, 500, '4822');
  perform pg_temp.off(2, two, 0, '4822');
  -- 7,000 by its maker; then the admin: 6,000, 8,500 and 9,000.
  select string_agg(((select sum((l ->> 'amount')::numeric) from jsonb_array_elements(e.lines_before) l) - e.discount_before)::int::text
                    || ' ' || s.full_name, ', ' order by e.id)
  into kept from public.bill_edits e join public.staff s on s.id = e.edited_by where e.bill_id = two;
  if kept is distinct from '7000 T110 Admin, 6000 T110 Admin, 8500 T110 Admin' then
    raise exception 'FAIL 6: the amounts before are not kept: %', kept;
  end if;
  if private.bill_left(two) <> 9000 then raise exception 'FAIL 6: the amount now is not 9,000'; end if;
  perform pg_temp.be(1);
  if (select count(*) from public.bill_edits where bill_id = two) <> 3 then
    raise exception 'FAIL 6: the Front Desk cannot read the amounts before';
  end if;
  reset role;
end $$;
\echo 'PASS 6: every change keeps the amount before it and who made it'

rollback;
