-- Undo 20261216042359_birth_time_midnight.sql: record_birth goes back to the
-- time-only check, and the new check function is dropped.

create or replace function private.record_birth(pregnancy bigint, p_born_on date, p_born_time time, babies jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := private.lagos_today();
  row_now public.pregnancies;
  mum public.patients;
  baby jsonb;
  baby_sex public.patient_sex;
  weight numeric;
  new_baby bigint;
  new_birth bigint;
  made bigint[] := '{}';
begin
  select * into row_now from public.pregnancies where id = pregnancy for update;
  if row_now.id is null then
    raise exception 'No such pregnancy' using errcode = '22023';
  end if;
  perform private.check_record(row_now.mother_id);
  -- A second tap, or a birth already recorded by somebody else.
  if row_now.state <> 'expecting' then
    raise exception 'already recorded' using errcode = '23505';
  end if;
  if p_born_on is null or p_born_on > today or p_born_on < today - 90 then
    raise exception 'Pick the day the baby was born, in the last 3 months' using errcode = '22023';
  end if;
  if p_born_on = today and p_born_time is not null
     and p_born_time > (now() at time zone 'Africa/Lagos')::time + interval '5 minutes' then
    raise exception 'The time of birth is later than now' using errcode = '22023';
  end if;
  if jsonb_typeof(babies) <> 'array' or jsonb_array_length(babies) not between 1 and 4 then
    raise exception 'Add each baby, 1 to 4' using errcode = '22023';
  end if;

  select * into mum from public.patients where id = row_now.mother_id;

  for baby in select * from jsonb_array_elements(babies) loop
    if baby ->> 'sex' not in ('female', 'male') then
      raise exception 'Pick boy or girl for each baby' using errcode = '22023';
    end if;
    baby_sex := (baby ->> 'sex')::public.patient_sex;
    weight := nullif(baby ->> 'weight_kg', '')::numeric;
    insert into public.patients (
        full_name, date_of_birth, sex, category, phone, email, address, town, lga, state, country,
        next_of_kin_name, next_of_kin_relationship, next_of_kin_phone, family_id, created_by
      )
    values (
      left('Baby of ' || mum.full_name, 120), p_born_on, baby_sex, 'family', mum.phone, null,
      mum.address, mum.town, mum.lga, mum.state, mum.country,
      mum.full_name, 'Mother', mum.phone, mum.family_id, me
    )
    returning id into new_baby;
    made := made || new_baby;

    insert into public.births (pregnancy_id, mother_id, baby_id, born_on, born_time, sex, weight_kg)
    values (pregnancy, row_now.mother_id, new_baby, p_born_on, p_born_time, baby_sex, weight)
    returning id into new_birth;
    insert into public.activity_log (actor_id, action, table_name, record_id, patient_id, changed_fields)
    values (me, 'insert', 'births', new_birth::text, row_now.mother_id, array['born_on']);
  end loop;

  update public.pregnancies
  set state = 'delivered', ended_on = p_born_on, updated_by = me, updated_at = now()
  where id = pregnancy;

  return jsonb_build_object('babies', to_jsonb(made));
end;
$$;

drop function private.birth_is_later_than_now(date, time, timestamp);
