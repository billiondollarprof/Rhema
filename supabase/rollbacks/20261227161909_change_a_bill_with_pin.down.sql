-- =============================================================================
-- Undo of 20261227161909_change_a_bill_with_pin.sql: the doors go back to the ones without a
-- PIN, exactly as they were written. No data is lost.
-- =============================================================================

drop function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer, text);
drop function public.set_bill_discount(bigint, numeric, text);

create function public.edit_bill_if_same(bill bigint, lines jsonb, bill_note text, discount numeric,
                                         discount_seen numeric, changes_seen integer)
returns text language sql set search_path = ''
as $$ select private.edit_bill_if_same(bill, lines, bill_note, discount, discount_seen, changes_seen); $$;
revoke execute on function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer) from public, anon;
grant  execute on function public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer) to authenticated;

create function public.edit_bill(bill bigint, lines jsonb, bill_note text, discount numeric)
returns text language sql set search_path = ''
as $$ select private.edit_bill(bill, lines, bill_note, discount); $$;
revoke execute on function public.edit_bill(bigint, jsonb, text, numeric) from public, anon;
grant  execute on function public.edit_bill(bigint, jsonb, text, numeric) to authenticated;

create function public.set_bill_discount(bill bigint, amount numeric)
returns text language sql set search_path = ''
as $$ select private.set_bill_discount(bill, amount); $$;
revoke execute on function public.set_bill_discount(bigint, numeric) from public, anon;
grant  execute on function public.set_bill_discount(bigint, numeric) to authenticated;
