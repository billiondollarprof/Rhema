-- =============================================================================
-- Undo of 20261226150000_today_on_the_bill.sql.
-- The bill screen no longer reads today, and the amount left goes back to the
-- old sum. No data is lost.
-- =============================================================================

drop function public.bill_today(bigint);
drop function private.bill_today(bigint);

create or replace function private.left_if_cancelled(bill bigint)
returns numeric language plpgsql stable security definer set search_path = ''
as $$
declare
  wanted public.bills;
begin
  select * into wanted from public.bills where id = bill;
  -- Its maker, who may cancel it, and the people who take payment.
  if not (select private.is_active_staff())
     or not (wanted.created_by is not distinct from (select auth.uid())
             or (select private.can_take_payment())) then
    raise exception 'Only the person who made a bill can cancel it' using errcode = '42501';
  end if;
  if wanted.admission_id is not null then
    return greatest(private.admission_balance(wanted.admission_id) - private.bill_total(bill), 0);
  end if;
  return coalesce((
    select sum(private.bill_left(o.id)) from public.bills o
    where o.patient_id = wanted.patient_id and o.id <> bill
      and o.admission_id is null and o.status = 'awaiting_payment'), 0);
end;
$$;
