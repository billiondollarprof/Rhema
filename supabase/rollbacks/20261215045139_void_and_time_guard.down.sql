-- =============================================================================
-- Undo for 20261215045139_void_and_time_guard.sql: takes away the guards
-- for voids and dates, and the push service check. No data is touched.
-- =============================================================================

alter table public.push_devices drop constraint if exists push_devices_real_push_service;

drop trigger if exists allergies_guard_void on public.allergies;
drop trigger if exists antenatal_tests_guard_void on public.antenatal_tests;
drop trigger if exists antenatal_visits_guard_void on public.antenatal_visits;
drop trigger if exists conditions_guard_void on public.conditions;
drop trigger if exists consultation_notes_guard_void on public.consultation_notes;
drop trigger if exists medications_given_guard_void on public.medications_given;
drop trigger if exists nursing_notes_guard_void on public.nursing_notes;
drop trigger if exists operation_consents_guard_void on public.operation_consents;
drop trigger if exists patient_medications_guard_void on public.patient_medications;
drop trigger if exists patients_guard_void on public.patients;
drop trigger if exists previous_pregnancies_guard_void on public.previous_pregnancies;
drop trigger if exists vital_extras_guard_void on public.vital_extras;
drop trigger if exists vital_signs_guard_void on public.vital_signs;

drop function if exists private.guard_void_and_time();
