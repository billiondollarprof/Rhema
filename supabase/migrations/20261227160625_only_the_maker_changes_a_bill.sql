-- =============================================================================
-- 20261227160625_only_the_maker_changes_a_bill.sql
--
-- What: only the person who prepared a bill changes it, its discount too.
-- Until now an admin could as well.
--
-- Why: Anthony, 2026-12-27 (request 372): "the only person [who] can update a
-- bill is the person who prepared the bill. No one else should be able to
-- make any change on the bill."
--
-- Rules kept: a paid or cancelled bill never changes; a bill paid in part
-- still can, but never below what is already paid; the maker must still
-- prepare bills. Cancelling was already the maker's alone (private.void_bill).
--
-- Never: gives the right to anybody new. No data changes.
-- =============================================================================

-- ===== 1. Who may change a bill: its maker, while they still prepare bills =====
create or replace function private.may_change_bill(made_by uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  -- A bill with no maker is nobody's: false, never empty.
  select coalesce(made_by = (select auth.uid()) and (select private.sets_prices()), false);
$$;
revoke execute on function private.may_change_bill(uuid) from public, anon, authenticated;
