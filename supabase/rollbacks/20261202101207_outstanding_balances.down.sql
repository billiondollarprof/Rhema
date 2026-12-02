-- =============================================================================
-- 20261202101207_outstanding_balances.down.sql: takes back the outstanding balances section.
-- The two tables and every function are removed. No bill, payment, prescription
-- or lab request is touched. (Write-offs recorded so far are lost with the table.)
-- =============================================================================

drop function if exists public.write_off_debt(bigint, text, text);
drop function if exists private.write_off_debt(bigint, text, text);
drop function if exists public.debt_detail(bigint);
drop function if exists private.debt_detail(bigint);
drop function if exists public.outstanding_debts(text, boolean);
drop function if exists private.outstanding_debts(text, boolean);
drop function if exists private.debt_summary();
drop function if exists private.debt_items();
drop function if exists private.debt_stays();
drop function if exists private.admission_balance(bigint);
drop table if exists public.debt_touches;
drop table if exists public.debt_writeoffs;
