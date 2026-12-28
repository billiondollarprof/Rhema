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

-- A discount no longer keeps what the bill said before. What was kept stays.
create or replace function private.set_bill_discount(bill bigint, amount numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  wanted public.bills;
  gross numeric(12, 2);
  given numeric(12, 2) := round(coalesce(amount, 0), 2);
begin
  wanted := private.lock_bill(bill);
  if not (select private.may_change_bill(wanted.created_by)) then
    raise exception 'Only an admin, or the person who made the bill, gives a discount' using errcode = '42501';
  end if;
  if wanted.status = 'paid' then
    return 'already_paid';
  end if;
  if wanted.status = 'voided' then
    return 'voided';
  end if;
  select coalesce(sum(l.amount), 0) into gross from public.bill_lines l where l.bill_id = bill;
  if given < 0 or given >= gross then
    raise exception 'The discount must be less than the total' using errcode = '22023';
  end if;
  if private.below_deposits(bill, gross - given) then
    return 'below_deposit';
  end if;
  update public.bills
     set discount = given,
         discount_by = case when given = 0 then null else me end,
         discount_at = case when given = 0 then null else now() end
   where id = bill;
  perform private.close_if_covered(bill);
  return 'saved';
end;
$$;
