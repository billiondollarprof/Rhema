-- =============================================================================
-- Undo of 20261224170000_a_bill_sent_again.sql.
-- The same bill sent again keeps its first discount. No data is lost.
-- =============================================================================

CREATE OR REPLACE FUNCTION private.add_bill(patient bigint, lines jsonb, bill_note text, discount numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  total numeric(12, 2);
  new_bill bigint;
  given numeric(12, 2) := round(coalesce(discount, 0), 2);
  stay public.admissions;
  -- Which of the stay's lines the doctor kept on this bill (request 245).
  has_medicines boolean;
  has_take_home boolean;
  has_labs boolean;
begin
  if not (select private.sets_prices()) then
    raise exception 'Only a doctor or the matron adds a bill' using errcode = '42501';
  end if;
  perform private.check_bill_lines(lines, bill_note);
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;

  select sum(round((line ->> 'amount')::numeric, 2)) into total from jsonb_array_elements(lines) line;
  if given < 0 or given >= total then
    raise exception 'The discount must be less than the total' using errcode = '22023';
  end if;

  -- Two taps at the same moment wait here for each other; the second finds
  -- the first and is refused.
  perform pg_advisory_xact_lock(hashtext('bill:' || me::text || ':' || patient::text));
  if exists (
    select 1 from public.bills b
    where b.created_by = me
      and b.patient_id = patient
      and b.created_at > now() - interval '30 seconds'
      and (select sum(l.amount) from public.bill_lines l where l.bill_id = b.id) = total
  ) then
    return 'already_sent';
  end if;

  select * into stay from public.admissions where patient_id = patient and discharged_at is null;
  select bool_or(line ->> 'kind' = 'medicines_given'),
         bool_or(line ->> 'kind' = 'take_home_drugs'),
         bool_or(line ->> 'kind' = 'lab_tests')
    into has_medicines, has_take_home, has_labs
  from jsonb_array_elements(lines) line;

  insert into public.bills (patient_id, note, created_by, admission_id, medicines_until,
                            covers_prescriptions, covers_labs,
                            discount, discount_by, discount_at)
  values (
    patient, nullif(trim(bill_note), ''), me, stay.id,
    -- Only with a Medicines given line: else the doses stay for the next bill.
    case when stay.id is not null and has_medicines then now() end,
    -- An inpatient's prescriptions and lab tests of this stay, not on a bill yet.
    coalesce((select array_agg(p.id) from public.prescriptions p
              where stay.id is not null and has_take_home and p.patient_id = patient and p.status <> 'voided'
                and p.prescribed_at >= stay.admitted_at
                and not exists (select 1 from public.bills b
                                where b.patient_id = patient and b.status <> 'voided'
                                  and p.id = any (b.covers_prescriptions))), '{}'),
    coalesce((select array_agg(r.id) from public.lab_requests r
              where stay.id is not null and has_labs and r.patient_id = patient and r.status <> 'voided'
                and r.requested_at >= stay.admitted_at
                and not exists (select 1 from public.bills b
                                where b.patient_id = patient and b.status <> 'voided'
                                  and r.id = any (b.covers_labs))), '{}'),
    given, case when given > 0 then me end, case when given > 0 then now() end
  )
  returning id into new_bill;

  insert into public.bill_lines (bill_id, kind, item, amount)
  select new_bill, line ->> 'kind', trim(line ->> 'item'), round((line ->> 'amount')::numeric, 2)
  from jsonb_array_elements(lines) line;

  -- This person's price for next time (request 235); not for the lines
  -- worked out from the stay.
  insert into public.my_prices (staff_id, kind, item, amount)
  select me, 'procedure', lower(trim(line ->> 'item')), round((line ->> 'amount')::numeric, 2)
  from jsonb_array_elements(lines) line
  where line ->> 'kind' not in ('medicines_given', 'lab_tests', 'take_home_drugs')
  on conflict (staff_id, kind, item) do update set amount = excluded.amount, updated_at = now();

  return 'sent';
end;
$$;
