-- =============================================================================
-- Undo for 20261215150204_pin_lock_on_server.sql: the database stops
-- checking the PIN lock, and the three public doors go back to exactly what
-- they were. Only the list of unlocked sessions is lost, which is harmless.
-- =============================================================================

alter role authenticator reset pgrst.db_pre_request;
notify pgrst, 'reload config';

drop function if exists public.check_request();

create or replace function public.check_my_pin(pin text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.check_my_pin(pin);
$$;

create or replace function public.set_my_pin(pin text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_my_pin(pin);
$$;

create or replace function public.note_presence(kind text)
returns void language sql security invoker set search_path = ''
as $$ select private.note_presence(kind); $$;

drop function if exists private.my_session_is_unlocked();
drop function if exists private.lock_my_session();
drop function if exists private.keep_my_session_unlocked();
drop function if exists private.unlock_my_session();
drop function if exists private.my_session_id();
drop table if exists private.unlocked_sessions;
