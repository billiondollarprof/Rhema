-- =============================================================================
-- 086_messenger_doors_closed.sql: tests for messenger_doors_closed.
--
-- What this is: proves the Worker's 10 messaging doors (7 for messages, 3 for the birthday email, 2026-12-18) are no longer
-- SECURITY DEFINER in public, that only anon can reach them, that a wrong
-- secret is still refused through the new path, and that the 4 messaging
-- tables have a rule that refuses direct use. 085_messaging.sql proves the
-- doors still work with the right secret.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: made up staff =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000861', 't086-one@test.rhema');
insert into public.staff (id, full_name, email, role) values
  ('00000000-0000-0000-0000-000000000861', 'Test One', 't086-one@test.rhema', 'admin');


-- ===== 1. No public messenger door runs with the owner's rights =====
do $$
declare
  found text;
begin
  select string_agg(p.proname, ', ') into found
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'messenger\_%' and p.prosecdef;
  if found is not null then
    raise exception 'FAIL 1: these public doors still run with the owner''s rights: %', found;
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'messenger\_%') <> 10 then
    raise exception 'FAIL 1: there should be exactly 10 public messenger doors';
  end if;
end $$;
\echo 'PASS 1: no public messenger door runs with the owner''s rights'


-- ===== 2. Only anon can reach the doors and the hidden schema =====
do $$
declare
  door text;
begin
  if has_schema_privilege('authenticated', 'messenger_door', 'USAGE') then
    raise exception 'FAIL 2: signed in users can use messenger_door';
  end if;
  if not has_schema_privilege('anon', 'messenger_door', 'USAGE') then
    raise exception 'FAIL 2: anon cannot use messenger_door, so the Worker is locked out';
  end if;
  if has_schema_privilege('anon', 'messenger_door', 'CREATE') then
    raise exception 'FAIL 2: anon can add things to messenger_door';
  end if;
  for door in
    select p.oid::regprocedure::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname like 'messenger\_%')
       or n.nspname = 'messenger_door'
  loop
    if has_function_privilege('authenticated', door, 'EXECUTE') then
      raise exception 'FAIL 2: signed in users can run %', door;
    end if;
    if not has_function_privilege('anon', door, 'EXECUTE') then
      raise exception 'FAIL 2: anon cannot run %, so the Worker is locked out', door;
    end if;
  end loop;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'messenger_door') <> 10 then
    raise exception 'FAIL 2: messenger_door should hold exactly the 10 doors';
  end if;
end $$;
\echo 'PASS 2: only anon can reach the doors and the hidden schema'


-- ===== 3. A wrong secret is still refused through the new path =====
set local role anon;
do $$
begin
  begin
    perform public.messenger_claim('wrong-secret-wrong-secret');
    raise exception 'FAIL 3: a wrong secret claimed a message';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.messenger_incoming('wrong-secret-wrong-secret', '2348030008601', 'sms', 'x86', 'STOP', null, null);
    raise exception 'FAIL 3: a wrong secret stopped a phone';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 3: a wrong secret is still refused through the new path'


-- ===== 4. Nobody reads the messaging tables directly, even an admin =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000861"}', true);
do $$
declare
  tbl text;
begin
  foreach tbl in array array['public.message_queue', 'public.message_stops',
                             'public.patient_messages', 'public.message_early_news'] loop
    if not exists (select 1 from pg_policies
                   where schemaname || '.' || tablename = tbl and policyname = 'no_direct_use') then
      raise exception 'FAIL 4: % has no rule that refuses direct use', tbl;
    end if;
  end loop;
end $$;
set local role authenticated;
do $$
begin
  begin
    perform 1 from public.patient_messages;
    raise exception 'FAIL 4: an admin read patient_messages directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 4: nobody reads the messaging tables directly, even an admin'

rollback;
