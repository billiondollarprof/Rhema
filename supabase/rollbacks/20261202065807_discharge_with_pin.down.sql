-- =============================================================================
-- 20261202065807_discharge_with_pin.down.sql: takes back discharge with a PIN.
-- The one-argument discharge works again, as before (doctor or matron only).
-- =============================================================================

drop function if exists public.discharge_patient(bigint, text, boolean);
drop function if exists private.discharge_patient(bigint, text, boolean);
drop function if exists private.can_discharge_on_credit();

create or replace function private.discharge_patient(patient bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  stay public.admissions;
  owed numeric(12, 2);
  deposit bigint;
begin
  if not (select private.can_discharge()) then
    raise exception 'Only a doctor or the matron discharges a patient' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('admit:' || patient::text));
  select * into stay from public.admissions where patient_id = patient and discharged_at is null;
  if not found then
    return 'not_admitted';
  end if;

  -- What the stay still owes, worked out as the bill statement does.
  owed := (private.bill_statement(patient) ->> 'balance')::numeric;
  if owed <= 0 then
    -- The stay's latest deposit stands as the payment of what it covered.
    select id into deposit from public.payments
    where patient_id = patient and purpose = 'deposit' and voided_at is null
      and received_at >= stay.admitted_at
    order by received_at desc limit 1;
    if deposit is not null then
      update public.prescriptions
         set payment_id = deposit,
             status = case when status = 'awaiting_payment' then 'awaiting_dispense'::public.prescription_status else status end
       where payment_id is null and status <> 'voided'
         and id in (select unnest(b.covers_prescriptions) from public.bills b
                    where b.admission_id = stay.id and b.status = 'awaiting_payment');
      update public.lab_requests
         set payment_id = deposit,
             status = case when status = 'awaiting_payment' then 'awaiting_test'::public.lab_status else status end
       where payment_id is null and status <> 'voided'
         and id in (select unnest(b.covers_labs) from public.bills b
                    where b.admission_id = stay.id and b.status = 'awaiting_payment');
    end if;
    update public.bills set status = 'paid'
     where admission_id = stay.id and status = 'awaiting_payment';
  end if;

  update public.admissions
     set discharged_at = now(), discharged_by = (select auth.uid())
   where id = stay.id;
  return 'discharged';
end;
$$;

create or replace function private.can_discharge()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_doctor())
      or exists (select 1 from public.staff
                 where id = (select auth.uid()) and is_active and role = 'matron');
$$;
