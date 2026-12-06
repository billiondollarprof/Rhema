-- =============================================================================
-- 081_revoke_debt_helpers.sql: tests for revoke_debt_helpers (request 284).
--
-- What this is: proves signed in staff can no longer run the four debt
-- helpers directly, while the guarded debt functions they feed still can be
-- run (079_outstanding_balances.sql proves those still give right answers,
-- with this change in place).
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: a made up admin, who may see debts =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000811', 't081-admin@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000811', 'Test Admin', 't081-admin@test.rhema', 'admin');


-- ===== 1. Nobody outside the database may run a helper =====
do $$
declare
  helper text;
begin
  foreach helper in array array[
    'private.admission_balance(bigint)', 'private.debt_stays()',
    'private.debt_items()', 'private.debt_summary()'
  ] loop
    if has_function_privilege('authenticated', helper, 'execute') then
      raise exception 'FAIL 1: signed in staff can run %', helper;
    end if;
    if has_function_privilege('anon', helper, 'execute') then
      raise exception 'FAIL 1: the public can run %', helper;
    end if;
  end loop;
end $$;
\echo 'PASS 1: no signed in person and no stranger can run the four helpers'


-- ===== 2. Even an admin is refused when calling one directly =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000811"}', true);
set local role authenticated;
do $$
begin
  begin
    perform * from private.debt_summary();
    raise exception 'FAIL 2: an admin ran private.debt_summary directly';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform private.admission_balance(1);
    raise exception 'FAIL 2: an admin ran private.admission_balance directly';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;
\echo 'PASS 2: calling a helper directly is refused, even for an admin'


-- ===== 3. The guarded functions can still be run =====
do $$
begin
  if not has_function_privilege('authenticated', 'public.outstanding_debts(text, boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.debt_detail(bigint)', 'execute')
     or not has_function_privilege('authenticated', 'public.write_off_debt(bigint, text, text)', 'execute') then
    raise exception 'FAIL 3: a guarded debt function lost its right';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000811"}', true);
set local role authenticated;
select count(*) >= 0 as guarded_works from public.outstanding_debts();
reset role;
\echo 'PASS 3: the guarded debt functions still run'

rollback;
