-- =============================================================================
-- 090_unlocked_sessions_no_direct_use.sql: the list of unlocked sessions
-- has its "no direct use" rule, and a signed in person cannot read or add
-- to it directly (request 328, 2026-12-15).
-- =============================================================================

\set ON_ERROR_STOP on
begin;

do $$
begin
  if not exists (select 1 from pg_policies
                 where schemaname = 'private' and tablename = 'unlocked_sessions'
                   and policyname = 'no_direct_use') then
    raise exception 'FAIL 1: the no direct use rule is missing';
  end if;
end $$;
\echo 'PASS 1: the list of unlocked sessions has its no direct use rule'

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000901","role":"authenticated","session_id":"00000000-0000-0000-0000-00000000c001"}', true);
do $$
declare
  refused boolean := false;
begin
  begin
    set local role authenticated;
    insert into private.unlocked_sessions (session_id, staff_id, unlocked_until)
    values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-000000000901', now() + interval '1 day');
  exception when insufficient_privilege then
    refused := true;
  end;
  reset role;
  if not refused then
    raise exception 'FAIL 2: a signed in person unlocked themselves directly';
  end if;
end $$;
\echo 'PASS 2: nobody unlocks a session by writing to the list'

rollback;
