-- =============================================================================
-- Undo 20261214083918_messenger_doors_closed.sql: the public doors go back to
-- SECURITY DEFINER for anon and signed in users, as in the messaging
-- migration, the hidden schema goes, and the 4 table rules go.
-- =============================================================================

-- ===== 1. The 4 table rules =====
drop policy if exists no_direct_use on public.message_queue;
drop policy if exists no_direct_use on public.message_stops;
drop policy if exists no_direct_use on public.patient_messages;
drop policy if exists no_direct_use on public.message_early_news;

-- ===== 2. The public doors as they were =====
create or replace function public.messenger_queue_today(secret text)
returns integer language sql security definer set search_path = ''
as $$ select private.messenger_queue_today(secret); $$;

create or replace function public.messenger_claim(secret text)
returns jsonb language sql security definer set search_path = ''
as $$ select private.messenger_claim(secret); $$;

create or replace function public.messenger_sent(secret text, queue_id bigint, accepted boolean,
                                                 provider_id text default null, error text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.messenger_sent(secret, queue_id, accepted, provider_id, error); $$;

create or replace function public.messenger_whatsapp_status(secret text, provider_id text, news text,
                                                            error text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.messenger_whatsapp_status(secret, provider_id, news, error); $$;

create or replace function public.messenger_sms_status(secret text, provider_id text, delivered boolean,
                                                       error text default null)
returns text language sql security definer set search_path = ''
as $$ select private.messenger_sms_status(secret, provider_id, delivered, error); $$;

create or replace function public.messenger_incoming(secret text, from_phone text, via text,
                                                     provider_id text, words text default null,
                                                     button text default null,
                                                     answers_provider_id text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.messenger_incoming(secret, from_phone, via, provider_id, words, button, answers_provider_id); $$;

create or replace function public.messenger_auto_reply(secret text, to_phone text, words text,
                                                       provider_id text default null)
returns text language sql security definer set search_path = ''
as $$ select private.messenger_auto_reply(secret, to_phone, words, provider_id); $$;

grant execute on function public.messenger_queue_today(text)                          to authenticated;
grant execute on function public.messenger_claim(text)                                to authenticated;
grant execute on function public.messenger_sent(text, bigint, boolean, text, text)    to authenticated;
grant execute on function public.messenger_whatsapp_status(text, text, text, text)    to authenticated;
grant execute on function public.messenger_sms_status(text, text, boolean, text)      to authenticated;
grant execute on function public.messenger_incoming(text, text, text, text, text, text, text) to authenticated;
grant execute on function public.messenger_auto_reply(text, text, text, text)         to authenticated;

-- ===== 3. The hidden schema =====
drop schema messenger_door cascade;
