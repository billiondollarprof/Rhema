-- =============================================================================
-- 112_patient_details_log_closed.sql: every table in the app has a rule.
--
-- What this is: Supabase's security check goes red when a table has RLS and no
-- rule (2026-12-27). This finds it here, before the push, for every table.
--
-- Reads only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

do $$
declare missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
    and not exists (select 1 from pg_policy p where p.polrelid = c.oid);
  if missing is not null then
    raise exception 'FAIL 1: no rule on: %', missing;
  end if;
  if not exists (select 1 from pg_policy p
                 where p.polrelid = 'public.patient_details_edits'::regclass
                   and pg_get_expr(p.polqual, p.polrelid) = 'false'
                   and pg_get_expr(p.polwithcheck, p.polrelid) = 'false') then
    raise exception 'FAIL 1: the rule on the log lets somebody in';
  end if;
end $$;
\echo 'PASS 1: every table has a rule, and the log of patient edits says no'

rollback;
