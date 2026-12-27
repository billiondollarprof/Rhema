-- =============================================================================
-- Undo for 20261227185513_patient_details_two_edits.sql
--
-- The name and date of birth lock after 1 hour again, and the log of edits
-- goes. On live that loses what patients were first registered with, so it
-- needs Anthony's explicit yes in writing.
-- =============================================================================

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
    'patient_phones',
    -- Added 2026-12-23 (request 365).
    'bill_edits'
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

create or replace function private.lock_patient_details()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- True when a signed in person writes to the table from the app. The
  -- system's own functions run as their owner, not as this role.
  from_the_app boolean := current_user = 'authenticated';
begin
  if tg_op = 'INSERT' then
    -- The hour starts now, whatever the app says. (created_at itself is
    -- already set by private.guard_void_and_time.)
    if from_the_app then
      new.name_saved_at := null;
      new.birth_saved_at := null;
    end if;
    return new;
  end if;

  if from_the_app then
    if new.full_name is distinct from old.full_name
       and now() >= coalesce(old.name_saved_at, old.created_at) + interval '1 hour' then
      raise exception 'details locked: name' using errcode = '42501';
    end if;
    if old.date_of_birth is not null and new.date_of_birth is distinct from old.date_of_birth
       and now() >= coalesce(old.birth_saved_at, old.created_at) + interval '1 hour' then
      raise exception 'details locked: date of birth' using errcode = '42501';
    end if;
    if old.phone is not null and new.phone is distinct from old.phone
       and now() >= old.created_at + interval '1 hour' then
      raise exception 'details locked: phone' using errcode = '42501';
    end if;
  end if;

  -- An empty date of birth filled in, or a baby named: their own hour.
  if old.date_of_birth is null and new.date_of_birth is not null then
    new.birth_saved_at := now();
  end if;
  if not from_the_app and old.full_name like 'Baby of %'
     and new.full_name is distinct from old.full_name then
    new.name_saved_at := now();
  end if;
  return new;
end;
$$;

drop trigger patients_keep_edit on public.patients;
drop function private.keep_patient_edit();
drop function public.patient_details_log(bigint);
drop function private.patient_details_log(bigint);
drop table public.patient_details_edits;
