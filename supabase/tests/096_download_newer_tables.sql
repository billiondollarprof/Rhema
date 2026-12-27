-- =============================================================================
-- 096_download_newer_tables.sql: tests for Download our data with the newer
-- records (request 342).
--
-- What this is: proves
--   1. the download now carries the 16 tables built since 16 November, with
--      their rows;
--   2. it still carries the old ones, and still no log, session, push
--      device or invite;
--   3. the old rules still hold: a wrong PIN gets nothing, the Front Desk
--      gets nothing.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: an admin and a front desk with a PIN, a patient, one consent =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000961', 't096-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000962', 't096-desk@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000961', 'T96 Admin', 't096-admin@test.rhema', 'admin'),
  ('00000000-0000-0000-0000-000000000962', 'T96 Desk',  't096-desk@test.rhema',  'front_desk');
update public.staff set can_admin = true where id = '00000000-0000-0000-0000-000000000961';
update public.staff set pin_hash = extensions.crypt('4821', extensions.gen_salt('bf'))
where id in ('00000000-0000-0000-0000-000000000961', '00000000-0000-0000-0000-000000000962');
insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T96 Mother', '1994-01-01', 'female', '00000000-0000-0000-0000-000000000962');
insert into public.media_consents (patient_id, consent_ticked, consented_on, recorded_by)
select id, true, (now() at time zone 'Africa/Lagos')::date, '00000000-0000-0000-0000-000000000962'
from public.patients where full_name = 'T96 Mother';


-- ===== 1 and 2. The admin's download =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000961"}', true);
set local role authenticated;
do $$
declare
  got jsonb := public.export_everything('4821');
  one text;
begin
  if got ->> 'pin' <> 'ok' then
    raise exception 'FAIL 1: the right PIN was refused';
  end if;
  foreach one in array array[
    'admissions', 'bills', 'bill_lines', 'chart_dispenses', 'debt_writeoffs',
    'pregnancies', 'births', 'vaccine_visits', 'vaccinations', 'media_consents',
    'patient_messages', 'message_queue', 'message_stops', 'staff_shifts',
    'website_links', 'website_words'] loop
    if not (got -> 'tables' ? one) then
      raise exception 'FAIL 1: % is missing from the download', one;
    end if;
  end loop;
  if jsonb_array_length(got -> 'tables' -> 'media_consents') < 1 then
    raise exception 'FAIL 1: the media consent saved is not in the download';
  end if;
  if not (got -> 'tables' ? 'patients' and got -> 'tables' ? 'staff'
          and got -> 'tables' ? 'operation_consents') then
    raise exception 'FAIL 2: an old table is missing';
  end if;
  foreach one in array array['activity_log', 'staff_sessions', 'push_devices',
                             'staff_invites', 'record_openings'] loop
    if got -> 'tables' ? one then
      raise exception 'FAIL 2: % should not be in the download', one;
    end if;
  end loop;
  if (got -> 'tables' -> 'staff')::text like '%pin_hash%' then
    raise exception 'FAIL 2: the download carries a PIN';
  end if;
end $$;
reset role;
\echo 'PASS 1: the newer records are in the download, with their rows'
\echo 'PASS 2: the old tables are still there, and no log, session or secret'


-- ===== 3. The old rules hold =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000961"}', true);
set local role authenticated;
do $$
declare got jsonb := public.export_everything('0000');
begin
  if got ? 'tables' then
    raise exception 'FAIL 3: a wrong PIN got the data';
  end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000962"}', true);
set local role authenticated;
do $$
begin
  perform public.export_everything('4821');
  raise exception 'FAIL 3: the Front Desk downloaded the data';
exception when insufficient_privilege then null;
end $$;
reset role;
\echo 'PASS 3: a wrong PIN and the Front Desk get nothing'

rollback;
