-- =============================================================================
-- 083_lab_boxes_later.sql: tests for request 309c (2026-12-09).
--
-- What this proves:
--   1. The Lab sends part of a Full Blood Count and says the rest come
--      later: it is saved with boxes left, the request stays open, and the
--      doctor is told.
--   2. The same part again is a double tap; nothing new is saved.
--   3. The rest of the Full Blood Count goes in without cancelling anything,
--      and the request completes, because every test is now whole.
--   4. A whole test is still never sent twice, and a walk in result never
--      has boxes left, whatever the screen sends.
--   5. A result sent before this change (no boxes left) still finishes its
--      test, as before.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000831', 't083-doctor@test.rhema'),
  ('00000000-0000-0000-0000-000000000832', 't083-lab@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000831', 'T83 Doctor', 't083-doctor@test.rhema', 'doctor',     true),
  ('00000000-0000-0000-0000-000000000832', 'T83 Lab',    't083-lab@test.rhema',    'laboratory', false);
update public.staff set can_medical = false where id = '00000000-0000-0000-0000-000000000832';
insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T83 Patient', '1980-08-08', 'female', '00000000-0000-0000-0000-000000000831');

select vault.create_secret('https://push-test.invalid', 'rhema_push_url');
select vault.create_secret('test-secret-not-real', 'rhema_push_secret');
insert into public.push_devices (staff_id, endpoint, p256dh, auth_key) values
  ('00000000-0000-0000-0000-000000000831', 'https://fcm.googleapis.com/fcm/send/t83-phone', repeat('k', 87), repeat('a', 22));

-- The doctor asks for one Full Blood Count, and one more with Widal.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000831"}', true);
set local role authenticated;
select public.request_lab((select id from public.patients where full_name = 'T83 Patient'),
  array['Full Blood Count (FBC)'], 'T83 fbc', 'both', '{"Full Blood Count (FBC)": 1}');
select public.request_lab((select id from public.patients where full_name = 'T83 Patient'),
  array['Widal'], 'T83 widal', 'both', '{"Widal": 1}');
reset role;
delete from net.http_request_queue;


-- ===== 1. Part of the Full Blood Count, the rest later =====
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 fbc');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  if public.record_lab_results(wanted, null,
       '[{"test": "Full Blood Count (FBC)", "result": "PCV: 35 %", "boxes_left": true}]') <> 'saved' then
    raise exception 'FAIL 1: part of a test was not saved';
  end if;
  reset role;
  if (select status from public.lab_requests where id = wanted) = 'completed' then
    raise exception 'FAIL 1: the request closed while boxes are still to come';
  end if;
  if not (select boxes_left from public.lab_results where request_id = wanted) then
    raise exception 'FAIL 1: the result does not say boxes are still to come';
  end if;
  if (select count(*) from net.http_request_queue) <> 1
     or (select convert_from(body, 'UTF8') from net.http_request_queue limit 1) not like '%pending%' then
    raise exception 'FAIL 1: the doctor was not told some results are ready';
  end if;
end $$;
\echo 'PASS 1: part of a test is sent; the request stays open; the doctor is told'


-- ===== 2. The same part again is a double tap =====
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 fbc');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  if public.record_lab_results(wanted, null,
       '[{"test": "Full Blood Count (FBC)", "result": "PCV: 35 %", "boxes_left": true}]') <> 'already_done' then
    raise exception 'FAIL 2: the same part twice was not taken as a double tap';
  end if;
  reset role;
  if (select count(*) from public.lab_results where request_id = wanted) <> 1 then
    raise exception 'FAIL 2: a double tap saved a second result';
  end if;
end $$;
\echo 'PASS 2: the same part twice is a double tap'


-- ===== 3. The rest goes in without cancelling; the request completes =====
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 fbc');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  if public.record_lab_results(wanted, null,
       '[{"test": "Full Blood Count (FBC)", "result": "WBC: 6 x10³/mm³\nHB: 12 g/dl"}]') <> 'saved' then
    raise exception 'FAIL 3: the rest of the test was not saved';
  end if;
  reset role;
  if (select count(*) from public.lab_results where request_id = wanted and voided_at is null) <> 2 then
    raise exception 'FAIL 3: the first part was not kept beside the rest';
  end if;
  if (select status from public.lab_requests where id = wanted) <> 'completed' then
    raise exception 'FAIL 3: the request did not complete once the test was whole';
  end if;
end $$;
\echo 'PASS 3: the rest is added without cancelling; the request completes'


-- ===== 4. A whole test is never sent twice; a walk in is always whole =====
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 widal');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  -- Widal is whole first, so the request completes.
  perform public.record_lab_results(wanted, null, '[{"test": "Widal", "result": "Negative"}]');
  -- A walk in result that says boxes left is saved whole.
  perform public.record_lab_results(null,
    (select id from public.patients where full_name = 'T83 Patient'),
    '[{"test": "PCV", "result": "PCV: 40 %", "boxes_left": true}]');
  reset role;
  if (select status from public.lab_requests where id = wanted) <> 'completed' then
    raise exception 'FAIL 4: a whole test did not complete its request';
  end if;
  if exists (select 1 from public.lab_results where request_id is null and boxes_left) then
    raise exception 'FAIL 4: a walk in result was saved with boxes left';
  end if;
end $$;
-- A whole test on an open request is not sent twice: a fresh request with
-- two tests, one whole.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000831"}', true);
set local role authenticated;
select public.request_lab((select id from public.patients where full_name = 'T83 Patient'),
  array['Widal', 'Genotype'], 'T83 two', 'both', '{"Widal": 1, "Genotype": 1}');
reset role;
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 two');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  perform public.record_lab_results(wanted, null, '[{"test": "Widal", "result": "Negative"}]');
  if public.record_lab_results(wanted, null, '[{"test": "Widal", "result": "Positive"}]') <> 'already_done' then
    raise exception 'FAIL 4: a whole test took a second result';
  end if;
  reset role;
end $$;
\echo 'PASS 4: a whole test is not sent twice; a walk in is always whole'


-- ===== 5. A result with no boxes left finishes its test, as before =====
do $$
declare wanted bigint := (select id from public.lab_requests where note = 'T83 two');
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000832"}', true);
  set local role authenticated;
  perform public.record_lab_results(wanted, null, '[{"test": "Genotype", "result": "AA"}]');
  reset role;
  if (select status from public.lab_requests where id = wanted) <> 'completed' then
    raise exception 'FAIL 5: a request with every test whole did not complete';
  end if;
end $$;
\echo 'PASS 5: a result with no boxes left finishes its test, as before'

rollback;
