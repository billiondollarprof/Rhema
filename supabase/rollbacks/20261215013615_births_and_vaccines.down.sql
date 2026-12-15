-- =============================================================================
-- Undo 20261215013615_births_and_vaccines.sql: the public and private
-- functions, the 3 message kinds (with any queue rows for them), the 4
-- tables, and messages_due as it was in 20261214062417_messaging.sql.
-- Babies' files made by Baby born stay: they are patients now.
-- =============================================================================

-- ===== 1. The public doors =====
drop function if exists public.set_due_date(bigint, smallint, smallint, smallint);
drop function if exists public.end_pregnancy(bigint);
drop function if exists public.record_birth(bigint, date, time, jsonb);
drop function if exists public.record_vaccines(bigint, text, text[], date);
drop function if exists public.void_vaccines(bigint, text);
drop function if exists public.vaccines_state(bigint);
drop function if exists public.pregnancy_state(bigint);
drop function if exists public.births_due();
drop function if exists public.set_vaccine_visit(text, text[]);
drop function if exists public.tell_result_ready(bigint);

-- ===== 2. The private functions =====
drop function if exists private.set_due_date(bigint, smallint, smallint, smallint);
drop function if exists private.end_pregnancy(bigint);
drop function if exists private.record_birth(bigint, date, time, jsonb);
drop function if exists private.record_vaccines(bigint, text, text[], date);
drop function if exists private.void_vaccines(bigint, text);
drop function if exists private.vaccines_state(bigint);
drop function if exists private.pregnancy_state(bigint);
drop function if exists private.births_due();
drop function if exists private.set_vaccine_visit(text, text[]);
drop function if exists private.tell_result_ready(bigint);
drop function if exists private.check_record(bigint);

-- ===== 3. messages_due as before =====
create or replace function private.messages_due(day date)
returns table (patient_id bigint, kind text, about_on date)
language sql
stable
security definer
set search_path = ''
as $$
  with antenatal as (
    select distinct on (v.patient_id) v.patient_id, v.return_on, v.visit_on as set_on
    from public.antenatal_visits v
    where v.voided_at is null and v.return_on is not null
    order by v.patient_id, v.visit_on desc, v.id desc
  ),
  appointment as (
    select distinct on (n.patient_id) n.patient_id, n.come_back_on as return_on,
           (n.created_at at time zone 'Africa/Lagos')::date as set_on
    from public.consultation_notes n
    where n.voided_at is null and n.come_back_on is not null
    order by n.patient_id, n.created_at desc, n.id desc
  ),
  due as (
    select a.patient_id, 'antenatal_tomorrow' as kind, a.return_on as about_on from antenatal a
      where a.return_on - a.set_on >= 7 and a.return_on - 1 = day
    union all
    select a.patient_id, 'antenatal_today', a.return_on from antenatal a
      where a.return_on - a.set_on < 7 and a.return_on = day
    union all
    select p.patient_id, 'appointment_tomorrow', p.return_on from appointment p
      where p.return_on - p.set_on >= 7 and p.return_on - 1 = day
    union all
    select p.patient_id, 'appointment_today', p.return_on from appointment p
      where p.return_on - p.set_on < 7 and p.return_on = day
    union all
    select pt.id, 'birthday', day from public.patients pt
      where (extract(month from pt.date_of_birth), extract(day from pt.date_of_birth))
            = (extract(month from day), extract(day from day))
         or (extract(month from pt.date_of_birth) = 2 and extract(day from pt.date_of_birth) = 29
             and extract(month from day) = 2 and extract(day from day) = 28
             and extract(day from (make_date(extract(year from day)::int, 3, 1) - 1)) = 28)
    union all
    select s.patient_id, 'check_in', (s.discharged_at at time zone 'Africa/Lagos')::date
      from public.admissions s
      where s.discharged_at is not null
        and (s.discharged_at at time zone 'Africa/Lagos')::date = day - 3
  )
  select distinct d.patient_id, d.kind, d.about_on
  from due d
  join public.patients pt on pt.id = d.patient_id
  join public.message_kinds k on k.key = d.kind
  where pt.voided_at is null
    and pt.phone is not null
    and k.switched_on
    and not private.phone_stopped(pt.phone);
$$;
revoke execute on function private.messages_due(date) from public, anon, authenticated;

-- ===== 4. The 3 message kinds, and anything queued or said about them =====
delete from public.patient_messages where queue_id in
  (select id from public.message_queue where kind in ('vaccine_tomorrow', 'vaccine_missed', 'lab_ready'));
delete from public.message_queue where kind in ('vaccine_tomorrow', 'vaccine_missed', 'lab_ready');
delete from public.message_kinds where key in ('vaccine_tomorrow', 'vaccine_missed', 'lab_ready');

-- ===== 5. The tables =====
drop table if exists public.vaccinations;
drop table if exists public.vaccine_visits;
drop table if exists public.births;
drop table if exists public.pregnancies;
