-- =============================================================================
-- 110_only_the_maker_changes_a_bill.sql: tests for request 372.
--
-- What this proves:
--   1. Nobody calls the rule directly.
--   2. Only the maker changes a bill or its discount: not an admin, not an
--      admin who is a doctor too, not another doctor, a nurse or the Front Desk.
--   3. Paid in part: the maker still changes it, never below what is paid;
--      an admin still cannot.
--   4. Paid in full: not even the maker.
--   5. An admin who made the bill as a doctor changes their own; a maker who
--      no longer prepares bills does not.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin, 3 doctor, 4 another doctor, 5 nurse, 6 doctor with admin access =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000110' || n)::uuid, 't110-' || n || '@test.rhema'
from generate_series(1, 6) as n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001101', 'T110 Desk',   't110-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001102', 'T110 Admin',  't110-2@test.rhema', 'admin',      true,  true),
  ('00000000-0000-0000-0000-000000001103', 'T110 Doctor', 't110-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001104', 'T110 Other',  't110-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001105', 'T110 Nurse',  't110-5@test.rhema', 'nurse',      true,  false),
  ('00000000-0000-0000-0000-000000001106', 'T110 Both',   't110-6@test.rhema', 'doctor',     true,  true);
update public.staff set can_admin = (id::text like '%2' or id::text like '%6')
where id::text like '%00000110_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000110' || n || '"}', true);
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
create function pg_temp.bill(words text) returns bigint language sql as $$
  select id from public.bills where note = words;
$$;

insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T110 Pat', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001101');
create temporary table t110 as select id as pat from public.patients where full_name = 'T110 Pat';
grant select on t110 to authenticated;
select pg_temp.be(3);
select public.add_bill(pat, '[{"kind": "dressing", "item": "T110 Dressing", "amount": 10000}]', 'T110 one') from t110;
reset role;
select pg_temp.be(6);
select public.add_bill(pat, '[{"kind": "dressing", "item": "T110 Dressing", "amount": 7000}]', 'T110 both') from t110;
reset role;


-- ===== 1. Nobody calls the rule directly =====
do $$
begin
  if has_function_privilege('anon', 'private.may_change_bill(uuid)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.may_change_bill(uuid)', 'EXECUTE') then
    raise exception 'FAIL 1: the rule is open to be called';
  end if;
  if private.may_change_bill(null) is distinct from false then
    raise exception 'FAIL 1: a bill with no maker is not refused';
  end if;
end $$;
\echo 'PASS 1: the rule is closed, and a bill with no maker is nobody''s'


-- ===== 2. Only the maker =====
do $$
declare
  one bigint := pg_temp.bill('T110 one');
  new_lines text := '[{"kind": "dressing", "item": "T110 Dressing", "amount": 12000}]';
  n int;
begin
  foreach n in array array[1, 2, 4, 5, 6] loop
    if not pg_temp.refused(n, format('select public.edit_bill_if_same(%s, %L, ''T110 one'', 0, 0, 0)', one, new_lines))
       or not pg_temp.refused(n, format('select public.edit_bill(%s, %L, ''T110 one'', 0)', one, new_lines))
       or not pg_temp.refused(n, format('select public.set_bill_discount(%s, 1000)', one)) then
      raise exception 'FAIL 2: person % changed the doctor''s bill', n;
    end if;
  end loop;
  if exists (select 1 from public.bill_edits where bill_id = one) then
    raise exception 'FAIL 2: a refused change was kept';
  end if;
  perform pg_temp.be(3);
  if public.edit_bill_if_same(one, new_lines::jsonb, 'T110 one', 0, 0, 0) <> 'saved'
     or public.set_bill_discount(one, 2000) <> 'saved' then
    raise exception 'FAIL 2: the maker could not change the bill';
  end if;
  reset role;
end $$;
\echo 'PASS 2: only the maker changes a bill or its discount, an admin cannot'


-- ===== 3. Paid in part, then 4. in full =====
do $$
declare
  one bigint := pg_temp.bill('T110 one');
  most text := '[{"kind": "dressing", "item": "T110 Dressing", "amount": 11000}]';
begin
  -- 10,000 to pay; 4,000 of it comes in.
  update public.bills set deposited = 4000 where id = one;
  if not pg_temp.refused(2, format('select public.edit_bill(%s, %L, ''T110 one'', 0)', one, most))
     or not pg_temp.refused(2, format('select public.set_bill_discount(%s, 500)', one)) then
    raise exception 'FAIL 3: an admin changed a bill paid in part';
  end if;
  perform pg_temp.be(3);
  if public.edit_bill(one, '[{"kind": "dressing", "item": "T110 Dressing", "amount": 3000}]', 'T110 one', 0) <> 'below_deposit' then
    raise exception 'FAIL 3: the bill went below what is already paid';
  end if;
  if public.edit_bill(one, most::jsonb, 'T110 one', 1000) <> 'saved' then
    raise exception 'FAIL 3: the maker could not change a bill paid in part';
  end if;
  reset role;
  if private.bill_left(one) <> 6000 then
    raise exception 'FAIL 3: what is left is not 6,000: %', private.bill_left(one);
  end if;

  update public.bills set status = 'paid' where id = one;
  perform pg_temp.be(3);
  if public.edit_bill(one, most::jsonb, 'T110 one', 0) <> 'already_paid'
     or public.set_bill_discount(one, 500) <> 'already_paid' then
    raise exception 'FAIL 4: a cleared bill was changed';
  end if;
  reset role;
end $$;
\echo 'PASS 3: paid in part, the maker still changes it, never below what is paid'
\echo 'PASS 4: once cleared, nobody changes it'


-- ===== 5. An admin who made it; a maker who no longer prepares bills =====
do $$
declare two bigint := pg_temp.bill('T110 both');
begin
  perform pg_temp.be(6);
  if public.set_bill_discount(two, 1000) <> 'saved' then
    raise exception 'FAIL 5: a doctor with admin access could not change their own bill';
  end if;
  reset role;
  update public.staff set role = 'nurse' where id = '00000000-0000-0000-0000-000000001106';
  if not pg_temp.refused(6, format('select public.set_bill_discount(%s, 500)', two)) then
    raise exception 'FAIL 5: a maker who no longer prepares bills changed one';
  end if;
end $$;
\echo 'PASS 5: their own bill, and only while they prepare bills'

rollback;
