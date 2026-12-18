-- =============================================================================
-- 097_birthday_email.sql: tests for the birthday email (request 352,
-- 2026-12-18).
--
-- What this proves:
--   1. Nobody can read or write birthday_emails directly, and the private
--      functions are not open to the app.
--   2. The Worker's doors refuse without the shared secret.
--   3. Who is listed: a patient with a birthday today and an email; a baby
--      gets the mother's email; never a patient with no email, a stopped
--      phone, a voided file, or a baby born today.
--   4. The cap: at most 50 for the Lagos day, antenatal mothers and babies
--      born here first; filling again adds nothing; nothing carries over.
--   5. The Worker takes antenatal mothers and babies first, each row once;
--      a baby's email goes to the mother's address.
--   6. A patient stopped after listing is cancelled, never sent.
--   7. Done marks sent or failed once, and never moves back.
--   8. The birthday SMS is not sent on the day of birth, but is a year on.
--   9. The vaccine reminder's first message uses the corrected template.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: a made up admin, the shared secret, made up patients =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000971', 't097-admin@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000971', 'T97 Admin', 't097-admin@test.rhema', 'admin');

delete from vault.secrets where name = 'rhema_push_secret';
select vault.create_secret('t097-secret-not-real-0123456789', 'rhema_push_secret');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000971"}', true);

create temporary table t (name text primary key, id bigint);
create temporary table d as select (now() at time zone 'Africa/Lagos')::date as today;
grant select on t, d to anon, authenticated;

-- Named patients first (so their numbers are lower than the bulk ones).
with made as (
  insert into public.patients (full_name, date_of_birth, sex, phone, email) values
    ('Plain Kid',   (select today from d) - interval '20 years', 'male',   '08030009701', 'plain.kid@test.rhema'),
    ('Mum Ante',    (select today from d) - interval '28 years', 'female', '08030009702', 'mum.ante@test.rhema'),
    ('No Email',    (select today from d) - interval '30 years', 'male',   '08030009703', null),
    ('Stopped One', (select today from d) - interval '40 years', 'male',   '08030009704', 'stopped@test.rhema'),
    ('Voided One',  (select today from d) - interval '35 years', 'male',   '08030009705', 'voided@test.rhema'),
    ('Born Today',  (select today from d),                        'female', '08030009706', 'born.today@test.rhema'),
    ('Baby Year',   (select today from d) - interval '1 year',    'female', '08030009706', null)
  returning id, full_name
)
insert into t select full_name, id from made;

-- The mother has a pregnancy; the baby is born here to the mother.
insert into public.pregnancies (mother_id, gone_months, due_on, state)
  select id, 5, (select today from d) + 120, 'expecting' from t where name = 'Mum Ante';
-- A second mother for the baby, with an email, and the birth record.
insert into public.patients (full_name, date_of_birth, sex, phone, email)
  values ('Mum Of Baby', (select today from d) - interval '27 years', 'female', '08030009707', 'mum.of.baby@test.rhema');
insert into t select full_name, id from public.patients where full_name = 'Mum Of Baby';
insert into public.pregnancies (mother_id, gone_months, due_on, state, ended_on)
  select id, 9, (select today from d) - interval '1 year', 'delivered', (select today from d) - interval '1 year'
  from t where name = 'Mum Of Baby';
insert into public.births (pregnancy_id, mother_id, baby_id, born_on, sex)
  select g.id, g.mother_id, (select id from t where name = 'Baby Year'), (select today from d) - interval '1 year', 'female'
  from public.pregnancies g where g.mother_id = (select id from t where name = 'Mum Of Baby');

update public.message_kinds set switched_on = true where key = 'birthday';
update public.patients set voided_at = now(), void_reason = 'test' where id = (select id from t where name = 'Voided One');
insert into public.message_stops (phone, stopped, how) values ('08030009704', true, 'admin');

-- 60 more people with a birthday today and an email, to go past the cap.
insert into public.patients (full_name, date_of_birth, sex, phone, email)
select 'Bulk ' || n, (select today from d) - interval '25 years', 'male',
       '0803000' || lpad((9800 + n)::text, 4, '0'), 'bulk' || n || '@test.rhema'
from generate_series(1, 60) n;

-- An antenatal mother created AFTER the bulk patients, so her number is the
-- highest: she must still be listed and taken first.
with late as (
  insert into public.patients (full_name, date_of_birth, sex, phone, email)
  values ('Late Mum', (select today from d) - interval '31 years', 'female', '08030009799', 'late.mum@test.rhema')
  returning id, full_name
)
insert into t select full_name, id from late;
insert into public.pregnancies (mother_id, gone_months, due_on, state)
  select id, 3, (select today from d) + 200, 'expecting' from t where name = 'Late Mum';


