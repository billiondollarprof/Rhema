-- =============================================================================
-- 085_messaging.sql: tests for messages to patients (requests 316, 317,
-- 2026-12-14).
--
-- What this proves:
--   1. Nobody can read or write the messaging tables directly.
--   2. The Worker's doors refuse without the shared secret.
--   3. "Come back on" must be after today and within a year.
--   4. Who is due: one reminder per appointment (the day before when set
--      7 or more days ahead, else the morning of the day), the newest date
--      only; birthdays (29 February too); the 3 day check-in; never a
--      stopped phone, a patient with no phone, or a switched off kind.
--   5. Filling the queue twice adds nothing; the first message is marked.
--   6. A claimed row is taken once; a phone stopped after queueing is
--      cancelled, never sent.
--   7. WhatsApp failed: SMS once. SMS failed: not reached. A status never
--      goes back. News that comes before the number is saved is not lost.
--   8. Quick replies: thumbs down asks; Stop (button or STOP by SMS) stops
--      the phone; the same message twice is kept once.
--   9. The front desk and the admin stop and start a patient's messages;
--      a nurse cannot; it is logged.
--  10. Only the admin reads the Messages place and answers, within 24
--      hours of the patient's last WhatsApp message; a double tap is one
--      answer; reading is logged.
--  11. Only the admin switches a kind on or off.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff, patients and the shared secret =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000851', 't085-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000852', 't085-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000853', 't085-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000854', 't085-doctor@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000851', 'T85 Admin',  't085-admin@test.rhema',  'admin'),
  ('00000000-0000-0000-0000-000000000852', 'T85 Desk',   't085-desk@test.rhema',   'front_desk'),
  ('00000000-0000-0000-0000-000000000853', 'T85 Nurse',  't085-nurse@test.rhema',  'nurse'),
  ('00000000-0000-0000-0000-000000000854', 'T85 Doctor', 't085-doctor@test.rhema', 'doctor');

delete from vault.secrets where name = 'rhema_push_secret';
select vault.create_secret('t085-secret-not-real-0123456789', 'rhema_push_secret');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000851"}', true);

-- Today in Lagos, and the made up patients. Each has its own phone.
create temporary table t (name text primary key, id bigint);
create temporary table d as select (now() at time zone 'Africa/Lagos')::date as today;
grant select on t, d to anon, authenticated;

with made as (
  insert into public.patients (full_name, date_of_birth, sex, phone) values
    ('Ante Far',     '1995-03-03', 'female', '08030008501'),
    ('Ante Near',    '1995-03-04', 'female', '08030008502'),
    ('Appt Far',     '1980-03-05', 'male',   '08030008503'),
    ('Appt Near',    '1980-03-06', 'male',   '08030008504'),
    ('Birthday Kid', (select today from d) - interval '20 years', 'male', '08030008505'),
    ('Leap Baby',    '2000-02-29', 'female', '08030008506'),
    ('Check In',     '1970-03-07', 'male',   '08030008507'),
    ('No Phone',     (select today from d) - interval '30 years', 'male', null),
    ('Stopped One',  (select today from d) - interval '40 years', 'male', '08030008509')
  returning id, full_name
)
insert into t select full_name, id from made;

insert into public.message_stops (phone, stopped, how) values ('08030008509', true, 'admin');


-- ===== 1. Nobody can read or write the messaging tables directly =====
do $$
declare
  tbl text;
