-- =============================================================================
-- 089_pin_lock_on_server.sql: tests for pin_lock_on_server (request 328,
-- 2026-12-15).
--
-- What this proves:
--   1. A signed in session with no PIN typed is refused (423, "locked").
--   2. The sign in and lock screens' own calls are let through while locked.
--   3. The right PIN unlocks this session; a wrong PIN does not.
--   4. Unlocking one session does not unlock another session of the same
--      person (a second phone), nor anybody else's.
--   5. "seen" keeps an unlocked session unlocked, and never unlocks a
--      locked one.
--   6. "end" (lock, sign out) locks the session at once.
--   7. An unlock older than 20 minutes no longer counts.
--   8. Setting a PIN after an email code unlocks the session.
--   9. Calls with no signed in person, and the hospital's own jobs, pass.
--  10. The setting that makes PostgREST run the check is in place.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000891', 't089-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000892', 't089-doctor@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000891', 'T89 Nurse',  't089-nurse@test.rhema',  'nurse'),
  ('00000000-0000-0000-0000-000000000892', 'T89 Doctor', 't089-doctor@test.rhema', 'doctor');
update public.staff set pin_hash = extensions.crypt('1234', extensions.gen_salt('bf'))
 where id in ('00000000-0000-0000-0000-000000000891', '00000000-0000-0000-0000-000000000892');

-- A helper: act as a person on one session, asking for one path, and say
-- whether the check let it through.
create function pg_temp.passes(who text, sess text, asked text) returns boolean
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-' || who || '","role":"authenticated","session_id":"00000000-0000-0000-0000-' || sess || '"}',
    true);
  perform set_config('request.path', asked, true);
  perform public.check_request();
  return true;
exception when sqlstate 'PT423' then
  return false;
end $$;

-- Act as a person on a session, for the PIN and presence calls.
create function pg_temp.act(who text, sess text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-0000-0000-' || who || '","role":"authenticated","session_id":"00000000-0000-0000-0000-' || sess || '"}',
    true);
end $$;


-- ===== 1. Locked until the PIN is typed =====
do $$
begin
  if pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 1: a session with no PIN typed read patients';
  end if;
  if pg_temp.passes('000000000891', '00000000a001', '/rpc/register_patient') then
    raise exception 'FAIL 1: a session with no PIN typed called a function';
  end if;
end $$;
\echo 'PASS 1: a session with no PIN typed is refused'


-- ===== 2. The sign in and lock screens still work =====
do $$
declare
  asked text;
begin
  foreach asked in array array['/staff', '/rpc/check_my_pin', '/rpc/set_my_pin', '/rpc/my_pin_state',
                               '/rpc/i_have_a_pin', '/rpc/accept_my_invite', '/rpc/agree_to_terms',
                               '/rpc/note_presence', '/rpc/forget_push_device'] loop
    if not pg_temp.passes('000000000891', '00000000a001', asked) then
      raise exception 'FAIL 2: % was refused while locked', asked;
    end if;
  end loop;
end $$;
\echo 'PASS 2: the sign in and lock screens'' calls pass while locked'


-- ===== 3. The right PIN unlocks, a wrong one does not =====
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.check_my_pin('9999');
reset role;
do $$
begin
  if pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 3: a wrong PIN unlocked the session';
  end if;
end $$;
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.check_my_pin('1234');
reset role;
do $$
begin
  if not pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 3: the right PIN did not unlock the session';
  end if;
end $$;
\echo 'PASS 3: the right PIN unlocks, a wrong one does not'


-- ===== 4. Only this session, only this person =====
do $$
begin
  if pg_temp.passes('000000000891', '00000000a002', '/patients') then
    raise exception 'FAIL 4: a second session of the same person was unlocked';
  end if;
  if pg_temp.passes('000000000892', '00000000a001', '/patients') then
    raise exception 'FAIL 4: another person on the same session id was let in';
  end if;
end $$;
\echo 'PASS 4: an unlock covers only this session of this person'


-- ===== 5. "seen" keeps unlocked, never unlocks =====
select pg_temp.act('000000000892', '00000000b001');
set local role authenticated;
select public.note_presence('seen');
reset role;
do $$
begin
  if pg_temp.passes('000000000892', '00000000b001', '/patients') then
    raise exception 'FAIL 5: "seen" unlocked a locked session';
  end if;
end $$;
update private.unlocked_sessions set unlocked_until = now() + interval '1 minute'
 where session_id = '00000000-0000-0000-0000-00000000a001';
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.note_presence('seen');
reset role;
do $$
begin
  if (select unlocked_until from private.unlocked_sessions
       where session_id = '00000000-0000-0000-0000-00000000a001') < now() + interval '19 minutes' then
    raise exception 'FAIL 5: "seen" did not keep the session unlocked';
  end if;
end $$;
\echo 'PASS 5: "seen" keeps an unlocked session open and never opens a locked one'


-- ===== 6. "end" locks at once =====
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.note_presence('end');
reset role;
do $$
begin
  if pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 6: the session stayed unlocked after "end"';
  end if;
end $$;
\echo 'PASS 6: locking or signing out locks the session at once'


-- ===== 7. An old unlock no longer counts =====
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.check_my_pin('1234');
reset role;
update private.unlocked_sessions set unlocked_until = now() - interval '1 second'
 where session_id = '00000000-0000-0000-0000-00000000a001';
do $$
begin
  if pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 7: an unlock past its 20 minutes still counted';
  end if;
end $$;
select pg_temp.act('000000000891', '00000000a001');
set local role authenticated;
select public.note_presence('seen');
reset role;
do $$
begin
  if pg_temp.passes('000000000891', '00000000a001', '/patients') then
    raise exception 'FAIL 7: "seen" reopened an unlock past its 20 minutes';
  end if;
end $$;
\echo 'PASS 7: an unlock older than 20 minutes no longer counts, and "seen" does not reopen it'


-- ===== 8. Setting a PIN unlocks =====
update public.staff set pin_hash = null where id = '00000000-0000-0000-0000-000000000892';
select pg_temp.act('000000000892', '00000000b002');
set local role authenticated;
select public.set_my_pin('4321');
reset role;
do $$
begin
  if not pg_temp.passes('000000000892', '00000000b002', '/patients') then
    raise exception 'FAIL 8: setting a PIN did not unlock the session';
  end if;
end $$;
\echo 'PASS 8: setting a PIN after an email code unlocks the session'


-- ===== 9. No signed in person, and the hospital's own jobs =====
do $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.path', '/rpc/messages_due', true);
  perform public.check_request();
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform public.check_request();
  perform set_config('request.jwt.claims', '', true);
  perform public.check_request();
exception when sqlstate 'PT423' then
  raise exception 'FAIL 9: a call with no signed in person was refused';
end $$;
\echo 'PASS 9: calls with no signed in person pass'


-- ===== 10. PostgREST runs the check =====
do $$
begin
  if not exists (
    select 1 from pg_db_role_setting s join pg_roles r on r.oid = s.setrole
    where r.rolname = 'authenticator'
      and 'pgrst.db_pre_request=public.check_request' = any (s.setconfig)
  ) then
    raise exception 'FAIL 10: PostgREST is not told to run the check';
  end if;
end $$;
\echo 'PASS 10: PostgREST runs the check before every call'

rollback;
