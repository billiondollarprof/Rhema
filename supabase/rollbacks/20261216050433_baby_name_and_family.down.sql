-- Undo 20261216050433_baby_name_and_family.sql: the Add name functions go,
-- and the families lose the "kind" mark. Names already added stay, and the
-- families made stay (they are ordinary families without the mark).

drop function public.add_baby_name(bigint, text, text);
drop function private.add_baby_name(bigint, text, text);
drop function public.baby_name_start(bigint);
drop function private.baby_name_start(bigint);
alter table public.families drop column kind;
