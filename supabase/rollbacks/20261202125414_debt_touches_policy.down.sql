-- 20261202125414_debt_touches_policy.down.sql: takes back the explicit "nobody" rule on public.debt_touches.
drop policy if exists debt_touches_nobody on public.debt_touches;
