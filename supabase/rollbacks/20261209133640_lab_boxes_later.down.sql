-- =============================================================================
-- Undo 20261209133640_lab_boxes_later.sql: a test is done at its first
-- result again. Removes the boxes_left column: which results had boxes
-- still to come is lost, the results themselves stay. On live this needs
-- Anthony's yes in writing.
-- =============================================================================

create or replace function private.lab_request_all_resulted(request bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1
    from public.lab_requests r, unnest(r.tests) as asked(test)
    where r.id = request
      and not exists (
        select 1 from public.lab_results res
        where res.request_id = r.id and res.voided_at is null
          and lower(trim(res.test)) = lower(trim(asked.test))
      )
  );
$$;


create or replace function private.record_lab_results(request bigint, patient bigint, items jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted public.lab_requests;
  for_patient bigint := patient;
  item jsonb;
  saved integer := 0;
begin
  if not (select private.has_permission('lab')) then
    raise exception 'Only the Laboratory can record results' using errcode = '42501';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 20 then
    raise exception 'Type between 1 and 20 results' using errcode = '22023';
  end if;

  if request is not null then
    -- Locked: two sends at the same moment wait for each other.
    select * into wanted from public.lab_requests where id = request for update;
    if not found then
      raise exception 'No such lab request' using errcode = '22023';
    end if;
    if wanted.status = 'completed' then
      return 'already_done';
    end if;
    -- Not paid yet is no reason to wait (request 232).
    if wanted.status = 'voided' then
      raise exception 'This request was cancelled' using errcode = '22023';
    end if;
    -- Each result is for a test on the request.
    if exists (
      select 1 from jsonb_array_elements(items) given
      where not (lower(trim(coalesce(given ->> 'test', ''))) = any (
                   select lower(trim(asked)) from unnest(wanted.tests) asked))
    ) then
      raise exception 'A result is for a test on the request' using errcode = '22023';
    end if;
    -- At least one test with a result or a file (request 240h: the ones
    -- ready now; the rest stay pending).
    if not exists (
      select 1 from jsonb_array_elements(items) given
      where length(trim(coalesce(given ->> 'result', ''))) > 0 or given ->> 'file_key' is not null
    ) then
      return 'missing_tests';
    end if;
    for_patient := wanted.patient_id;
  else
    if not exists (select 1 from public.patients where id = for_patient and voided_at is null) then
      raise exception 'No such patient' using errcode = '22023';
    end if;
    -- A walk in result typed twice within 30 seconds is a double tap.
    perform pg_advisory_xact_lock(hashtext('lab-walkin:' || (select auth.uid())::text || ':' || for_patient::text));
    if exists (
      select 1 from public.lab_results
      where recorded_by = (select auth.uid())
        and patient_id = for_patient
        and request_id is null
        and recorded_at > now() - interval '30 seconds'
    ) then
      return 'already_done';
    end if;
  end if;

  for item in select value from jsonb_array_elements(items) loop
    -- A test left empty is still pending; a test that already has a result
    -- is not saved twice (corrections go through add_lab_result).
    if request is not null and (
         (length(trim(coalesce(item ->> 'result', ''))) = 0 and item ->> 'file_key' is null)
         or exists (select 1 from public.lab_results res
                    where res.request_id = request and res.voided_at is null
                      and lower(trim(res.test)) = lower(trim(item ->> 'test')))) then
      continue;
    end if;
    insert into public.lab_results (patient_id, request_id, test, result, file_key, file_name, file_type, file_size)
    values (
      for_patient, request,
      trim(item ->> 'test'), trim(item ->> 'result'),
      item ->> 'file_key', item ->> 'file_name', item ->> 'file_type',
      (item ->> 'file_size')::integer
    );
    saved := saved + 1;
  end loop;

  if request is not null then
    if saved = 0 then
      return 'already_done';
    end if;
    -- Sent now: the doctor is told again (one update, so the alert knows
    -- whether this send completed the request).
    if private.lab_request_all_resulted(request) then
      update public.lab_requests
      set results_at = clock_timestamp(), result_seen_at = null,
          status = 'completed', completed_at = now(), completed_by = (select auth.uid())
      where id = request;
    else
      update public.lab_requests
      set results_at = clock_timestamp(), result_seen_at = null
      where id = request;
    end if;
  end if;
  return 'saved';
end;
$$;

alter table public.lab_results drop column boxes_left;
