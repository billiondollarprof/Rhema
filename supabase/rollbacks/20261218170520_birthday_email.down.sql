-- =============================================================================
-- Undo for 20261218170520_birthday_email.sql
--
-- Removes the birthday email: the Worker's three doors (public and hidden), the three private
-- functions, the daily cap and the birthday_emails table. The table holds only
-- a patient number, a day and a state for each email, no address and no words.
-- Dropping it loses that sending history, so on live this needs Anthony's yes.
-- =============================================================================

drop function if exists public.messenger_birthday_email_done(text, bigint, boolean, text);
drop function if exists public.messenger_birthday_email_claim(text);
drop function if exists public.messenger_birthday_emails_today(text);
drop function if exists messenger_door.birthday_email_done(text, bigint, boolean, text);
drop function if exists messenger_door.birthday_email_claim(text);
drop function if exists messenger_door.birthday_emails_today(text);
drop function if exists private.messenger_birthday_email_done(text, bigint, boolean, text);
drop function if exists private.messenger_birthday_email_claim(text);
drop function if exists private.messenger_birthday_emails_today(text);
drop function if exists private.birthday_email_cap();
drop table if exists public.birthday_emails;