begin
  foreach tbl in array array['public.message_kinds', 'public.message_stops', 'public.message_queue',
                              'public.patient_messages', 'public.message_early_news'] loop
    if has_table_privilege('anon', tbl, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
      raise exception 'FAIL 1: the public has rights on %', tbl;
    end if;
    if has_table_privilege('authenticated', tbl, 'INSERT, UPDATE, DELETE, TRUNCATE') then
      raise exception 'FAIL 1: signed in users can write %', tbl;
    end if;
  end loop;
  foreach tbl in array array['public.message_stops', 'public.message_queue',
                              'public.patient_messages', 'public.message_early_news'] loop
    if has_table_privilege('authenticated', tbl, 'SELECT') then
      raise exception 'FAIL 1: signed in users can read % directly', tbl;
    end if;
  end loop;
  if has_function_privilege('anon', 'private.messenger_claim(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.messenger_claim(text)', 'EXECUTE')
     or has_function_privilege('anon', 'private.messages_due(date)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.messages_due(date)', 'EXECUTE') then
    raise exception 'FAIL 1: the private messaging functions are open';
  end if;
  if has_function_privilege('anon', 'public.messages_inbox()', 'EXECUTE')
     or has_function_privilege('anon', 'private.set_patient_messages(bigint, boolean)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can call the staff messaging doors';
  end if;
end $$;
\echo 'PASS 1: nobody can read or write the messaging tables directly'


-- ===== 2. The Worker's doors refuse without the shared secret =====
set local role anon;
do $$
begin
  begin
    perform public.messenger_claim('wrong-secret-wrong-secret');
    raise exception 'FAIL 2: a wrong secret claimed a message';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_queue_today(null);
    raise exception 'FAIL 2: no secret filled the queue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_incoming('short', '2348030008501', 'whatsapp', 'x1', null, 'stop', null);
    raise exception 'FAIL 2: a wrong secret stopped a phone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_whatsapp_status('wrong-secret-wrong-secret', 'x', 'failed', null);
    raise exception 'FAIL 2: a wrong secret changed a status';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: the Worker''s doors refuse without the shared secret'


-- ===== 3. "Come back on" must be after today and within a year =====
do $$
declare
  p bigint := (select id from t where name = 'Appt Far');
  today date := (select today from d);
begin
  begin
    insert into public.consultation_notes (patient_id, complaint, written_by, come_back_on)
    values (p, 'Today', '00000000-0000-0000-0000-000000000854', today);
    raise exception 'FAIL 3: come back on today was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.consultation_notes (patient_id, complaint, written_by, come_back_on)
    values (p, 'Too far', '00000000-0000-0000-0000-000000000854', today + 400);
    raise exception 'FAIL 3: come back on in 400 days was accepted';
  exception when check_violation then null;
  end;
end $$;
\echo 'PASS 3: come back on must be after today and within a year'


-- ===== 4. Who is due =====
-- Antenatal set 10 days ahead (day before), antenatal set 3 days ahead
-- (morning of), appointments the same, an older appointment replaced by a
-- newer one, a discharge 3 days ago, birthdays.
do $$
declare
  today date := (select today from d);
  far   date := today + 10;
  near  date := today + 3;
begin
  insert into public.antenatal_visits (patient_id, visit_on, remark, return_on, recorded_by)
  values ((select id from t where name = 'Ante Far'),  today, 'Well', far,  '00000000-0000-0000-0000-000000000853'),
         ((select id from t where name = 'Ante Near'), today, 'Well', near, '00000000-0000-0000-0000-000000000853');

  insert into public.consultation_notes (patient_id, complaint, written_by, come_back_on, created_at)
  values ((select id from t where name = 'Appt Far'),  'Review', '00000000-0000-0000-0000-000000000854', far,  now()),
         ((select id from t where name = 'Appt Near'), 'Old date', '00000000-0000-0000-0000-000000000854', today + 20, now() - interval '1 hour'),
         ((select id from t where name = 'Appt Near'), 'Review', '00000000-0000-0000-0000-000000000854', near, now());

  insert into public.admissions (patient_id, admitted_at, admitted_by, discharged_at, discharged_by)
  values ((select id from t where name = 'Check In'), now() - interval '6 days', '00000000-0000-0000-0000-000000000853',
          ((today - 3)::timestamp + time '12:00') at time zone 'Africa/Lagos', '00000000-0000-0000-0000-000000000853');

  update public.message_kinds set switched_on = true;

  -- The day before the far ones: both "tomorrow" reminders, nothing else for them.
  if (select count(*) from private.messages_due(far - 1) x
      where x.patient_id in (select id from t where name in ('Ante Far', 'Appt Far'))
        and x.kind in ('antenatal_tomorrow', 'appointment_tomorrow') and x.about_on = far) <> 2 then
    raise exception 'FAIL 4: a far appointment did not get its day before reminder';
  end if;
  if exists (select 1 from private.messages_due(far) x
             where x.patient_id in (select id from t where name in ('Ante Far', 'Appt Far'))) then
    raise exception 'FAIL 4: a far appointment got a second reminder on the day';
  end if;

  -- The near ones: only the morning of the day.
  if exists (select 1 from private.messages_due(near - 1) x
             where x.patient_id in (select id from t where name in ('Ante Near', 'Appt Near'))) then
    raise exception 'FAIL 4: a near appointment got a day before reminder';
  end if;
  if (select count(*) from private.messages_due(near) x
      where x.patient_id in (select id from t where name in ('Ante Near', 'Appt Near'))
        and x.kind in ('antenatal_today', 'appointment_today')) <> 2 then
    raise exception 'FAIL 4: a near appointment did not get its morning reminder';
  end if;

  -- The older appointment (20 days) was replaced by the newer one.
  if exists (select 1 from private.messages_due(today + 19) x
             where x.patient_id = (select id from t where name = 'Appt Near')) then
    raise exception 'FAIL 4: an old appointment date still sends';
  end if;

  -- Birthday today; the check-in 3 days after discharge.
  if not exists (select 1 from private.messages_due(today) x
                 where x.patient_id = (select id from t where name = 'Birthday Kid') and x.kind = 'birthday') then
    raise exception 'FAIL 4: no birthday wish';
  end if;
  if not exists (select 1 from private.messages_due(today) x
                 where x.patient_id = (select id from t where name = 'Check In') and x.kind = 'check_in') then
    raise exception 'FAIL 4: no check-in 3 days after discharge';
  end if;
  if exists (select 1 from private.messages_due(today - 1) x
             where x.patient_id = (select id from t where name = 'Check In')) then
    raise exception 'FAIL 4: a check-in on the wrong day';
  end if;

  -- 29 February: on 28 February in 2027, on 29 February in 2028, never 1 March.
  if not exists (select 1 from private.messages_due('2027-02-28') x
                 where x.patient_id = (select id from t where name = 'Leap Baby')) then
    raise exception 'FAIL 4: no leap year birthday on 28 February';
  end if;
  if exists (select 1 from private.messages_due('2028-02-28') x
             where x.patient_id = (select id from t where name = 'Leap Baby')) then
    raise exception 'FAIL 4: a leap year birthday on 28 February in a leap year';
  end if;
  if not exists (select 1 from private.messages_due('2028-02-29') x
                 where x.patient_id = (select id from t where name = 'Leap Baby')) then
    raise exception 'FAIL 4: no birthday on 29 February in a leap year';
  end if;

  -- Never: no phone, a stopped phone, a switched off kind.
  if exists (select 1 from private.messages_due(today) x
             where x.patient_id in (select id from t where name in ('No Phone', 'Stopped One'))) then
    raise exception 'FAIL 4: a message for no phone or a stopped phone';
  end if;
  update public.message_kinds set switched_on = false where key = 'birthday';
  if exists (select 1 from private.messages_due(today) x where x.kind = 'birthday') then
    raise exception 'FAIL 4: a switched off kind is due';
  end if;
  update public.message_kinds set switched_on = true where key = 'birthday';
end $$;
\echo 'PASS 4: one reminder per appointment, birthdays, the check-in, never a stopped phone'


-- ===== 5. Filling the queue twice adds nothing; the first message is marked =====
set local role anon;
do $$
declare
  first_run  integer;
  second_run integer;
begin
  first_run  := public.messenger_queue_today('t085-secret-not-real-0123456789');
  second_run := public.messenger_queue_today('t085-secret-not-real-0123456789');
  if first_run < 2 then
    raise exception 'FAIL 5: the queue was not filled (% rows)', first_run;
  end if;
  if second_run <> 0 then
    raise exception 'FAIL 5: filling the queue twice added % rows', second_run;
  end if;
end $$;
reset role;
do $$
begin
  if not (select first_message from public.message_queue
          where patient_id = (select id from t where name = 'Birthday Kid')) then
    raise exception 'FAIL 5: the first message is not marked';
  end if;
end $$;
\echo 'PASS 5: filling the queue twice adds nothing; the first message is marked'


-- ===== 6. A claimed row is taken once; a stopped phone is cancelled =====
-- Only this test's rows: anything else waiting today is put aside.
update public.message_queue set send_on = send_on - 1000
where patient_id not in (select id from t) and status = 'waiting';
insert into public.message_stops (phone, stopped, how) values ('08030008507', true, 'whatsapp');
create temporary table claimed (n int, body jsonb);
grant all on claimed to anon;
set local role anon;
insert into claimed select 1, public.messenger_claim('t085-secret-not-real-0123456789');
insert into claimed select 2, public.messenger_claim('t085-secret-not-real-0123456789');
insert into claimed select 3, public.messenger_claim('t085-secret-not-real-0123456789');
reset role;
do $$
begin
  if (select count(distinct body ->> 'id') from claimed where body is not null) <> 1 then
    raise exception 'FAIL 6: expected exactly one message to send, got %',
      (select string_agg(coalesce(body::text, 'null'), ' | ') from claimed);
  end if;
  if (select body ->> 'to' from claimed where n = 1) <> '2348030008505'
     or (select body ->> 'channel' from claimed where n = 1) <> 'sms' then
    raise exception 'FAIL 6: the birthday went to the wrong place: %', (select body from claimed where n = 1);
  end if;
  if (select status from public.message_queue where patient_id = (select id from t where name = 'Check In')) <> 'cancelled' then
    raise exception 'FAIL 6: a message to a phone stopped after queueing was not cancelled';
  end if;
  if (select status from public.message_queue where patient_id = (select id from t where name = 'Birthday Kid')) <> 'sms_sending' then
    raise exception 'FAIL 6: a claimed message is not marked as sending';
  end if;
end $$;
\echo 'PASS 6: a claimed row is taken once; a phone stopped after queueing is cancelled'


-- ===== 7. Failed WhatsApp: SMS once. A status never goes back. =====
-- Two WhatsApp messages: one fails after it is sent, one fails before its
-- number is saved.
insert into public.message_queue (patient_id, kind, about_on, send_on, status, claimed_at)
values ((select id from t where name = 'Ante Far'),  'antenatal_tomorrow', (select today from d) + 50, (select today from d), 'sending', now()),
       ((select id from t where name = 'Appt Far'),  'appointment_tomorrow', (select today from d) + 50, (select today from d), 'sending', now()),
       ((select id from t where name = 'Ante Near'), 'antenatal_today', (select today from d) + 50, (select today from d), 'sending', now());
create temporary table q7 as
  select name, q.id from public.message_queue q join t on t.id = q.patient_id
  where q.about_on = (select today from d) + 50;
grant select on q7 to anon;
create temporary table r7 (step text, body jsonb);
grant all on r7 to anon;

set local role anon;
-- Ante Far: sent, read, then a late "delivered" must not move it back.
insert into r7 select 'a1', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Ante Far'), true, 'wamid.A', null);
insert into r7 select 'a2', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.A', 'read', null);
insert into r7 select 'a3', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.A', 'delivered', null);
insert into r7 select 'a4', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.A', 'failed', '131026');
-- Appt Far: sent, then failed twice: SMS once.
insert into r7 select 'b1', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Appt Far'), true, 'wamid.B', null);
insert into r7 select 'b2', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.B', 'failed', '131026');
insert into r7 select 'b3', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.B', 'failed', '131026');
insert into r7 select 'b4', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Appt Far'), true, 'sms-B', null);
insert into r7 select 'b5', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Appt Far'), true, 'sms-B2', null);
-- Ante Near: "failed" arrives before the number is saved.
insert into r7 select 'c1', public.messenger_whatsapp_status('t085-secret-not-real-0123456789', 'wamid.C', 'failed', '131026');
insert into r7 select 'c2', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Ante Near'), true, 'wamid.C', null);
insert into r7 select 'c3', public.messenger_sent('t085-secret-not-real-0123456789', (select id from q7 where name = 'Ante Near'), false, null, 'no credit');
reset role;
do $$
begin
  if (select status from public.message_queue where id = (select id from q7 where name = 'Ante Far')) <> 'read'
     or (select body ->> 'result' from r7 where step = 'a4') <> 'already' then
    raise exception 'FAIL 7: a read message moved back or failed after reading';
  end if;
  if (select body ->> 'result' from r7 where step = 'b2') <> 'send_sms'
     or (select body ->> 'result' from r7 where step = 'b3') <> 'already'
     or (select body ->> 'to' from r7 where step = 'b2') <> '2348030008503' then
    raise exception 'FAIL 7: a failed WhatsApp did not turn into one SMS: % / %',
      (select body from r7 where step = 'b2'), (select body from r7 where step = 'b3');
  end if;
  if (select status from public.message_queue where id = (select id from q7 where name = 'Appt Far')) <> 'sms_sent'
     or (select sms_id from public.message_queue where id = (select id from q7 where name = 'Appt Far')) <> 'sms-B'
     or (select body ->> 'result' from r7 where step = 'b5') <> 'already' then
    raise exception 'FAIL 7: the SMS was not recorded once';
  end if;
  if (select body ->> 'result' from r7 where step = 'c2') <> 'send_sms' then
    raise exception 'FAIL 7: a failure that came before the number was saved was lost: %', (select body from r7 where step = 'c2');
  end if;
  if (select status from public.message_queue where id = (select id from q7 where name = 'Ante Near')) <> 'not_reached' then
    raise exception 'FAIL 7: a refused SMS is not "not reached"';
  end if;
end $$;
set local role anon;
select public.messenger_sms_status('t085-secret-not-real-0123456789', 'sms-B', false, 'Rejected');
select public.messenger_sms_status('t085-secret-not-real-0123456789', 'sms-B', true, null);
reset role;
do $$
begin
  if (select status from public.message_queue where id = (select id from q7 where name = 'Appt Far')) <> 'not_reached' then
    raise exception 'FAIL 7: a failed SMS report was not kept, or a late "delivered" undid it';
  end if;
end $$;
\echo 'PASS 7: WhatsApp failed goes by SMS once; SMS failed is not reached; nothing goes back'


-- ===== 8. Quick replies =====
create temporary table r8 (step text, body jsonb);
grant all on r8 to anon;
set local role anon;
insert into r8 select 'like',    public.messenger_incoming('t085-secret-not-real-0123456789', '2348030008501', 'whatsapp', 'in.1', null, 'like', 'wamid.A');
insert into r8 select 'down',    public.messenger_incoming('t085-secret-not-real-0123456789', '2348030008501', 'whatsapp', 'in.2', null, 'dislike', 'wamid.A');
insert into r8 select 'again',   public.messenger_incoming('t085-secret-not-real-0123456789', '2348030008501', 'whatsapp', 'in.2', null, 'dislike', 'wamid.A');
insert into r8 select 'stop',    public.messenger_incoming('t085-secret-not-real-0123456789', '+234 803 000 8501', 'whatsapp', 'in.3', null, 'stop', null);
insert into r8 select 'smsstop', public.messenger_incoming('t085-secret-not-real-0123456789', '2348030008502', 'sms', 'in.4', ' Stop ', null, null);
insert into r8 select 'text',    public.messenger_incoming('t085-secret-not-real-0123456789', '2348030008504', 'whatsapp', 'in.5', 'Can I come on Friday?', null, null);
reset role;
do $$
begin
  if (select body ->> 'reply' from r8 where step = 'down') <> 'ask_stop' then
    raise exception 'FAIL 8: a thumbs down did not ask about stopping';
  end if;
  if (select body ->> 'result' from r8 where step = 'again') <> 'already'
     or (select count(*) from public.patient_messages where provider_id = 'in.2') <> 1 then
    raise exception 'FAIL 8: the same reply was kept twice';
  end if;
  if (select body ->> 'reply' from r8 where step = 'stop') <> 'stopped'
     or not private.phone_stopped('08030008501') then
    raise exception 'FAIL 8: Stop did not stop the phone';
  end if;
  if not private.phone_stopped('08030008502') then
    raise exception 'FAIL 8: STOP by SMS did not stop the phone';
  end if;
  if (select queue_id from public.patient_messages where provider_id = 'in.1')
     <> (select id from q7 where name = 'Ante Far') then
    raise exception 'FAIL 8: a quick reply is not tied to its message';
  end if;
  if exists (select 1 from private.messages_due((select today from d) + 9) x
             where x.patient_id = (select id from t where name = 'Ante Far')) then
    raise exception 'FAIL 8: a stopped phone is still due a message';
  end if;
end $$;
\echo 'PASS 8: thumbs down asks; Stop stops the phone; the same reply is kept once'


-- ===== 9. The front desk and the admin stop and start; a nurse cannot =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000853"}', true);
do $$
begin
  perform private.set_patient_messages((select id from t where name = 'Appt Far'), true);
  raise exception 'FAIL 9: a nurse stopped a patient''s messages';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000852"}', true);
do $$
begin
  if private.set_patient_messages((select id from t where name = 'Appt Far'), true) <> 'stopped' then
    raise exception 'FAIL 9: the front desk could not stop messages';
  end if;
  if not (public.patient_messages_state((select id from t where name = 'Appt Far')) ->> 'stopped')::boolean then
    raise exception 'FAIL 9: the file does not show the stop';
  end if;
  if private.set_patient_messages((select id from t where name = 'No Phone'), true) <> 'no_phone' then
    raise exception 'FAIL 9: a patient with no phone was stopped';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000851"}', true);
do $$
begin
  if private.set_patient_messages((select id from t where name = 'Appt Far'), false) <> 'started' then
    raise exception 'FAIL 9: the admin could not start messages again';
  end if;
end $$;
reset role;
do $$
begin
  if private.phone_stopped('08030008503') then
    raise exception 'FAIL 9: start did not start';
  end if;
  if (select count(*) from public.activity_log
      where table_name = 'message_stops' and patient_id = (select id from t where name = 'Appt Far')) <> 2 then
    raise exception 'FAIL 9: stop and start are not in the activity log';
  end if;
end $$;
\echo 'PASS 9: the front desk and the admin stop and start; a nurse cannot; it is logged'


-- ===== 10. Only the admin reads and answers =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000852"}', true);
do $$
begin
  begin
    perform public.messages_inbox();
    raise exception 'FAIL 10: the front desk read the Messages place';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messages_thread('08030008504');
    raise exception 'FAIL 10: the front desk read a conversation';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messages_answer_start('08030008504', 'Yes, come on Friday');
    raise exception 'FAIL 10: the front desk answered a patient';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000851"}', true);
do $$
declare
  first_try  jsonb;
  second_try jsonb;
begin
  if not exists (select 1 from public.messages_inbox() i
                 where i.phone = '08030008504' and i.unread = 1 and i.can_answer and i.names = 'Appt Near') then
    raise exception 'FAIL 10: the Messages place does not show the new message';
  end if;
  if (select count(*) from public.messages_thread('08030008504')) <> 1 then
    raise exception 'FAIL 10: the conversation is not shown';
  end if;
  if exists (select 1 from public.messages_inbox() i where i.phone = '08030008504' and i.unread > 0) then
    raise exception 'FAIL 10: opening the conversation did not mark it read';
  end if;
  first_try  := public.messages_answer_start('08030008504', 'Yes, come on Friday');
  second_try := public.messages_answer_start('08030008504', 'Yes, come on Friday');
  if first_try ->> 'result' <> 'send' or first_try ->> 'to' <> '2348030008504' then
    raise exception 'FAIL 10: the admin could not answer: %', first_try;
  end if;
  if second_try ->> 'result' <> 'already' then
    raise exception 'FAIL 10: a double tap sent two answers';
  end if;
  if public.messages_answer_result((first_try ->> 'id')::bigint, 'wamid.R') <> 'done' then
    raise exception 'FAIL 10: the answer was not recorded as sent';
  end if;
  -- A phone that never wrote on WhatsApp in the last 24 hours.
  if public.messages_answer_start('08030008503', 'Hello') ->> 'result' <> 'window_closed' then
    raise exception 'FAIL 10: an answer outside the 24 hours was allowed';
  end if;
end $$;
reset role;
-- The patient's message from 2 days ago: the window is closed.
update public.patient_messages set created_at = now() - interval '2 days' where provider_id = 'in.5';
set local role authenticated;
do $$
begin
  if public.messages_answer_start('08030008504', 'Another answer') ->> 'result' <> 'window_closed' then
    raise exception 'FAIL 10: an answer after 24 hours was allowed';
  end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.activity_log
                 where table_name = 'patient_messages' and action = 'read'
                   and patient_id = (select id from t where name = 'Appt Near')) then
    raise exception 'FAIL 10: reading a conversation is not logged';
  end if;
end $$;
\echo 'PASS 10: only the admin reads and answers, within 24 hours, once per tap; reading is logged'


-- ===== 11. Only the admin switches a kind on or off =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000852"}', true);
do $$
begin
  perform private.set_message_kind('birthday', false, 'sms');
  raise exception 'FAIL 11: the front desk switched a kind';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000851"}', true);
do $$
begin
  if private.set_message_kind('birthday', false, 'whatsapp') <> 'done' then
    raise exception 'FAIL 11: the admin could not switch a kind';
  end if;
  if private.set_message_kind('birthday', false, 'pigeon') <> 'bad_channel' then
    raise exception 'FAIL 11: a made up channel was accepted';
  end if;
end $$;
reset role;
do $$
begin
  if (select switched_on or channel <> 'whatsapp' from public.message_kinds where key = 'birthday') then
    raise exception 'FAIL 11: the switch did not take';
  end if;
end $$;
\echo 'PASS 11: only the admin switches a kind on or off'

rollback;
