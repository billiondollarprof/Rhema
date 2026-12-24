-- =============================================================================
-- Undo of 20261223202143_bills_locked_and_deposits.sql.
-- Puts back each function as it was. Loses what bills said before a change
-- (bill_edits) and which bill a deposit was for; the deposits themselves stay.
--
-- After this undo, by hand and before anybody takes money again:
--   - An outpatient's bill with a deposit asks for its full amount again. List
--     them first: select id, deposited from bills where deposited > 0.
--   - A deposit taken after a patient went home stops counting for that stay.
--   - Lab prices the Laboratory proposed more than 72 hours ago become
--     standard at the next backup job. Decide on each one first.
-- =============================================================================

create or replace FUNCTION private.bill_statement(patient bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  stay public.admissions;
  since timestamptz;
  medicines jsonb;
  prescriptions jsonb;
  labs jsonb;
  bills jsonb;
  billed numeric(12, 2);
  deposits numeric(12, 2);
  bills_paid numeric(12, 2);
  paid_apart numeric(12, 2);
begin
  if not ((select private.sets_prices()) or (select private.sees_money())) then
    raise exception 'Only the doctor, the matron, the Front Desk or the admin sees the bill' using errcode = '42501';
  end if;
  -- A look at what the patient took is written down, as every look is.
  insert into public.activity_log (actor_id, action, table_name, record_id, patient_id)
  values ((select auth.uid()), 'read', 'bill_statement', patient::text, patient);

  select * into stay from public.admissions where patient_id = patient and discharged_at is null;
  if not found then
    return jsonb_build_object('admitted', false);
  end if;

  -- Medicines: doses given after the last bill of this stay (or admission).
  select coalesce(max(medicines_until), stay.admitted_at) into since
  from public.bills where admission_id = stay.id and status <> 'voided';

  -- Every charted medicine with doses given (20261124200126): the price of
  -- a dose from the chart, else the drug's standard price, else none (the
  -- doctor types it). Not a medicine from a dispensed prescription: that is
  -- paid through the prescription.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id, 'medicine', m.medicine, 'doses', counted.n, 'dose_price', priced.price,
           'amount', counted.n * priced.price) order by m.medicine), '[]'::jsonb)
  into medicines
  from public.patient_medications m
  join lateral (
    select count(*) as n from public.medications_given g
    where g.medication_id = m.id and g.voided_at is null and g.not_given_reason is null
      and g.given_at > since
  ) counted on counted.n > 0
  left join lateral (
    select coalesce(m.dose_price,
                    (select pl.amount from public.price_list pl
                     where pl.kind = 'drug' and lower(trim(pl.item)) = lower(trim(m.medicine))
                     limit 1)) as price
  ) priced on true
  where m.patient_id = patient and m.voided_at is null and m.prescription_id is null;

  -- Prescriptions of the stay not on a bill: the payment if paid, else the
  -- doctor's prices.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'at', p.prescribed_at, 'paid', p.payment_id is not null,
           'drugs', (select string_agg(concat_ws(' ', i.drug, i.strength), ', ')
                     from public.prescription_items i where i.prescription_id = p.id),
           'amount', coalesce((select pay.amount from public.payments pay
                               where pay.id = p.payment_id and pay.voided_at is null),
                              (select sum(i.price) from public.prescription_items i
                               where i.prescription_id = p.id)))
         order by p.prescribed_at), '[]'::jsonb)
  into prescriptions
  from public.prescriptions p
  where p.patient_id = patient and p.status <> 'voided' and p.prescribed_at >= stay.admitted_at
    and not exists (select 1 from public.bills b
                    where b.patient_id = patient and b.status <> 'voided'
                      and p.id = any (b.covers_prescriptions));

  -- Lab tests of the stay not on a bill, the same way.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'at', r.requested_at, 'paid', r.payment_id is not null,
           'tests', array_to_string(r.tests, ', '),
           'amount', coalesce((select pay.amount from public.payments pay
                               where pay.id = r.payment_id and pay.voided_at is null),
                              (select sum(price.value::numeric)
                               from jsonb_each_text(coalesce(r.prices, '{}'::jsonb)) price)))
         order by r.requested_at), '[]'::jsonb)
  into labs
  from public.lab_requests r
  where r.patient_id = patient and r.status <> 'voided' and r.requested_at >= stay.admitted_at
    and not exists (select 1 from public.bills b
                    where b.patient_id = patient and b.status <> 'voided'
                      and r.id = any (b.covers_labs));

  -- The bills of this stay.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'at', b.created_at, 'status', b.status,
           'total', private.bill_total(b.id))
         order by b.created_at), '[]'::jsonb),
         coalesce(sum(private.bill_total(b.id)), 0)
  into bills, billed
  from public.bills b
  where b.admission_id = stay.id and b.status <> 'voided';

  -- Paid since admission: deposits, bills, and covered prescriptions and lab
  -- tests paid on their own (a bill's own payment is counted once, as a bill).
  select coalesce(sum(amount), 0) into deposits
  from public.payments
  where patient_id = patient and purpose = 'deposit' and voided_at is null
    and received_at >= stay.admitted_at;

  select coalesce(sum(pay.amount), 0) into bills_paid
  from public.bills b join public.payments pay on pay.id = b.payment_id
  where b.admission_id = stay.id and b.status = 'paid' and pay.voided_at is null;

  select coalesce(sum(pay.amount), 0) into paid_apart
  from public.payments pay
  where pay.voided_at is null and pay.purpose <> 'bill'
    and (pay.id in (select p.payment_id from public.prescriptions p, public.bills b
                    where b.admission_id = stay.id and b.status <> 'voided'
                      and p.id = any (b.covers_prescriptions))
      or pay.id in (select r.payment_id from public.lab_requests r, public.bills b
                    where b.admission_id = stay.id and b.status <> 'voided'
                      and r.id = any (b.covers_labs)));

  return jsonb_build_object(
    'admitted', true,
    'admission_id', stay.id,
    'admitted_at', stay.admitted_at,
    'medicines', medicines,
    'prescriptions', prescriptions,
    'labs', labs,
    'bills', bills,
    'billed', billed,
    'deposits', deposits,
    'paid', deposits + bills_paid + paid_apart,
    'balance', billed - (deposits + bills_paid + paid_apart)
  );
end;
$$;

create or replace FUNCTION private.admission_balance(stay_id bigint)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  stay public.admissions;
  billed numeric(12, 2);
  deposits numeric(12, 2);
  bills_paid numeric(12, 2);
  paid_apart numeric(12, 2);
begin
  select * into stay from public.admissions where id = stay_id;
  if not found then
    return null;
  end if;
  select coalesce(sum(private.bill_total(b.id)), 0)
  into billed
  from public.bills b where b.admission_id = stay.id and b.status <> 'voided';

  select coalesce(sum(amount), 0) into deposits
  from public.payments
  where patient_id = stay.patient_id and purpose = 'deposit' and voided_at is null
    and received_at >= stay.admitted_at
    and (stay.discharged_at is null or received_at <= stay.discharged_at);

  select coalesce(sum(pay.amount), 0) into bills_paid
  from public.bills b join public.payments pay on pay.id = b.payment_id
  where b.admission_id = stay.id and b.status = 'paid' and pay.voided_at is null;

  select coalesce(sum(pay.amount), 0) into paid_apart
  from public.payments pay
  where pay.voided_at is null and pay.purpose <> 'bill'
    and (pay.id in (select p.payment_id from public.prescriptions p, public.bills b
                    where b.admission_id = stay.id and b.status <> 'voided'
                      and p.id = any (b.covers_prescriptions))
      or pay.id in (select r.payment_id from public.lab_requests r, public.bills b
                    where b.admission_id = stay.id and b.status <> 'voided'
                      and r.id = any (b.covers_labs)));
  return billed - (deposits + bills_paid + paid_apart);
end;
$$;

create or replace FUNCTION private.debt_items()
 RETURNS TABLE(patient_id bigint, kind text, item_id bigint, at timestamp with time zone, words text, amount numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select b.patient_id, 'bill'::text, b.id, b.created_at,
         coalesce(b.note, 'Bill') as words,
         coalesce(private.bill_total(b.id), 0) as amount
  from public.bills b
  where b.status = 'awaiting_payment' and b.admission_id is null
    and b.created_at < now() - interval '1 day'
    and not exists (select 1 from public.admissions o where o.patient_id = b.patient_id and o.discharged_at is null)
    and not exists (select 1 from public.debt_writeoffs w where b.id = any (w.bills))
  union all
  select p.patient_id, 'prescription'::text, p.id, p.prescribed_at,
         coalesce((select string_agg(concat_ws(' ', i.drug, i.strength), ', ')
                   from public.prescription_items i where i.prescription_id = p.id), 'Prescription') as words,
         coalesce((select sum(i.price) from public.prescription_items i where i.prescription_id = p.id), 0) as amount
  from public.prescriptions p
  where p.status = 'awaiting_payment' and p.prescribed_at < now() - interval '1 day'
    and not exists (select 1 from public.admissions o where o.patient_id = p.patient_id and o.discharged_at is null)
    and not exists (select 1 from public.bills b where b.status <> 'voided' and p.id = any (b.covers_prescriptions))
    and not exists (select 1 from public.debt_writeoffs w where p.id = any (w.prescriptions))
  union all
  select r.patient_id, 'lab'::text, r.id, r.requested_at,
         array_to_string(r.tests, ', ') as words,
         coalesce((select sum(v.value::numeric) from jsonb_each_text(coalesce(r.prices, '{}'::jsonb)) v), 0) as amount
  from public.lab_requests r
  where r.status = 'awaiting_payment' and r.requested_at < now() - interval '1 day'
    and not exists (select 1 from public.admissions o where o.patient_id = r.patient_id and o.discharged_at is null)
    and not exists (select 1 from public.bills b where b.status <> 'voided' and r.id = any (b.covers_labs))
    and not exists (select 1 from public.debt_writeoffs w where r.id = any (w.labs));
$$;

create or replace FUNCTION private.pay_bill(bill bigint, lines jsonb, paid_by payment_mode)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  wanted public.bills;
  new_payment bigint;
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  -- Locked until this payment is saved, so two desks cannot both pay it.
  select * into wanted from public.bills where id = bill for update;
  if not found then
    raise exception 'No such bill' using errcode = '22023';
  end if;
  if wanted.status = 'voided' then
    return 'voided';
  end if;
  if wanted.status = 'paid' then
    return 'already_paid';
  end if;

  -- The lines are checked (a name, an amount above 0) and added up here.
  new_payment := private.record_payment_lines(wanted.patient_id, 'bill'::public.payment_purpose, lines, paid_by);
  update public.bills set status = 'paid', payment_id = new_payment where id = bill;

  -- Covered and still unpaid: paid now. Waiting for payment moves on, as
  -- pay_prescription and pay_lab_request_lines do.
  update public.prescriptions
     set payment_id = new_payment,
         status = case when status = 'awaiting_payment' then 'awaiting_dispense'::public.prescription_status else status end
   where id = any (wanted.covers_prescriptions) and payment_id is null and status <> 'voided';
  update public.lab_requests
     set payment_id = new_payment,
         status = case when status = 'awaiting_payment' then 'awaiting_test'::public.lab_status else status end
   where id = any (wanted.covers_labs) and payment_id is null and status <> 'voided';
  return 'paid';
end;
$$;

create or replace FUNCTION private.pay_bill_if_same(bill bigint, lines jsonb, paid_by payment_mode, amount_due numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  wanted public.bills;
  due numeric(12, 2);
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  -- A stay's bills are locked together, in one order, so a discount on any of
  -- them waits until this payment is saved.
  perform 1 from public.bills b
  where b.id = bill
     or (b.admission_id is not null
         and b.admission_id = (select admission_id from public.bills where id = bill))
  order by b.id for update;
  select * into wanted from public.bills where id = bill;
  if not found then
    raise exception 'No such bill' using errcode = '22023';
  end if;
  if wanted.status = 'awaiting_payment' then
    if exists (select 1 from public.admissions a
               where a.id = wanted.admission_id and a.discharged_at is null) then
      -- A stay pays its balance.
      due := (private.bill_statement(wanted.patient_id) ->> 'balance')::numeric;
    else
      due := private.bill_total(bill);
    end if;
    if amount_due is null or due <> round(amount_due, 2) then
      return 'changed';
    end if;
  end if;
  return private.pay_bill(bill, lines, paid_by);
end;
$$;

create or replace FUNCTION private.add_bill(patient bigint, lines jsonb, bill_note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  total numeric(12, 2);
  new_bill bigint;
  stay public.admissions;
  -- Which of the stay's lines the doctor kept on this bill (request 245).
  has_medicines boolean;
  has_take_home boolean;
  has_labs boolean;
begin
  if not (select private.sets_prices()) then
    raise exception 'Only a doctor or the matron adds a bill' using errcode = '42501';
  end if;
  if jsonb_typeof(lines) <> 'array' or jsonb_array_length(lines) not between 1 and 40 then
    raise exception 'Add between 1 and 40 lines' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(lines) line
    where coalesce(line ->> 'kind', '') not in (
            'professional_fee', 'nursing_fee', 'procedure_surgery', 'anaesthetics', 'oxygen',
            'phototherapy', 'blood_transfusion', 'delivery', 'episiotomy_repair',
            'bed_regular', 'bed_private', 'bed_vip', 'orals', 'injectable',
            'infusion_cannulation', 'consumables', 'antibiotics', 'take_home_drugs', 'others',
            'medicines_given', 'lab_tests',
            'procedure', 'operation', 'bed', 'consultation', 'dressing', 'catheter', 'other')
       or length(trim(coalesce(line ->> 'item', ''))) not between 2 and 120
       or coalesce((line ->> 'amount')::numeric, 0) <= 0
       or (line ->> 'amount')::numeric >= 100000000
  ) then
    raise exception 'Each line needs a kind, a name and an amount above 0' using errcode = '22023';
  end if;
  if bill_note is not null and length(bill_note) > 500 then
    raise exception 'The note is too long' using errcode = '22023';
  end if;
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;

  select sum(round((line ->> 'amount')::numeric, 2)) into total from jsonb_array_elements(lines) line;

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
                            covers_prescriptions, covers_labs)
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
                                  and r.id = any (b.covers_labs))), '{}')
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

