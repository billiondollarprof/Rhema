-- =============================================================================
-- Undo of 20261223231500_bill_checks_after_review.sql.
-- Puts back each function as 20261223202143 left it. No data is lost.
-- =============================================================================

drop function if exists public.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer);
drop function if exists private.edit_bill_if_same(bigint, jsonb, text, numeric, numeric, integer);

create or replace function private.lock_bill(the_bill bigint)
returns public.bills language plpgsql security definer set search_path = ''
as $$
declare
  wanted public.bills;
begin
  perform 1 from public.bills b
  where b.id = the_bill
     or (b.admission_id is not null
         and b.admission_id = (select admission_id from public.bills where id = the_bill))
  order by b.id for update;
  select * into wanted from public.bills where id = the_bill;
  if not found then
    raise exception 'No such bill' using errcode = '22023';
  end if;
  return wanted;
end;
$$;

create or replace function private.close_if_covered(the_bill bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  wanted public.bills;
  last_payment bigint;
begin
  select * into wanted from public.bills where id = the_bill;
  if private.bill_left(the_bill) > 0 then
    return;
  end if;
  if wanted.admission_id is null then
    update public.bills set status = 'paid' where id = the_bill and status = 'awaiting_payment';
    return;
  end if;
  if exists (select 1 from public.admissions where id = wanted.admission_id and discharged_at is null) then
    return;
  end if;
  select pay.id into last_payment
  from public.payments pay
  where pay.voided_at is null
    and (pay.for_bill in (select b.id from public.bills b where b.admission_id = wanted.admission_id)
         or pay.id in (select b.payment_id from public.bills b where b.admission_id = wanted.admission_id))
  order by pay.received_at desc, pay.id desc limit 1;
  update public.prescriptions
     set payment_id = last_payment,
         status = case when status = 'awaiting_payment' then 'awaiting_dispense'::public.prescription_status else status end
   where last_payment is not null and payment_id is null and status <> 'voided'
     and id in (select unnest(b.covers_prescriptions) from public.bills b
                where b.admission_id = wanted.admission_id and b.status = 'awaiting_payment');
  update public.lab_requests
     set payment_id = last_payment,
         status = case when status = 'awaiting_payment' then 'awaiting_test'::public.lab_status else status end
   where last_payment is not null and payment_id is null and status <> 'voided'
     and id in (select unnest(b.covers_labs) from public.bills b
                where b.admission_id = wanted.admission_id and b.status = 'awaiting_payment');
  update public.bills set status = 'paid'
   where admission_id = wanted.admission_id and status = 'awaiting_payment';
end;
$$;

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
  if wanted.admission_id is null and gross - given < wanted.deposited then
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

create or replace function private.edit_bill(bill bigint, lines jsonb, bill_note text, discount numeric)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  wanted public.bills;
  before jsonb;
  total numeric(12, 2);
  given numeric(12, 2) := round(coalesce(discount, 0), 2);
begin
  wanted := private.lock_bill(bill);
  if not (select private.may_change_bill(wanted.created_by)) then
    raise exception 'Only an admin, or the person who made the bill, changes it' using errcode = '42501';
  end if;
  if wanted.status = 'paid' then
    return 'already_paid';
  end if;
  if wanted.status = 'voided' then
    return 'voided';
  end if;
  perform private.check_bill_lines(lines, bill_note);
  -- The lines worked out from the stay come only with a new bill.
  if exists (
    select 1 from jsonb_array_elements(lines) line
    where line ->> 'kind' in ('medicines_given', 'take_home_drugs', 'lab_tests')
      and not exists (select 1 from public.bill_lines l where l.bill_id = bill and l.kind = line ->> 'kind')
      and wanted.admission_id is not null
  ) then
    raise exception 'That line comes only with a new bill' using errcode = '22023';
  end if;
  select sum(round((line ->> 'amount')::numeric, 2)) into total from jsonb_array_elements(lines) line;
  if given < 0 or given >= total then
    raise exception 'The discount must be less than the total' using errcode = '22023';
  end if;
  if wanted.admission_id is null and total - given < wanted.deposited then
    return 'below_deposit';
  end if;

  select jsonb_agg(jsonb_build_object('kind', l.kind, 'item', l.item, 'amount', l.amount) order by l.id)
  into before from public.bill_lines l where l.bill_id = bill;
  -- Nothing changed (a second tap too): nothing is written.
  if before = (select jsonb_agg(jsonb_build_object('kind', line ->> 'kind', 'item', trim(line ->> 'item'),
                                                   'amount', round((line ->> 'amount')::numeric, 2)) order by place)
               from jsonb_array_elements(lines) with ordinality as given_lines(line, place))
     and wanted.discount = given
     and wanted.note is not distinct from nullif(trim(bill_note), '') then
    return 'saved';
  end if;

  insert into public.bill_edits (bill_id, edited_by, lines_before, note_before, discount_before)
  values (bill, me, before, wanted.note, wanted.discount);
  delete from public.bill_lines where bill_id = bill;
  insert into public.bill_lines (bill_id, kind, item, amount)
  select bill, line ->> 'kind', trim(line ->> 'item'), round((line ->> 'amount')::numeric, 2)
  from jsonb_array_elements(lines) with ordinality as given_lines(line, place) order by place;
  update public.bills b
     set note = nullif(trim(bill_note), ''),
         discount = given,
         discount_by = case when given = 0 then null when given = wanted.discount then b.discount_by else me end,
         discount_at = case when given = 0 then null when given = wanted.discount then b.discount_at else now() end,
         -- A stay's line taken off: its doses, drugs or tests wait for the
         -- next bill again.
         medicines_until = case when exists (select 1 from public.bill_lines l where l.bill_id = bill and l.kind = 'medicines_given')
                                then b.medicines_until end,
         covers_prescriptions = case when exists (select 1 from public.bill_lines l where l.bill_id = bill and l.kind = 'take_home_drugs')
                                     then b.covers_prescriptions else '{}' end,
         covers_labs = case when exists (select 1 from public.bill_lines l where l.bill_id = bill and l.kind = 'lab_tests')
                            then b.covers_labs else '{}' end
   where b.id = bill;
  perform private.close_if_covered(bill);
  return 'saved';
end;
$$;

create or replace function private.void_bill(bill bigint)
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
  -- Money is already taken against it: it cannot vanish with the bill.
  if wanted.status = 'awaiting_payment' and wanted.deposited > 0 then
    return 'has_deposit';
  end if;
  if wanted.status = 'awaiting_payment' then
    update public.bills set status = 'voided', voided_by = me, voided_at = now() where id = bill;
  end if;
  return 'voided';
end;
$$;

CREATE OR REPLACE FUNCTION private.export_everything(pin text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  me uuid := (select auth.uid());
  pin_answer text;
  answer jsonb := '{}'::jsonb;
  one_table text;
  rows jsonb;
begin
  if not (select private.is_admin()) then
    raise exception 'Only an admin downloads the data' using errcode = '42501';
  end if;
  pin_answer := private.check_my_pin(pin);
  if pin_answer <> 'ok' then
    return jsonb_build_object('pin', pin_answer);
  end if;

  -- The hospital's own tables, one by one. Staff is done on its own below.
  foreach one_table in array array[
    'patients', 'families', 'rooms', 'queue_entries', 'medical_profiles',
    'allergies', 'conditions', 'vital_signs', 'vital_extras', 'nursing_notes',
    'consultation_notes', 'patient_medications', 'medications_given',
    'medication_status_log', 'antenatal_bookings', 'antenatal_tests',
    'antenatal_visits', 'previous_pregnancies', 'operation_consents',
    'lab_requests', 'lab_results', 'prescriptions', 'prescription_items',
    'payments', 'payment_lines', 'patient_files', 'medicine_list',
    'stock_moves', 'price_list', 'record_emails',
    -- Added 2026-12-17 (request 342): the records built since.
    'admissions', 'bills', 'bill_lines', 'chart_dispenses', 'debt_writeoffs',
    'pregnancies', 'births', 'vaccine_visits', 'vaccinations', 'media_consents',
    'patient_messages', 'message_queue', 'message_stops', 'staff_shifts',
    'website_links', 'website_words',
    -- Added 2026-12-22 (request 358).
    'patient_phones'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t', one_table)
    into rows;
    answer := answer || jsonb_build_object(one_table, rows);
  end loop;

  -- Staff, without the PIN or anything secret.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'full_name', full_name, 'email', email, 'role', role,
    'is_active', is_active, 'created_at', created_at
  )), '[]'::jsonb) into rows from public.staff;
  answer := answer || jsonb_build_object('staff', rows);

  insert into public.activity_log (actor_id, action, table_name, record_id)
  values (me, 'export', 'all_tables', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS'));

  return jsonb_build_object('pin', 'ok', 'tables', answer);
end;
$$;

drop function if exists private.below_deposits(bigint, numeric);
