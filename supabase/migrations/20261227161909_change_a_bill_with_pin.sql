-- =============================================================================
-- 20261227161909_change_a_bill_with_pin.sql
--
-- What: changing a bill that was sent, or its discount, needs the person's
-- own PIN, checked here.
--
-- Why: Anthony, 2026-12-27 (request 372): "when you update a [bill], you must
-- [be] required to input your pin", because an admin may change a bill another
-- doctor prepared, "since the system keeps the log of who does what".
--
-- Rules:
--   - Who may does not change: its maker, or anybody with admin access
--     (private.may_change_bill). Nobody else. Never once it is paid.
--   - The PIN is checked first, with the same lock as the lock screen
--     (private.pin_first). It answers 'no_pin', 'locked' or 'wrong_pin' when
--     it refuses; otherwise the action answers exactly as before.
--   - The old doors without a PIN are removed, so nobody can skip it.
--   - The actions themselves (the private functions) do not change.
--
-- Never: change a sent bill without the signed in person's own correct PIN.
-- =============================================================================

-- ===== 1. The old doors without a PIN go =====
drop function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer);
drop function public.edit_bill(bigint, jsonb, text, numeric);
drop function public.set_bill_discount(bigint, numeric);


-- ===== 2. The new doors: the PIN, then the action as before =====
create function public.edit_bill_if_same(bill bigint, lines jsonb, bill_note text, discount numeric,
                                         discount_seen numeric, changes_seen integer, pin text)
returns text language plpgsql security invoker set search_path = ''
as $$
declare gate text := private.pin_first(pin);
begin
  if gate <> 'ok' then return gate; end if;
  return private.edit_bill_if_same(bill, lines, bill_note, discount, discount_seen, changes_seen);
end;
$$;

create function public.set_bill_discount(bill bigint, amount numeric, pin text)
returns text language plpgsql security invoker set search_path = ''
as $$
declare gate text := private.pin_first(pin);
begin
  if gate <> 'ok' then return gate; end if;
  return private.set_bill_discount(bill, amount);
end;
$$;


-- ===== 3. Signed in staff only =====
revoke execute on function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer, text) from public, anon;
revoke execute on function public.set_bill_discount(bigint, numeric, text) from public, anon;
grant execute on function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer, text) to authenticated;
grant execute on function public.set_bill_discount(bigint, numeric, text) to authenticated;