-- ===== 1. Nobody can read or write the table directly =====
do $$
begin
  if has_table_privilege('anon', 'public.birthday_emails', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: the public has rights on birthday_emails';
  end if;
  if has_table_privilege('authenticated', 'public.birthday_emails', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL 1: signed in users have rights on birthday_emails';
  end if;
  if has_function_privilege('authenticated', 'private.messenger_birthday_emails_today(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.messenger_birthday_email_claim(text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.messenger_birthday_email_done(text, bigint, boolean, text)', 'EXECUTE') then
    raise exception 'FAIL 1: the private functions are open to signed in users';
  end if;
end $$;
\echo 'PASS 1: nobody can read or write the table directly'


-- ===== 2. The doors refuse without the shared secret =====
do $$
begin
  begin
    perform public.messenger_birthday_emails_today('wrong-secret-0123456789');
    raise exception 'FAIL 2: fill accepted a wrong secret';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_birthday_email_claim('wrong-secret-0123456789');
    raise exception 'FAIL 2: claim accepted a wrong secret';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_birthday_email_done('wrong-secret-0123456789', 1, true, null);
    raise exception 'FAIL 2: done accepted a wrong secret';
  exception when insufficient_privilege then null;
  end;
end $$;
\echo 'PASS 2: the doors refuse without the shared secret'


-- ===== 3 and 4. Who is listed, and the cap =====
create temporary table r (name text primary key, val jsonb);
grant select on r to anon, authenticated;
insert into r values ('first_fill', to_jsonb(public.messenger_birthday_emails_today('t097-secret-not-real-0123456789')));

do $$
declare
  today date := (select today from d);
  n integer;
begin
  select count(*) into n from public.birthday_emails where send_on = today;
  if n <> 50 then raise exception 'FAIL 4: expected 50 emails for the day, found %', n; end if;

  if not exists (select 1 from public.birthday_emails e join t on t.id = e.patient_id and t.name = 'Mum Ante' and e.priority = 1) then
    raise exception 'FAIL 4: the antenatal mother is not listed first';
  end if;
  if not exists (select 1 from public.birthday_emails e join t on t.id = e.patient_id and t.name = 'Late Mum' and e.priority = 1) then
    raise exception 'FAIL 4: an antenatal mother with a high number was cut by the cap';
  end if;
  if not exists (select 1 from public.birthday_emails e join t on t.id = e.patient_id and t.name = 'Baby Year' and e.priority = 1) then
    raise exception 'FAIL 3: the baby born here is not listed, with the mother''s email';
  end if;
  if not exists (select 1 from public.birthday_emails e join t on t.id = e.patient_id and t.name = 'Plain Kid' and e.priority = 2) then
    raise exception 'FAIL 3: an ordinary patient with an email is not listed';
  end if;

  if exists (select 1 from public.birthday_emails e join t on t.id = e.patient_id
             where t.name in ('No Email', 'Stopped One', 'Voided One', 'Born Today')) then
    raise exception 'FAIL 3: a patient with no email, a stopped phone, a voided file or born today was listed';
  end if;

  -- The extra people are not listed, and are not carried to tomorrow.
  select count(*) into n from public.birthday_emails e join public.patients p on p.id = e.patient_id where p.full_name like 'Bulk %';
  if n > 47 then raise exception 'FAIL 4: more bulk patients listed than the cap allows'; end if;
end $$;
\echo 'PASS 3: only the right people are listed'
\echo 'PASS 4: 50 a day at most, antenatal mothers and babies born here first'

-- Filling again adds nothing.
insert into r values ('second_fill', to_jsonb(public.messenger_birthday_emails_today('t097-secret-not-real-0123456789')));
do $$
begin
  if (select val from r where name = 'second_fill') <> '0'::jsonb then
    raise exception 'FAIL 4: filling again added %', (select val from r where name = 'second_fill');
  end if;
  if (select count(*) from public.birthday_emails) <> 50 then raise exception 'FAIL 4: the count changed after a second fill'; end if;
end $$;
\echo 'PASS 4b: filling again adds nothing'


-- ===== 5. The Worker takes antenatal mothers and babies first =====
insert into r values ('c1', public.messenger_birthday_email_claim('t097-secret-not-real-0123456789'));
insert into r values ('c2', public.messenger_birthday_email_claim('t097-secret-not-real-0123456789'));
insert into r values ('c3', public.messenger_birthday_email_claim('t097-secret-not-real-0123456789'));
insert into r values ('c4', public.messenger_birthday_email_claim('t097-secret-not-real-0123456789'));
do $$
declare
  a jsonb := (select val from r where name = 'c1');
  b jsonb := (select val from r where name = 'c2');
  c jsonb := (select val from r where name = 'c3');
  e jsonb := (select val from r where name = 'c4');
  baby jsonb;
begin
  if (a ->> 'id') = (b ->> 'id') then raise exception 'FAIL 5: the same row was taken twice'; end if;
  if (select count(*) from public.birthday_emails
      where priority = 1 and id in ((a ->> 'id')::bigint, (b ->> 'id')::bigint, (c ->> 'id')::bigint, (e ->> 'id')::bigint)) <> 4 then
    raise exception 'FAIL 5: an ordinary patient was taken before the antenatal mothers and the baby';
  end if;
  if not exists (select 1 from (values (a), (b), (c), (e)) v(j) where j ->> 'to' = 'late.mum@test.rhema') then
    raise exception 'FAIL 5: the antenatal mother with the highest number was not taken first';
  end if;
  baby := (select j from (values (a), (b), (c), (e)) v(j) where (j ->> 'for_baby')::boolean);
  if not (baby ->> 'for_baby')::boolean or baby ->> 'to' <> 'mum.of.baby@test.rhema' then
    raise exception 'FAIL 5: the baby''s email did not go to the mother''s address (%)', baby ->> 'to';
  end if;
  if not exists (select 1 from (values (a), (b), (c), (e)) v(j) where j ->> 'to' = 'mum.ante@test.rhema') then
    raise exception 'FAIL 5: the antenatal mother was not among the first taken';
  end if;
end $$;
\echo 'PASS 5: antenatal mothers and babies first, each row once, baby to the mother'


-- ===== 6. A patient stopped after listing is cancelled, never sent =====
insert into public.message_stops (phone, stopped, how) values ('08030009701', true, 'front_desk');
do $$
declare
  got jsonb;
  seen boolean := false;
  plain bigint := (select id from t where name = 'Plain Kid');
begin
  loop
    got := public.messenger_birthday_email_claim('t097-secret-not-real-0123456789');
    exit when got is null;
    if (select patient_id from public.birthday_emails where id = (got ->> 'id')::bigint) = plain then seen := true; end if;
  end loop;
  if seen then raise exception 'FAIL 6: a stopped patient was handed to the sender'; end if;
  if (select status from public.birthday_emails where patient_id = plain) <> 'cancelled' then
    raise exception 'FAIL 6: the stopped patient was not cancelled';
  end if;
end $$;
\echo 'PASS 6: a patient stopped after listing is cancelled, never sent'


-- ===== 7. Done marks sent or failed once, and never moves back =====
do $$
declare
  one bigint := (select id from public.birthday_emails where status = 'sending' order by id limit 1);
  two bigint := (select id from public.birthday_emails where status = 'sending' order by id desc limit 1);
begin
  perform public.messenger_birthday_email_done('t097-secret-not-real-0123456789', one, true, null);
  perform public.messenger_birthday_email_done('t097-secret-not-real-0123456789', two, false, 'provider said no');
  if (select status from public.birthday_emails where id = one) <> 'sent' then raise exception 'FAIL 7: sent not saved'; end if;
  if (select status from public.birthday_emails where id = two) <> 'failed' then raise exception 'FAIL 7: failed not saved'; end if;
  -- Saying it again, the other way, changes nothing.
  perform public.messenger_birthday_email_done('t097-secret-not-real-0123456789', one, false, 'late');
  if (select status from public.birthday_emails where id = one) <> 'sent' then raise exception 'FAIL 7: a sent email moved back'; end if;
end $$;
\echo 'PASS 7: done marks sent or failed once, never back'


-- ===== 8. The birthday SMS: never on the day of birth =====
do $$
declare
  today date := (select today from d);
begin
  if exists (select 1 from private.messages_due(today) m join t on t.id = m.patient_id
             where t.name = 'Born Today' and m.kind = 'birthday') then
    raise exception 'FAIL 8: a baby born today was wished a happy birthday';
  end if;
  if not exists (select 1 from private.messages_due(today) m join t on t.id = m.patient_id
                 where t.name = 'Baby Year' and m.kind = 'birthday') then
    raise exception 'FAIL 8: a baby a year old was not wished a happy birthday';
  end if;
end $$;
\echo 'PASS 8: no birthday SMS on the day of birth, one a year on'


-- ===== 9. The vaccine reminder's first message uses the corrected template =====
do $$
begin
  if (select wa_template_first from public.message_kinds where key = 'vaccine_tomorrow')
     <> 'rhema_vaccine_tomorrow_first_b' then
    raise exception 'FAIL 9: the vaccine reminder still asks for the English (IRL) template';
  end if;
  if (select wa_template from public.message_kinds where key = 'vaccine_tomorrow')
     <> 'rhema_vaccine_tomorrow' then
    raise exception 'FAIL 9: the ordinary vaccine reminder template changed';
  end if;
end $$;
\echo 'PASS 9: the vaccine reminder''s first message uses the corrected template'

rollback;