create or replace FUNCTION private.set_bill_discount(bill bigint, amount numeric)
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
  if not (select private.is_admin()) then
    raise exception 'Only an admin gives a discount' using errcode = '42501';
  end if;
  select * into wanted from public.bills where id = bill for update;
  if not found then
    raise exception 'No such bill' using errcode = '22023';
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
  update public.bills
     set discount = given,
         discount_by = case when given = 0 then null else me end,
         discount_at = case when given = 0 then null else now() end
   where id = bill;
  return 'saved';
end;
$$;

create or replace FUNCTION private.void_bill(bill bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  wanted public.bills;
begin
  select * into wanted from public.bills where id = bill for update;
  if not found then
    raise exception 'No such bill' using errcode = '22023';
  end if;
  if wanted.created_by <> me or not (select private.is_active_staff()) then
    raise exception 'Only the person who made a bill can void it' using errcode = '42501';
  end if;
  if wanted.status = 'paid' then
    return 'already_paid';
  end if;
  if wanted.status = 'awaiting_payment' then
    update public.bills set status = 'voided', voided_by = me, voided_at = now() where id = bill;
  end if;
  return 'voided';
end;
$$;

create or replace FUNCTION private.make_standard_prices(prices jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if not ((select private.sets_prices()) or (select private.is_admin())) then
    raise exception 'Only a doctor, the matron or an admin sets standard prices' using errcode = '42501';
  end if;
  if jsonb_typeof(prices) <> 'array' or jsonb_array_length(prices) not between 1 and 40 then
    raise exception 'Choose between 1 and 40 prices' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(prices) price
    where coalesce(price ->> 'kind', '') not in ('drug', 'lab_test', 'procedure')
       or length(trim(coalesce(price ->> 'item', ''))) not between 2 and 120
       or coalesce((price ->> 'amount')::numeric, 0) <= 0
       or (price ->> 'amount')::numeric >= 100000000
  ) then
    raise exception 'Each price needs a drug, test or procedure and an amount above 0' using errcode = '22023';
  end if;

  insert into public.price_list (kind, item, amount, updated_by)
  select price ->> 'kind', trim(price ->> 'item'), round((price ->> 'amount')::numeric, 2), me
  from jsonb_array_elements(prices) price
  on conflict (kind, lower(trim(item))) do update
    set amount = excluded.amount, updated_by = me, updated_at = now()
    where public.price_list.amount is distinct from excluded.amount;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create or replace FUNCTION private.apply_due_prices()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  due record;
  applied integer := 0;
begin
  for due in
    select id from public.price_changes
    where status = 'waiting' and proposed_at <= now() - interval '72 hours'
    order by proposed_at
  loop
    perform private.make_price_standard(due.id, 'automatic', null);
    applied := applied + 1;
  end loop;
  return applied;
end;
$$;

create or replace FUNCTION private.pay_lab_request_lines(request bigint, lines jsonb, paid_by payment_mode)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  wanted public.lab_requests;
  new_payment bigint;
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  select * into wanted from public.lab_requests where id = request for update;
  if not found then
    raise exception 'No such lab request' using errcode = '22023';
  end if;
  if wanted.payment_id is not null or wanted.status = 'voided' then
    return 'already_paid';
  end if;
  new_payment := private.record_payment_lines(wanted.patient_id, 'lab_test', lines, paid_by);
  if wanted.status = 'awaiting_payment' then
    -- Waiting for payment: now the Lab may take the sample.
    update public.lab_requests set status = 'awaiting_test', payment_id = new_payment where id = request;
  else
    -- Sent straight to the Lab: only the money is recorded.
    update public.lab_requests set payment_id = new_payment where id = request;
  end if;
  return 'paid';
end;
$$;

create or replace FUNCTION private.pay_lab_request(request bigint, amount_paid numeric, paid_by payment_mode)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  wanted public.lab_requests;
  new_payment bigint;
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  if amount_paid is null or amount_paid <= 0 or amount_paid >= 100000000 then
    raise exception 'Type the amount paid in naira' using errcode = '22023';
  end if;

  select * into wanted from public.lab_requests where id = request for update;
  if not found then
    raise exception 'No such lab request' using errcode = '22023';
  end if;
  if wanted.status <> 'awaiting_payment' then
    return 'already_paid';
  end if;

  insert into public.payments (patient_id, amount, purpose, mode, description)
  values (wanted.patient_id, round(amount_paid, 2), 'lab_test', paid_by,
          'Lab: ' || array_to_string(wanted.tests, ', '))
  returning id into new_payment;

  update public.lab_requests
  set status = 'awaiting_test', payment_id = new_payment
  where id = request;
  return 'paid';
end;
$$;

create or replace FUNCTION private.pay_prescription(prescription bigint, lines jsonb, paid_by payment_mode)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  wanted public.prescriptions;
  new_payment bigint;
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  select * into wanted from public.prescriptions where id = prescription for update;
  if not found then
    raise exception 'No such prescription' using errcode = '22023';
  end if;
  if wanted.payment_id is not null or wanted.status = 'voided' then
    return 'already_paid';
  end if;
  new_payment := private.record_payment_lines(wanted.patient_id, 'drugs', lines, paid_by);
  if wanted.status = 'awaiting_payment' then
    -- Waiting for payment: now the Pharmacy may dispense.
    update public.prescriptions set status = 'awaiting_dispense', payment_id = new_payment
    where id = prescription;
  else
    -- Sent straight to the Pharmacy: only the money is recorded.
    update public.prescriptions set payment_id = new_payment where id = prescription;
  end if;
  return 'paid';
end;
$$;

create or replace FUNCTION private.take_payment(patient bigint, what payment_purpose, lines jsonb, paid_by payment_mode)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  total numeric(12, 2);
  wanted text;
  earlier bigint;
begin
  if not (select private.can_take_payment()) then
    raise exception 'Only the Front Desk can record payments' using errcode = '42501';
  end if;
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;
  if jsonb_typeof(lines) <> 'array' then
    raise exception 'Type a price for each line' using errcode = '22023';
  end if;

  -- Two taps at the same moment wait here for each other.
  perform pg_advisory_xact_lock(hashtext('take_payment:' || auth.uid()::text || ':' || patient));

  -- The same lines, purpose and mode for this patient by this person in the
  -- last 3 minutes: that payment, not a second one.
  select coalesce(sum(round((line ->> 'amount')::numeric, 2)), 0) into total
  from jsonb_array_elements(lines) line;
  select string_agg(trim(line ->> 'label') || '=' || round((line ->> 'amount')::numeric, 2), '|' order by trim(line ->> 'label'))
    into wanted from jsonb_array_elements(lines) line;
  select p.id into earlier
  from public.payments p
  where p.patient_id = patient
    and p.received_by = auth.uid()
    and p.purpose = what
    and p.mode = paid_by
    -- (The lines below already compare every amount; this is a quick
    -- first filter on the total.)
    and p.amount = total
    and p.voided_at is null
    and p.received_at > now() - interval '3 minutes'
    and (select string_agg(l.label || '=' || l.amount, '|' order by l.label)
           from public.payment_lines l where l.payment_id = p.id) = wanted
  order by p.received_at desc
  limit 1;
  if earlier is not null then
    return earlier;
  end if;

  return private.record_payment_lines(patient, what, lines, paid_by);
end;
$$;

drop function public.edit_bill(bigint, jsonb, text, numeric);
drop function private.edit_bill(bigint, jsonb, text, numeric);
drop function public.add_bill(bigint, jsonb, text, numeric);
drop function private.add_bill(bigint, jsonb, text, numeric);
drop function public.take_bill_deposit(bigint, numeric, public.payment_mode);
drop function private.take_bill_deposit(bigint, numeric, public.payment_mode);
drop function public.bill_to_pay(bigint);
drop function private.bill_to_pay(bigint);
drop function private.close_if_covered(bigint);
drop function private.bill_left(bigint);
drop function private.lock_bill(bigint);
drop function private.check_bill_lines(jsonb, text);
drop function private.card_price(bigint);
drop function private.standard_price(text, text);
drop function private.may_change_bill(uuid);
alter table public.bills drop column deposited;
alter table public.payments drop column for_bill;
drop table public.bill_edits;
