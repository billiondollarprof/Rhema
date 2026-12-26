-- =============================================================================
-- 094_website_links_and_media_consent.sql: tests for the website run from
-- the app (request 340, slice 1) and the consent to be filmed for social
-- media.
--
-- What this is: proves
--   1. the public holds no rights on the new tables, and can call only
--      website_content;
--   2. only an admin adds, removes and sets the platform address; the
--      permission tick is required;
--   3. the website sees what is published, in its sections, never a
--      removed item and never who added it;
--   4. a removed item stays in the table (nothing deleted), and removing
--      twice answers 'already';
--   5. the media consent: staff with the record open record it; others do
--      not see it; a void needs a reason.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: an admin, a nurse, a patient whose record the nurse opened =====
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000941', 't094-admin@test.rhema'),
  ('00000000-0000-0000-0000-000000000942', 't094-nurse@test.rhema'),
  ('00000000-0000-0000-0000-000000000943', 't094-nurse2@test.rhema');
insert into public.staff (id, full_name, email, role, can_medical) values
  ('00000000-0000-0000-0000-000000000941', 'T94 Admin', 't094-admin@test.rhema', 'admin', true),
  ('00000000-0000-0000-0000-000000000942', 'T94 Nurse', 't094-nurse@test.rhema', 'nurse', true),
  ('00000000-0000-0000-0000-000000000943', 'T94 Nurse Two', 't094-nurse2@test.rhema', 'nurse', true);
update public.staff set can_admin = true where id = '00000000-0000-0000-0000-000000000941';
insert into public.patients (full_name, date_of_birth, sex, created_by) values
  ('T94 Mother', '1995-01-01', 'female', '00000000-0000-0000-0000-000000000942');
create temporary table t94 as
  select max(id) as pt from public.patients where full_name = 'T94 Mother';
grant select on t94 to authenticated;
insert into public.record_openings (staff_id, patient_id)
  select '00000000-0000-0000-0000-000000000942', pt from t94;


-- ===== 1. The public's rights =====
do $$
declare
  t text;
