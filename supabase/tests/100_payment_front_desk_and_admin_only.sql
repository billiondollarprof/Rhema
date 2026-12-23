-- =============================================================================
-- 100_payment_front_desk_and_admin_only.sql: tests for request 353.
--
-- What this proves:
--   1. Nobody outside signed in staff can run the check.
--   2. The Front Desk and the Admin role can take payment.
--   3. A doctor, nurse, matron, pharmacist and lab person cannot, even with
--      admin access (can_admin) switched on.
--   4. A switched off Front Desk person cannot.
--   5. The real door agrees: pay_bill refuses a doctor who has admin access.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000010' || lpad(n::text, 2, '0'))::uuid, 't100-' || n || '@test.rhema'
from generate_series(1, 9) as n;

insert into public.staff (id, full_name, email, role, can_admin, can_medical, is_active) values
  ('00000000-0000-0000-0000-000000001001', 'T100 Desk',      't100-1@test.rhema', 'front_desk', false, false, true),
  ('00000000-0000-0000-0000-000000001002', 'T100 Admin',     't100-2@test.rhema', 'admin',      true,  false, true),
  ('00000000-0000-0000-0000-000000001003', 'T100 Doctor',    't100-3@test.rhema', 'doctor',     true,  true,  true),
  ('00000000-0000-0000-0000-000000001004', 'T100 Nurse',     't100-4@test.rhema', 'nurse',      true,  false, true),
  ('00000000-0000-0000-0000-000000001005', 'T100 Matron',    't100-5@test.rhema', 'matron',     true,  true,  true),
  ('00000000-0000-0000-0000-000000001006', 'T100 Pharmacy',  't100-6@test.rhema', 'pharmacy',   true,  false, true),
  ('00000000-0000-0000-0000-000000001007', 'T100 Lab',       't100-7@test.rhema', 'laboratory', true,  false, true),
  ('00000000-0000-0000-0000-000000001008', 'T100 Off desk',  't100-8@test.rhema', 'front_desk', false, false, false),
  ('00000000-0000-0000-0000-000000001009', 'T100 Plain doc', 't100-9@test.rhema', 'doctor',     false, true,  true);

-- Asks the question as one person.
create function pg_temp.can_pay(who text) returns boolean language plpgsql as $$
declare answer boolean;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000010' || who || '"}', true);
  set local role authenticated;
  answer := private.can_take_payment();
  reset role;
  return answer;
end $$;
grant execute on function pg_temp.can_pay(text) to public;

-- ===== 1. Not signed in: no =====
do $$
begin
  perform set_config('request.jwt.claims', '{}', true);
  set local role authenticated;
  if private.can_take_payment() then raise exception 'FAIL 1: nobody signed in can take payment'; end if;
  reset role;
  if has_function_privilege('anon', 'private.can_take_payment()', 'EXECUTE') then
    raise exception 'FAIL 1: the public can run the payment check';
  end if;
end $$;
\echo 'PASS 1: not signed in, no'

-- ===== 2. Front Desk and Admin: yes =====
do $$
begin
  if not pg_temp.can_pay('01') then raise exception 'FAIL 2: the Front Desk cannot take payment'; end if;
  if not pg_temp.can_pay('02') then raise exception 'FAIL 2: the Admin role cannot take payment'; end if;
end $$;
\echo 'PASS 2: Front Desk and Admin can'

-- ===== 3. Everyone else: no, even with admin access =====
do $$
declare n text;
begin
  foreach n in array array['03','04','05','06','07','09'] loop
    if pg_temp.can_pay(n) then raise exception 'FAIL 3: person % can take payment', n; end if;
  end loop;
end $$;
\echo 'PASS 3: doctor, nurse, matron, pharmacy, laboratory cannot, admin access or not'

-- ===== 4. A switched off Front Desk person: no =====
do $$
begin
  if pg_temp.can_pay('08') then raise exception 'FAIL 4: a switched off Front Desk person can take payment'; end if;
end $$;
\echo 'PASS 4: a switched off person cannot'

-- ===== 5. The real door agrees =====
do $$
declare refused boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000001003"}', true);
  set local role authenticated;
  begin
    perform public.pay_bill(999999, '[{"label": "x", "amount": 100}]', 'cash');
  exception when insufficient_privilege then
    refused := true;
  end;
  reset role;
  if not refused then raise exception 'FAIL 5: a doctor with admin access got past pay_bill'; end if;
end $$;
\echo 'PASS 5: pay_bill refuses a doctor with admin access'

rollback;
