-- Undo 20261217031646_website_door_hidden.sql: the public door runs with the
-- owner's rights again, and the hidden schema goes.
create or replace function public.website_content()
returns jsonb language sql stable security definer set search_path = ''
as $$ select private.website_content() $$;
revoke execute on function public.website_content() from public;
grant execute on function public.website_content() to anon, authenticated;
drop function website_door.content();
drop schema website_door;