begin
  foreach t in array array['public.website_links', 'public.website_words',
                           'public.website_settings', 'public.media_consents'] loop
    if has_table_privilege('anon', t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
      raise exception 'FAIL 1: the public has rights on %', t;
    end if;
    if has_table_privilege('authenticated', t, 'DELETE, TRUNCATE') then
      raise exception 'FAIL 1: signed in staff can delete from %', t;
    end if;
  end loop;
  if has_table_privilege('authenticated', 'public.website_links', 'INSERT, UPDATE')
     or has_table_privilege('authenticated', 'public.website_words', 'INSERT, UPDATE')
     or has_table_privilege('authenticated', 'public.website_settings', 'INSERT, UPDATE') then
    raise exception 'FAIL 1: staff can write the website tables without the doors';
  end if;
  if not has_function_privilege('anon', 'public.website_content()', 'EXECUTE') then
    raise exception 'FAIL 1: the website cannot read what is published';
  end if;
  if has_function_privilege('anon', 'private.website_content()', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.website_content()', 'EXECUTE') then
    raise exception 'FAIL 1: the private website_content is open';
  end if;
  if has_function_privilege('anon', 'public.website_add_link(text, text, text, boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'public.website_add_words(text, text, boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'public.website_remove(text, bigint)', 'EXECUTE')
     or has_function_privilege('anon', 'public.website_set_platform(text)', 'EXECUTE') then
    raise exception 'FAIL 1: the public can change the website';
  end if;
end $$;
\echo 'PASS 1: the public holds no rights, and reads only what is published'


-- ===== 2. Only an admin, and only with the permission tick =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000942"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.website_add_link('testimonials', 'https://www.tiktok.com/@rhema/video/1234567890', 'A nurse', true);
    raise exception 'FAIL 2: a nurse added a link';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.website_set_platform('https://buffer.com/x');
    raise exception 'FAIL 2: a nurse set the platform address';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.website_links) then
    raise exception 'FAIL 2: a nurse can read the website links';
  end if;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000941"}', true);
set local role authenticated;
do $$
begin
  begin
    perform public.website_add_link('testimonials', 'https://www.tiktok.com/@rhema/video/1234567890', 'No tick', false);
    raise exception 'FAIL 2: a link went in without the permission tick';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.website_add_words('Mrs A. O.', 'Very kind nurses.', null);
    raise exception 'FAIL 2: words went in without the permission tick';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.website_add_link('testimonials', 'http://insecure.example/video', null, true);
    raise exception 'FAIL 2: a link that is not https went in';
  exception when check_violation then null;
  end;
  if public.website_set_platform('https://publish.buffer.com/') <> 'saved' then
    raise exception 'FAIL 2: the admin could not save the platform address';
  end if;
end $$;
reset role;
\echo 'PASS 2: only an admin, only with the permission tick, only https'


-- ===== 3. What the website sees =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000941"}', true);
set local role authenticated;
create temporary table t94_ids as
select public.website_add_link('testimonials', 'https://www.tiktok.com/@rhema/video/1111111111', 'Mama A', true) as kept,
       public.website_add_link('life', 'https://www.youtube.com/watch?v=abcdefghijk', 'Ward round', true) as life,
       public.website_add_link('testimonials', 'https://www.tiktok.com/@rhema/video/2222222222', 'Gone', true) as gone,
       public.website_add_words('Mrs A. O.', 'The nurses were very kind to me.', true) as words;
reset role;
grant select on t94_ids to authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000941"}', true);
set local role authenticated;
select public.website_remove('link', gone) from t94_ids;
reset role;

set local role anon;
do $$
declare
  shown jsonb := public.website_content();
begin
  if jsonb_array_length(shown -> 'videos') <> 1
     or shown -> 'videos' -> 0 ->> 'title' <> 'Mama A' then
    raise exception 'FAIL 3: testimonials videos wrong: %', shown -> 'videos';
  end if;
  if jsonb_array_length(shown -> 'life') <> 1
     or shown -> 'life' -> 0 ->> 'link' <> 'https://www.youtube.com/watch?v=abcdefghijk' then
    raise exception 'FAIL 3: life videos wrong: %', shown -> 'life';
  end if;
  if jsonb_array_length(shown -> 'words') <> 1
     or shown -> 'words' -> 0 ->> 'name' <> 'Mrs A. O.' then
    raise exception 'FAIL 3: words wrong: %', shown -> 'words';
  end if;
  if shown::text like '%2222222222%' then
    raise exception 'FAIL 3: a removed link is shown';
  end if;
  if shown::text like '%00000000-0000-0000-0000-000000000941%' or shown::text like '%added%' then
    raise exception 'FAIL 3: the website is told who added it';
  end if;
end $$;
reset role;
\echo 'PASS 3: the website sees what is published, in its sections, and nothing more'


-- ===== 4. Nothing deleted; removing twice =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000941"}', true);
set local role authenticated;
do $$
begin
  if public.website_remove('link', (select gone from t94_ids)) <> 'already' then
    raise exception 'FAIL 4: removing twice did not answer already';
  end if;
  if not exists (select 1 from public.website_links
                 where id = (select gone from t94_ids) and removed_at is not null
                   and removed_by = '00000000-0000-0000-0000-000000000941') then
    raise exception 'FAIL 4: the removed link is not kept with who removed it';
  end if;
  if public.website_remove('words', (select words from t94_ids)) <> 'removed' then
    raise exception 'FAIL 4: the admin could not remove the words';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.activity_log
      where actor_id = '00000000-0000-0000-0000-000000000941'
        and table_name in ('website_links', 'website_words', 'website_settings')) < 7 then
    raise exception 'FAIL 4: the changes are not all in the activity log';
  end if;
end $$;
\echo 'PASS 4: a removed item is kept, and every change is logged'


-- ===== 5. The consent to be filmed =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000942"}', true);
set local role authenticated;
insert into public.media_consents (patient_id, consent_ticked, consented_on, recorded_by)
  select pt, true, (now() at time zone 'Africa/Lagos')::date, '00000000-0000-0000-0000-000000000942' from t94;
do $$
begin
  begin
    insert into public.media_consents (patient_id, consent_ticked, consented_on, recorded_by)
      select pt, false, (now() at time zone 'Africa/Lagos')::date, '00000000-0000-0000-0000-000000000942' from t94;
    raise exception 'FAIL 5: a consent without the tick went in';
  exception when check_violation then null;
  end;
  begin
    update public.media_consents set voided_at = now(),
      voided_by = '00000000-0000-0000-0000-000000000942', void_reason = null;
    raise exception 'FAIL 5: a void without a reason went in';
  exception when check_violation then null;
  end;
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000943"}', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.media_consents) then
    raise exception 'FAIL 5: a nurse without the record open sees the consent';
  end if;
end $$;
reset role;
\echo 'PASS 5: the consent is recorded with the tick, seen only with the record open'

rollback;
