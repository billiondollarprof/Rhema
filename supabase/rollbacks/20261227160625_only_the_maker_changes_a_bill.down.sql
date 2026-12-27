-- =============================================================================
-- Undo of 20261227160625_only_the_maker_changes_a_bill.sql.
-- An admin may change a bill again, as before. No data is lost.
-- =============================================================================

create or replace function private.may_change_bill(made_by uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select private.is_admin())
      or (made_by = (select auth.uid()) and (select private.sets_prices()));
$$;
