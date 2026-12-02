-- =============================================================================
-- 080_debt_touches_policy.sql: tests for the "nobody" rule on public.debt_touches.
--
-- What this is: proves the table has a rule, that it refuses everything, and that
-- signed in staff still hold no right on the table.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'debt_touches') then
    raise exception 'FAIL 1: debt_touches has no policy';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'debt_touches'
             and (qual is distinct from 'false' or with_check is distinct from 'false')) then
    raise exception 'FAIL 1: a debt_touches policy lets somebody in';
  end if;
  if has_table_privilege('authenticated', 'public.debt_touches', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: staff hold a right on debt_touches';
  end if;
end $$;
\echo 'PASS 1: debt_touches has one rule, and it refuses everybody'

rollback;
