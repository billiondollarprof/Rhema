-- =============================================================================
-- Undo of 20261224160000_the_hospitals_own_date.sql.
-- The rules go back to the database's own date, 1 hour behind Nigeria. No data
-- is lost. Do not run it between 00:00 and 01:00 in Nigeria: a record dated
-- today would stop it.
-- =============================================================================

-- ===== 1. A date that cannot be in the future =====
alter table public.patients
  drop constraint patients_date_of_birth_check,
  add constraint patients_date_of_birth_check
  check (date_of_birth <= current_date);
alter table public.patients
  drop constraint patients_first_registered_on_check,
  add constraint patients_first_registered_on_check
  check (first_registered_on is null
         or (first_registered_on >= date '1950-01-01' and first_registered_on <= current_date));
alter table public.medical_profiles
  drop constraint medical_profiles_last_menstrual_period_check,
  add constraint medical_profiles_last_menstrual_period_check
  check (last_menstrual_period <= current_date);
alter table public.antenatal_visits
  drop constraint antenatal_visits_visit_on_check,
  add constraint antenatal_visits_visit_on_check
  check (visit_on <= current_date);
alter table public.antenatal_tests
  drop constraint antenatal_tests_tested_on_check,
  add constraint antenatal_tests_tested_on_check
  check (tested_on <= current_date);
alter table public.previous_pregnancies
  drop constraint previous_pregnancies_born_on_check,
  add constraint previous_pregnancies_born_on_check
  check (born_on <= current_date);
alter table public.operation_consents
  drop constraint operation_consents_consented_on_check,
  add constraint operation_consents_consented_on_check
  check (consented_on <= current_date);
alter table public.operation_consents
  drop constraint operation_consents_witnessed_on_check,
  add constraint operation_consents_witnessed_on_check
  check (witnessed_on <= current_date);
alter table public.media_consents
  drop constraint media_consents_consented_on_check,
  add constraint media_consents_consented_on_check
  check (consented_on <= current_date);


-- ===== 2. The date a line gets when none is given =====
alter table public.antenatal_visits alter column visit_on set default current_date;
alter table public.announcements alter column show_until set default (current_date + 7);


-- ===== 3. Announcements: the days they may show =====
CREATE OR REPLACE FUNCTION private.send_announcement(body text, show_until date, client_key uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  earlier bigint;
  new_one bigint;
begin
  if not private.has_permission('announce') then
    raise exception 'Only staff with the Announce permission can announce' using errcode = '42501';
  end if;
  if show_until is not null and (show_until < current_date or show_until > current_date + 90) then
    raise exception 'Choose a date within the next 90 days' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('announcement:' || client_key::text));
  select id into earlier from public.announcements a where a.client_key = send_announcement.client_key;
  if earlier is not null then
    return earlier;
  end if;
  insert into public.announcements (body, show_until, client_key)
  values (trim(body), coalesce(show_until, current_date + 7), client_key)
  returning id into new_one;
  return new_one;
end;
$$;
