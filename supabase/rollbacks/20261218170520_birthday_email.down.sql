-- =============================================================================
-- Undo for 20261218170520_birthday_email.sql
--
-- Removes the birthday email: the Worker's three doors (public and hidden), the three private
-- functions, the daily cap and the birthday_emails table. The table holds only
-- a patient number, a day and a state for each email, no address and no words.
-- Dropping it loses that sending history, so on live this needs Anthony's yes.
-- It also puts back the birthday SMS rule as it was (it wished a baby on the
-- day of birth) and the vaccine template name rhema_vaccine_tomorrow_first.
-- =============================================================================

drop function if exists public.messenger_birthday_email_done(text, bigint, boolean, text);
drop function if exists public.messenger_birthday_email_claim(text);
drop function if exists public.messenger_birthday_emails_today(text);
drop function if exists messenger_door.birthday_email_done(text, bigint, boolean, text);
drop function if exists messenger_door.birthday_email_claim(text);
drop function if exists messenger_door.birthday_emails_today(text);
drop function if exists private.messenger_birthday_email_done(text, bigint, boolean, text);
drop function if exists private.messenger_birthday_email_claim(text);
drop function if exists private.messenger_birthday_emails_today(text);
drop function if exists private.birthday_email_cap();
drop table if exists public.birthday_emails;

update public.message_kinds
set wa_template_first = 'rhema_vaccine_tomorrow_first'
where key = 'vaccine_tomorrow' and wa_template_first = 'rhema_vaccine_tomorrow_first_b';

-- The function as 20261215013615_births_and_vaccines.sql left it.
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
  -- Each visit not given yet, for babies whose vaccines have started here.
  vaccine_due as (
    select b.id as patient_id, b.date_of_birth + v.age_days as due_on
    from public.patients b
    cross join public.vaccine_visits v
    where v.age_days > 0
      and exists (select 1 from public.vaccinations g where g.baby_id = b.id and g.voided_at is null)
      and not exists (select 1 from public.vaccinations g
                      where g.baby_id = b.id and g.visit_key = v.key and g.voided_at is null)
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
    -- A 29 February birthday is wished on 28 February in other years.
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
    union all
    select d.patient_id, 'vaccine_tomorrow', d.due_on from vaccine_due d
      where d.due_on - 1 = day
    union all
    select d.patient_id, 'vaccine_missed', d.due_on from vaccine_due d
      where d.due_on + 7 = day
    union all
    select r.patient_id, 'lab_ready', day from public.lab_requests r
      where r.status = 'completed'
        and (r.completed_at at time zone 'Africa/Lagos')::date = day
        and (r.requested_at at time zone 'Africa/Lagos')::date < day
        and not exists (select 1 from public.admissions s
                        where s.patient_id = r.patient_id and s.discharged_at is null)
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
