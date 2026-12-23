-- Undo 20261222112841_patient_details_lock.sql: the lock and the other numbers go. The
-- main number of each patient stays on their card.

create or replace function private.export_everything(pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
    'website_links', 'website_words'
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

create or replace function private.messages_inbox()
returns table (phone text, names text, last_words text, last_button text, last_at timestamptz,
               last_direction text, unread bigint, can_answer boolean, stopped boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'Only the admin can read patients'' messages' using errcode = '42501';
  end if;
  return query
  select m.phone,
    (select string_agg(p.full_name, ', ' order by p.full_name) from public.patients p
      where p.phone = m.phone and p.voided_at is null),
    last_one.body, last_one.button, last_one.created_at, last_one.direction,
    count(*) filter (where m.direction = 'in' and m.read_at is null),
    max(m.created_at) filter (where m.direction = 'in' and m.channel = 'whatsapp') > now() - interval '24 hours',
    private.phone_stopped(m.phone)
  from public.patient_messages m
  cross join lateral (
    select body, button, created_at, direction from public.patient_messages l
    where l.phone = m.phone order by l.created_at desc, l.id desc limit 1
  ) last_one
  group by m.phone, last_one.body, last_one.button, last_one.created_at, last_one.direction
  having count(*) filter (where m.direction = 'in') > 0
  order by last_one.created_at desc
  limit 200;
end;
$$;

create or replace function private.patient_of_phone(given text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) = 1 then min(id) end
  from public.patients where phone = given and voided_at is null;
$$;

drop function public.add_patient_phone(bigint, text, boolean);
drop function private.add_patient_phone(bigint, text, boolean);
drop table public.patient_phones;
drop trigger patients_details_lock on public.patients;
drop function private.lock_patient_details();
alter table public.patients
  drop column name_saved_at,
  drop column birth_saved_at;
