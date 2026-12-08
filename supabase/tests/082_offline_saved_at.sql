-- =============================================================================
-- 082_offline_saved_at.sql: tests for offline_saved_at (request 296).
--
-- What this is: proves a person can mark only their own fresh insert line
-- as "saved on the device first", once, with a time that can be right; and
-- that nobody can change the activity log any other way.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: two made up nurses, one stopped staff member, four lines =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000821', 't082-a@test.rhema'),
  ('00000000-0000-0000-0000-000000000822', 't082-b@test.rhema'),
  ('00000000-0000-0000-0000-000000000823', 't082-c@test.rhema');
insert into public.staff (id, full_name, email, role, is_active) values
  ('00000000-0000-0000-0000-000000000821', 'Test Nurse A', 't082-a@test.rhema', 'nurse', true),
  ('00000000-0000-0000-0000-000000000822', 'Test Nurse B', 't082-b@test.rhema', 'nurse', true),
  ('00000000-0000-0000-0000-000000000823', 'Test Gone', 't082-c@test.rhema', 'nurse', false);

insert into public.activity_log (happened_at, actor_id, action, table_name, record_id) values
  (now(), '00000000-0000-0000-0000-000000000821', 'insert', 'vital_signs', 't082-1'),
  (now(), '00000000-0000-0000-0000-000000000822', 'insert', 'vital_signs', 't082-2'),
  (now() - interval '2 days', '00000000-0000-0000-0000-000000000821', 'insert', 'vital_signs', 't082-3'),
  (now(), '00000000-0000-0000-0000-000000000821', 'update', 'vital_signs', 't082-4'),
  (now(), '00000000-0000-0000-0000-000000000821', 'insert', 'nursing_notes', 't082-5');

create temporary table t082_answers (step text, answer boolean);
grant all on t082_answers to authenticated;


-- ===== 1. Nobody may change the activity log directly =====
do $$
begin
  if has_table_privilege('authenticated', 'public.activity_log', 'update')
     or has_column_privilege('authenticated', 'public.activity_log', 'saved_on_device_at', 'update') then
    raise exception 'FAIL 1: signed in staff can change the activity log directly';
  end if;
  if has_function_privilege('anon', 'public.mark_offline_save(text, text, timestamptz)', 'execute') then
    raise exception 'FAIL 1: the public can mark lines';
  end if;
end $$;
\echo 'PASS 1: the activity log cannot be changed directly, and strangers cannot mark'


-- ===== 2. Nurse A marks her own fresh line: once only =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000821"}', true);
set local role authenticated;
insert into t082_answers select 'own',    public.mark_offline_save('vital_signs', 't082-1', now() - interval '40 minutes');
insert into t082_answers select 'twice',  public.mark_offline_save('vital_signs', 't082-1', now() - interval '5 hours');
insert into t082_answers select 'other',  public.mark_offline_save('vital_signs', 't082-2', now() - interval '40 minutes');
insert into t082_answers select 'old',    public.mark_offline_save('vital_signs', 't082-3', now() - interval '3 days');
insert into t082_answers select 'update', public.mark_offline_save('vital_signs', 't082-4', now() - interval '40 minutes');
insert into t082_answers select 'later',  public.mark_offline_save('nursing_notes', 't082-5', now() + interval '1 minute');
insert into t082_answers select 'ancient', public.mark_offline_save('nursing_notes', 't082-5', now() - interval '31 days');
reset role;

do $$
begin
  if not (select answer from t082_answers where step = 'own') then
    raise exception 'FAIL 2: nurse A could not mark her own line';
  end if;
  if (select abs(extract(epoch from (now() - interval '40 minutes') - saved_on_device_at)) from public.activity_log where record_id = 't082-1') > 1 then
    raise exception 'FAIL 2: the saved time was not kept as given';
  end if;
  if (select answer from t082_answers where step = 'twice') then
    raise exception 'FAIL 2: a line was marked twice';
  end if;
end $$;
\echo 'PASS 2: a person marks their own fresh line, and only once'


-- ===== 3. Not another person's line, not an old line, not an update =====
do $$
begin
  if (select answer from t082_answers where step = 'other')
     or (select saved_on_device_at from public.activity_log where record_id = 't082-2') is not null then
    raise exception 'FAIL 3: nurse A marked nurse B''s line';
  end if;
  if (select answer from t082_answers where step = 'old')
     or (select saved_on_device_at from public.activity_log where record_id = 't082-3') is not null then
    raise exception 'FAIL 3: a line older than a day was marked';
  end if;
  if (select answer from t082_answers where step = 'update')
     or (select saved_on_device_at from public.activity_log where record_id = 't082-4') is not null then
    raise exception 'FAIL 3: a change line (not a new entry) was marked';
  end if;
end $$;
\echo 'PASS 3: not another person''s line, not an old line, not a change'


-- ===== 4. A time that cannot be right is refused =====
do $$
begin
  if (select answer from t082_answers where step = 'later')
     or (select answer from t082_answers where step = 'ancient')
     or (select saved_on_device_at from public.activity_log where record_id = 't082-5') is not null then
    raise exception 'FAIL 4: a time after arrival, or 31 days before, was kept';
  end if;
end $$;
\echo 'PASS 4: a time after arrival or more than 30 days before is refused'


-- ===== 5. Stopped staff and a signed out caller are refused =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000823"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.mark_offline_save('vital_signs', 't082-1', now());
    raise exception 'FAIL 5: stopped staff could mark a line';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);
set local role authenticated;
do $$
begin
  begin
    perform public.mark_offline_save('vital_signs', 't082-1', now());
    raise exception 'FAIL 5: a caller with no sign in could mark a line';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;
\echo 'PASS 5: stopped staff and signed out callers are refused'

rollback;
