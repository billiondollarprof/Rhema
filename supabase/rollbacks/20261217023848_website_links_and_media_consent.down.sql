-- Undo 20261217023848_website_links_and_media_consent.sql: removes the
-- website's tables and doors and the media consent. Deletes what was
-- published and every media consent recorded: ask Anthony first.

drop table if exists public.media_consents;

drop function if exists public.website_content();
drop function if exists private.website_content();
drop function if exists public.website_set_platform(text);
drop function if exists public.website_remove(text, bigint);
drop function if exists public.website_add_words(text, text, boolean);
drop function if exists public.website_add_link(text, text, text, boolean);
drop function if exists private.website_set_platform(text);
drop function if exists private.website_remove(text, bigint);
drop function if exists private.website_add_words(text, text, boolean);
drop function if exists private.website_add_link(text, text, text, boolean);

drop table if exists public.website_settings;
drop table if exists public.website_words;
drop table if exists public.website_links;
