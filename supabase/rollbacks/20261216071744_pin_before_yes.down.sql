-- Undo 20261216071744_pin_before_yes.sql: the 7 doors go back to the ones
-- without a PIN, exactly as they were written, and the PIN check goes.

drop function public.admit_patient(bigint, text);
drop function public.set_patient_messages(bigint, boolean, text);
drop function public.end_pregnancy(bigint, text);
drop function public.void_bill(bigint, text);
drop function public.cancel_lab_result(bigint, text, text);
drop function public.disconnect_drive(text);
drop function public.set_message_kind(text, boolean, text, text);
drop function private.pin_first(text);

-- admit_patient from supabase/migrations/20261123215523_inpatient_bill.sql
create function public.admit_patient(patient bigint)
returns text language sql set search_path = ''
as $$ select private.admit_patient(patient); $$;
revoke execute on function public.admit_patient(bigint)     from public, anon;
grant  execute on function public.admit_patient(bigint)     to authenticated;

-- set_patient_messages from supabase/migrations/20261214062417_messaging.sql
create function public.set_patient_messages(patient bigint, stop boolean)
returns text language sql security invoker set search_path = ''
as $$ select private.set_patient_messages(patient, stop); $$;
revoke execute on function public.set_patient_messages(bigint, boolean)   from public, anon;
grant  execute on function public.set_patient_messages(bigint, boolean)   to authenticated;

-- end_pregnancy from supabase/migrations/20261215013615_births_and_vaccines.sql
create function public.end_pregnancy(pregnancy bigint)
returns text language sql set search_path = ''
as $$ select private.end_pregnancy(pregnancy); $$;
revoke execute on function public.end_pregnancy(bigint)                    from public, anon;
grant  execute on function public.end_pregnancy(bigint)                    to authenticated;

-- void_bill from supabase/migrations/20261122204301_bills.sql
create function public.void_bill(bill bigint)
returns text
language sql
set search_path = ''
as $$ select private.void_bill(bill); $$;
revoke execute on function public.void_bill(bigint) from public, anon;
grant  execute on function public.void_bill(bigint) to authenticated;

-- cancel_lab_result from supabase/migrations/20261116145838_paid_sending_stock_titles_lab_corrections.sql
create function public.cancel_lab_result(result_id bigint, why text)
returns text language sql security invoker set search_path = ''
as $$ select private.cancel_lab_result(result_id, why); $$;
revoke execute on function public.cancel_lab_result(bigint, text) from public, anon;
grant  execute on function public.cancel_lab_result(bigint, text) to authenticated;

-- disconnect_drive from supabase/migrations/20261117213052_drive_monthly_backup.sql
create function public.disconnect_drive()
returns void language sql security invoker set search_path = ''
as $$ select private.disconnect_drive(); $$;
revoke execute on function public.disconnect_drive() from public, anon;
grant  execute on function public.disconnect_drive() to authenticated;

-- set_message_kind from supabase/migrations/20261214062417_messaging.sql
create function public.set_message_kind(kind_key text, turn_on boolean, how text)
returns text language sql security invoker set search_path = ''
as $$ select private.set_message_kind(kind_key, turn_on, how); $$;
revoke execute on function public.set_message_kind(text, boolean, text)   from public, anon;
grant  execute on function public.set_message_kind(text, boolean, text)   to authenticated;

