-- =============================================================================
-- 095_website_door_hidden.sql: tests for the website's hidden door (request
-- 340).
--
-- What this is: proves
--   1. public.website_content runs with the caller's rights (no warning);
--   2. only anon may call it, and the hidden door; signed in users may not;
--   3. anon still gets what is published.
--
-- Runs inside one transaction that is rolled back. Made up words only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: an admin publishes one video =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000951', 't095-admin@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000951', 'T95 Admin', 't095-admin@test.rhema', 'admin', true);
update public.staff set can_admin = true where id = '00000000-0000-0000-0000-000000000951';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000951"}', true);
set local role authenticated;
select public.website_add_link('life', 'https://www.youtube.com/watch?v=abcdefghijk', 'Ward round', true);
reset role;


-- ===== 1. No owner's rights on the public door =====
do $$
begin
  if (select prosecdef from pg_proc where oid = 'public.website_content()'::regprocedure) then
    raise exception 'FAIL 1: public.website_content still runs with the owner''s rights';
  end if;
end $$;
\echo 'PASS 1: the public door runs with the caller''s rights'


-- ===== 2. Only anon =====
do $$
begin
  if not has_function_privilege('anon', 'public.website_content()', 'EXECUTE')
     or not has_function_privilege('anon', 'website_door.content()', 'EXECUTE') then
    raise exception 'FAIL 2: anon cannot call the website door';
  end if;
  if has_function_privilege('authenticated', 'public.website_content()', 'EXECUTE')
     or has_function_privilege('authenticated', 'website_door.content()', 'EXECUTE')
     or has_schema_privilege('authenticated', 'website_door', 'USAGE') then
    raise exception 'FAIL 2: signed in users can call the website door';
  end if;
end $$;
\echo 'PASS 2: only anon may call it'


-- ===== 3. Anon still gets what is published =====
set local role anon;
do $$
begin
  if public.website_content() -> 'life' -> 0 ->> 'title' is distinct from 'Ward round' then
    raise exception 'FAIL 3: anon does not get what is published';
  end if;
end $$;
reset role;
\echo 'PASS 3: anon still gets what is published'

rollback;
