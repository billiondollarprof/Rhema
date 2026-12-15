-- =============================================================================
-- 088_void_and_time_guard.sql: tests for void_and_time_guard
-- (request 327c, 2026-12-15).
--
-- What this proves:
--   1. A new entry gets the database's time, even when an older one is sent.
--   2. A new entry cannot arrive already voided.
--   3. A void needs the signed in person's own name, and gets the
--      database's time.
--   4. A void cannot be taken back, by the person or by anyone else.
--   5. A void's reason cannot be changed afterwards.
--   6. A normal edit of an entry that is not voided still works.
--   7. A device for alerts must be a real push service.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000881', 't088-desk@test.rhema'),
  ('00000000-0000-0000-0000-000000000882', 't088-nurse1@test.rhema'),
  ('00000000-0000-0000-0000-000000000883', 't088-nurse2@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000881', 'T88 Desk',    't088-desk@test.rhema',   'front_desk'),
  ('00000000-0000-0000-0000-000000000882', 'T88 Nurse 1', 't088-nurse1@test.rhema', 'nurse'),
  ('00000000-0000-0000-0000-000000000883', 'T88 Nurse 2', 't088-nurse2@test.rhema', 'nurse');
insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T88 Patient', '1990-01-01', 'female', '00000000-0000-0000-0000-000000000881');
insert into public.record_openings (patient_id, staff_id)
select p.id, s.id from public.patients p, public.staff s
where p.full_name = 'T88 Patient' and s.full_name in ('T88 Nurse 1', 'T88 Nurse 2');


-- ===== 1 and 2. A new entry: the database's time, and not voided =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
set local role authenticated;
insert into public.nursing_notes (patient_id, note, created_at, voided_at, voided_by, void_reason)
select id, 'T88 backdated', now() - interval '30 days', now(), '00000000-0000-0000-0000-000000000883', 'Sneaky'
from public.patients where full_name = 'T88 Patient';
reset role;
do $$
begin
  if (select created_at from public.nursing_notes where note = 'T88 backdated') < now() - interval '1 minute' then
    raise exception 'FAIL 1: a new entry kept a date in the past';
  end if;
end $$;
\echo 'PASS 1: a new entry gets the database''s time'
do $$
begin
  if (select voided_at is not null or voided_by is not null or void_reason is not null
        from public.nursing_notes where note = 'T88 backdated') then
    raise exception 'FAIL 2: a new entry arrived already voided';
  end if;
end $$;
\echo 'PASS 2: a new entry cannot arrive voided'


-- ===== 3. A void is in the signed in person's own name =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
set local role authenticated;
insert into public.nursing_notes (patient_id, note)
select id, 'T88 to void' from public.patients where full_name = 'T88 Patient';
reset role;
do $$
declare
  refused boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
  begin
    set local role authenticated;
    update public.nursing_notes set voided_at = now(), voided_by = null, void_reason = 'Wrong patient'
     where note = 'T88 to void';
    reset role;
  exception when insufficient_privilege then
    refused := true;
    reset role;
  end;
  if not refused or (select voided_at from public.nursing_notes where note = 'T88 to void') is not null then
    raise exception 'FAIL 3: a void with no name was let through';
  end if;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
set local role authenticated;
update public.nursing_notes
   set voided_at = now() - interval '10 days', voided_by = '00000000-0000-0000-0000-000000000882', void_reason = 'Wrong patient'
 where note = 'T88 to void';
reset role;
do $$
begin
  if (select voided_by from public.nursing_notes where note = 'T88 to void')
       is distinct from '00000000-0000-0000-0000-000000000882'::uuid then
    raise exception 'FAIL 3: a void in the person''s own name did not save';
  end if;
  if (select voided_at from public.nursing_notes where note = 'T88 to void') < now() - interval '1 minute' then
    raise exception 'FAIL 3: a void kept a time in the past';
  end if;
end $$;
\echo 'PASS 3: a void needs the person''s own name, and gets the database''s time'


-- ===== 4. A void cannot be taken back =====
do $$
declare
  who text;
  refused boolean;
begin
  foreach who in array array['000000000882', '000000000883'] loop
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-' || who || '"}', true);
    refused := false;
    begin
      set local role authenticated;
      update public.nursing_notes set voided_at = null, voided_by = null, void_reason = null
       where note = 'T88 to void';
      reset role;
    exception when insufficient_privilege then
      refused := true;
      reset role;
    end;
    if (select voided_at from public.nursing_notes where note = 'T88 to void') is null then
      raise exception 'FAIL 4: % took a void back', who;
    end if;
  end loop;
end $$;
\echo 'PASS 4: nobody takes a void back'


-- ===== 5. A void's reason cannot be changed =====
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
  begin
    set local role authenticated;
    update public.nursing_notes set void_reason = 'Something else' where note = 'T88 to void';
    reset role;
  exception when insufficient_privilege then
    reset role;
  end;
  if (select void_reason from public.nursing_notes where note = 'T88 to void') <> 'Wrong patient' then
    raise exception 'FAIL 5: a void''s reason was changed';
  end if;
end $$;
\echo 'PASS 5: a void''s reason stays as written'


-- ===== 6. A normal edit still works =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
set local role authenticated;
insert into public.patient_medications (patient_id, medicine, dose)
select id, 'T88 Metformin', '500 mg' from public.patients where full_name = 'T88 Patient';
update public.patient_medications set dose = '1 g' where medicine = 'T88 Metformin';
reset role;
do $$
begin
  if (select dose from public.patient_medications where medicine = 'T88 Metformin') <> '1 g' then
    raise exception 'FAIL 6: a normal edit was lost';
  end if;
end $$;
\echo 'PASS 6: a normal edit still works'


-- ===== 7. Alerts only to a real push service =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
set local role authenticated;
select public.register_push_device('https://fcm.googleapis.com/fcm/send/t088', repeat('k', 87), repeat('a', 22));
reset role;
do $$
declare
  refused boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000882"}', true);
  begin
    perform public.register_push_device('https://attacker.example/t088', repeat('k', 87), repeat('a', 22));
  exception when check_violation then
    refused := true;
  end;
  if not refused then
    raise exception 'FAIL 7: a device at a made up address was saved';
  end if;
  if not exists (select 1 from public.push_devices where endpoint = 'https://fcm.googleapis.com/fcm/send/t088') then
    raise exception 'FAIL 7: a real push service was refused';
  end if;
end $$;
\echo 'PASS 7: alerts go only to a real push service'

rollback;
