-- =============================================================================
-- Undo for 20261222090636_payment_front_desk_and_admin_only.sql
--
-- Puts private.can_take_payment() back to: the Front Desk, or anybody with
-- admin access. Changes no data.
-- =============================================================================

create or replace function private.can_take_payment()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff
    where id = (select auth.uid()) and is_active and (role = 'front_desk' or can_admin)
  );
$$;

revoke execute on function private.can_take_payment() from public, anon;
grant  execute on function private.can_take_payment() to authenticated;
