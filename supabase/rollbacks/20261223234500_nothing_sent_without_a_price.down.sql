-- =============================================================================
-- Undo of 20261223234500_nothing_sent_without_a_price.sql.
-- A price is optional again on a prescription and a lab request. No data is
-- lost.
-- =============================================================================

CREATE OR REPLACE FUNCTION private.prescribe(patient bigint, items jsonb, prescription_note text, send_to text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  new_id bigint;
  drugs text;
begin
  if not (select private.is_doctor()) then
    raise exception 'Only a doctor can prescribe' using errcode = '42501';
  end if;
  if send_to not in ('front_desk', 'pharmacy') then
    raise exception 'Send it to the Front Desk or the Pharmacy' using errcode = '22023';
  end if;
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 20 then
    raise exception 'Add between 1 and 20 drugs' using errcode = '22023';
  end if;
  -- A price, when given, is above 0 and below 100,000,000 naira (request 235).
  if exists (
    select 1 from jsonb_array_elements(items) item
    where nullif(item ->> 'price', '') is not null
      and ((item ->> 'price')::numeric <= 0 or (item ->> 'price')::numeric >= 100000000)
  ) then
    raise exception 'A price is above 0' using errcode = '22023';
  end if;

  -- Two taps at the same moment wait here for each other.
  perform pg_advisory_xact_lock(hashtext('prescribe:' || (select auth.uid())::text || ':' || patient::text));
  select string_agg(lower(trim(item ->> 'drug')), '|' order by lower(trim(item ->> 'drug')))
  into drugs from jsonb_array_elements(items) item;
  if exists (
    select 1 from public.prescriptions p
    where p.prescribed_by = (select auth.uid())
      and p.patient_id = patient
      and p.prescribed_at > now() - interval '30 seconds'
      and (select string_agg(lower(i.drug), '|' order by lower(i.drug))
           from public.prescription_items i where i.prescription_id = p.id) = drugs
  ) then
    return 'already_sent';
  end if;

  insert into public.prescriptions (patient_id, note, status)
  values (patient, nullif(trim(prescription_note), ''),
          case send_to when 'front_desk' then 'awaiting_payment'::public.prescription_status
                       else 'awaiting_dispense'::public.prescription_status end)
  returning id into new_id;

  insert into public.prescription_items (prescription_id, drug, strength, dose, how_often, days, quantity, note, price)
  select new_id, trim(item ->> 'drug'),
         nullif(trim(item ->> 'strength'), ''), nullif(trim(item ->> 'dose'), ''),
         nullif(trim(item ->> 'how_often'), ''), (item ->> 'days')::integer,
         nullif(trim(item ->> 'quantity'), ''), nullif(trim(item ->> 'note'), ''),
         round(nullif(item ->> 'price', '')::numeric, 2)
  from jsonb_array_elements(items) item;

  -- This doctor's price for next time (request 235: "record that price in
  -- case of next time... so that particular consultant can use it again").
  insert into public.my_prices (staff_id, kind, item, amount)
  select (select auth.uid()), 'drug',
         lower(trim(concat_ws(' ', trim(item ->> 'drug'), nullif(trim(item ->> 'strength'), '')))),
         round((item ->> 'price')::numeric, 2)
  from jsonb_array_elements(items) item
  where nullif(item ->> 'price', '') is not null
  on conflict (staff_id, kind, item) do update set amount = excluded.amount, updated_at = now();
  return 'sent';
end;
$$;

CREATE OR REPLACE FUNCTION private.request_lab(patient bigint, wanted text[], request_note text, send_to text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  clean text[];
begin
  if not (select private.has_permission('medical')) then
    raise exception 'Only doctors, nurses and the matron can request lab tests' using errcode = '42501';
  end if;
  -- front_desk: the Front Desk only; the Lab gets it once it is paid.
  -- both: the Front Desk and the Lab at once. laboratory: what an older
  -- screen sends for "Straight to the lab", now the same as both, because
  -- every request reaches the Front Desk (request 233).
  if send_to not in ('front_desk', 'both', 'laboratory') then
    raise exception 'Send it to the Front Desk, or to the Front Desk and the Lab' using errcode = '22023';
  end if;
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;

  -- Each test once, without spaces at the ends, in the order given.
  select array_agg(test order by first_at) into clean
  from (
    select trim(item) as test, min(position) as first_at
    from unnest(wanted) with ordinality as given(item, position)
    where length(trim(item)) between 2 and 80
    group by trim(item)
  ) tidy;
  if clean is null or cardinality(clean) = 0 or cardinality(clean) > 20 then
    raise exception 'Choose between 1 and 20 tests' using errcode = '22023';
  end if;

  -- Two taps at the same moment wait here for each other.
  perform pg_advisory_xact_lock(hashtext('lab-request:' || (select auth.uid())::text || ':' || patient::text));
  if exists (
    select 1 from public.lab_requests
    where requested_by = (select auth.uid())
      and patient_id = patient
      and tests = clean
      and requested_at > now() - interval '30 seconds'
  ) then
    return 'already_sent';
  end if;

  -- Every request waits for payment at the Front Desk; the Lab may still
  -- do the test before it is paid (request 232).
  insert into public.lab_requests (patient_id, tests, note, status, sent_to_lab)
  values (
    patient, clean, nullif(trim(request_note), ''),
    'awaiting_payment'::public.lab_status,
    send_to <> 'front_desk'
  );
  return 'sent';
end;
$$;

CREATE OR REPLACE FUNCTION private.request_lab(patient bigint, wanted text[], request_note text, send_to text, test_prices jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  clean text[];
begin
  if not (select private.has_permission('medical')) then
    raise exception 'Only doctors, nurses and the matron can request lab tests' using errcode = '42501';
  end if;
  -- front_desk: the Front Desk only; the Lab gets it once it is paid.
  -- both: the Front Desk and the Lab at once. laboratory: what an older
  -- screen sends for "Straight to the lab", now the same as both, because
  -- every request reaches the Front Desk (request 233).
  if send_to not in ('front_desk', 'both', 'laboratory') then
    raise exception 'Send it to the Front Desk, or to the Front Desk and the Lab' using errcode = '22023';
  end if;
  -- Prices: only a doctor or the matron sets them (request 235: "only doctors
  -- and matron that sets prices"); each above 0, for a test asked for.
  if test_prices is not null and test_prices <> '{}'::jsonb then
    if not (select private.sets_prices()) then
      raise exception 'Only a doctor or the matron sets prices' using errcode = '42501';
    end if;
    if jsonb_typeof(test_prices) <> 'object' or exists (
      select 1 from jsonb_each_text(test_prices) price
      where price.value::numeric <= 0 or price.value::numeric >= 100000000
         or not (trim(price.key) = any (select trim(test) from unnest(wanted) test))
    ) then
      raise exception 'A price is above 0, for a test asked for' using errcode = '22023';
    end if;
  end if;
  if not exists (select 1 from public.patients where id = patient and voided_at is null) then
    raise exception 'No such patient' using errcode = '22023';
  end if;

  -- Each test once, without spaces at the ends, in the order given.
  select array_agg(test order by first_at) into clean
  from (
    select trim(item) as test, min(position) as first_at
    from unnest(wanted) with ordinality as given(item, position)
    where length(trim(item)) between 2 and 80
    group by trim(item)
  ) tidy;
  if clean is null or cardinality(clean) = 0 or cardinality(clean) > 20 then
    raise exception 'Choose between 1 and 20 tests' using errcode = '22023';
  end if;

  -- Two taps at the same moment wait here for each other.
  perform pg_advisory_xact_lock(hashtext('lab-request:' || (select auth.uid())::text || ':' || patient::text));
  if exists (
    select 1 from public.lab_requests
    where requested_by = (select auth.uid())
      and patient_id = patient
      and tests = clean
      and requested_at > now() - interval '30 seconds'
  ) then
    return 'already_sent';
  end if;

  -- Every request waits for payment at the Front Desk; the Lab may still
  -- do the test before it is paid (request 232).
  insert into public.lab_requests (patient_id, tests, note, status, sent_to_lab, prices)
  values (
    patient, clean, nullif(trim(request_note), ''),
    'awaiting_payment'::public.lab_status,
    send_to <> 'front_desk',
    -- Keys tidied the same way as the tests (no spaces at the ends).
    (select jsonb_object_agg(trim(price.key), round(price.value::numeric, 2))
     from jsonb_each_text(coalesce(test_prices, '{}'::jsonb)) price)
  );

  -- This person's price for next time (request 235).
  insert into public.my_prices (staff_id, kind, item, amount)
  select (select auth.uid()), 'lab_test', lower(trim(price.key)), round(price.value::numeric, 2)
  from jsonb_each_text(coalesce(test_prices, '{}'::jsonb)) price
  on conflict (staff_id, kind, item) do update set amount = excluded.amount, updated_at = now();
  return 'sent';
end;
$$;
