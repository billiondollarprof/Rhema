-- =============================================================================
-- Undo for 20261214062417_messaging.sql
--
-- Removes messages to patients: the doors, the functions, the queue, the
-- conversation with patients, the stopped phones, the kinds of message, and
-- the doctor's "Come back on". On live this loses every message record,
-- every patient's reply and every stop (a patient who asked to stop would
-- be messaged again if the feature came back): it needs Anthony's explicit
-- yes in writing.
-- =============================================================================

drop function if exists public.messenger_queue_today(text);
drop function if exists public.messenger_claim(text);
drop function if exists public.messenger_sent(text, bigint, boolean, text, text);
drop function if exists public.messenger_whatsapp_status(text, text, text, text);
drop function if exists public.messenger_sms_status(text, text, boolean, text);
drop function if exists public.messenger_incoming(text, text, text, text, text, text, text);
drop function if exists public.messenger_auto_reply(text, text, text, text);
drop function if exists public.set_patient_messages(bigint, boolean);
drop function if exists public.patient_messages_state(bigint);
drop function if exists public.set_message_kind(text, boolean, text);
drop function if exists public.messages_summary(date, date);
drop function if exists public.messages_inbox();
drop function if exists public.messages_thread(text);
drop function if exists public.messages_answer_start(text, text);
drop function if exists public.messages_answer_result(bigint, text);

drop function if exists private.messenger_queue_today(text);
drop function if exists private.messenger_claim(text);
drop function if exists private.messenger_sent(text, bigint, boolean, text, text);
drop function if exists private.messenger_whatsapp_status(text, text, text, text);
drop function if exists private.messenger_sms_status(text, text, boolean, text);
drop function if exists private.messenger_incoming(text, text, text, text, text, text, text);
drop function if exists private.messenger_auto_reply(text, text, text, text);
drop function if exists private.message_to_sms(bigint, text);
drop function if exists private.message_forward(bigint, text);
drop function if exists private.set_patient_messages(bigint, boolean);
drop function if exists private.patient_messages_state(bigint);
drop function if exists private.set_message_kind(text, boolean, text);
drop function if exists private.messages_summary(date, date);
drop function if exists private.messages_inbox();
drop function if exists private.messages_thread(text);
drop function if exists private.messages_answer_start(text, text);
drop function if exists private.messages_answer_result(bigint, text);
drop function if exists private.messages_due(date);

drop table if exists public.patient_messages;
drop table if exists public.message_early_news;
drop table if exists public.message_queue;
drop table if exists public.message_stops;
drop table if exists public.message_kinds;

drop function if exists private.message_step(text);
drop function if exists private.patient_of_phone(text);
drop function if exists private.phone_stopped(text);
drop function if exists private.phone_local(text);
drop function if exists private.phone_international(text);
drop function if exists private.is_messenger(text);
drop function if exists private.lagos_today();

drop trigger if exists consultation_notes_come_back_on on public.consultation_notes;
drop function if exists private.check_come_back_on();
alter table public.consultation_notes drop column if exists come_back_on;
