-- Undo for 20261206165911_revoke_debt_helpers.sql: gives signed in staff
-- back the right to run the four debt helpers, as before request 284.
grant execute on function private.admission_balance(bigint) to authenticated;
grant execute on function private.debt_stays() to authenticated;
grant execute on function private.debt_items() to authenticated;
grant execute on function private.debt_summary() to authenticated;
