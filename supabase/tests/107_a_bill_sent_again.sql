-- =============================================================================
-- 107_a_bill_sent_again.sql: tests for a_bill_sent_again (request 367).
--
-- What this proves:
--   1. The same bill twice is one bill, whatever the order of its lines.
--   2. Sent again with another discount: still one bill, with the new discount.
--   3. A paid bill keeps its discount, and the doctor is told.
--   4. Other lines for the same amount are another bill; so is another
--      doctor's.
--
-- Runs inside one transaction that is rolled back. Made up people only.
-- =============================================================================

\set ON_ERROR_STOP on
begin;

-- ===== Setup: 1 desk, 2 admin at the desk, 3 doctor, 4 another doctor, 5 nurse =====
insert into auth.users (id, email)
select ('00000000-0000-0000-0000-00000000107' || n)::uuid, 't107-' || n || '@test.rhema' from generate_series(1, 5) n;
insert into public.staff (id, full_name, email, role, can_medical, can_admin) values
  ('00000000-0000-0000-0000-000000001071', 'T107 Desk',   't107-1@test.rhema', 'front_desk', false, false),
  ('00000000-0000-0000-0000-000000001072', 'T107 Admin',  't107-2@test.rhema', 'admin',      false, true),
  ('00000000-0000-0000-0000-000000001073', 'T107 Doctor', 't107-3@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001074', 'T107 Other',  't107-4@test.rhema', 'doctor',     true,  false),
  ('00000000-0000-0000-0000-000000001075', 'T107 Nurse',  't107-5@test.rhema', 'nurse',      true,  false);
update public.staff set can_admin = false where id::text like '%00000107_' and role <> 'admin';
update public.staff set can_medical = false where role in ('front_desk', 'admin') and id::text like '%00000107_';

create function pg_temp.be(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000107' || n || '"}', true);
  set local role authenticated;
end $$;
-- True when this person is refused.
create function pg_temp.refused(n int, what text) returns boolean language plpgsql as $$
begin
  perform pg_temp.be(n);
  begin
    execute what;
  exception when insufficient_privilege or invalid_parameter_value then
    reset role;
    return true;
  end;
  reset role;
  return false;
end $$;
create function pg_temp.bill(words text) returns bigint language sql security definer as
$$ select id from public.bills where note = words $$;
create function pg_temp.pat(words text) returns bigint language sql security definer as
$$ select id from public.patients where full_name = words $$;

insert into public.patients (full_name, date_of_birth, sex, created_by)
values ('T107 One', '1980-01-01', 'female', '00000000-0000-0000-0000-000000001071');


create function pg_temp.bills() returns bigint language sql as
$$ select count(*) from public.bills where patient_id = pg_temp.pat('T107 One') $$;

do $$
declare
  who bigint := pg_temp.pat('T107 One');
  two text := '[{"kind": "others", "item": "T107 a", "amount": 6000}, {"kind": "others", "item": "T107 b", "amount": 4000}]';
  turned text := '[{"kind": "others", "item": "T107 b", "amount": 4000}, {"kind": "others", "item": " T107 a", "amount": 6000.00}]';
begin
  perform pg_temp.be(3);
  if public.add_bill(who, turned::jsonb, null, 0) <> 'sent'
     or public.add_bill(who, turned::jsonb, null, 0) <> 'already_sent'
     or public.add_bill(who, two::jsonb, null, 0) <> 'already_sent' then
    raise exception 'FAIL 1: a double tap was not seen';
  end if;
  reset role;
  if pg_temp.bills() <> 1 then
    raise exception 'FAIL 1: a double tap made two bills';
  end if;

  perform pg_temp.be(3);
  if public.add_bill(who, two::jsonb, null, 2000) <> 'sent' then
    raise exception 'FAIL 2: the new discount was not taken';
  end if;
  reset role;
  if pg_temp.bills() <> 1 or (select discount from public.bills where patient_id = who) <> 2000
     or (select discount_by from public.bills where patient_id = who) is null then
    raise exception 'FAIL 2: a second bill, or the old discount';
  end if;
  perform pg_temp.be(3);
  perform public.add_bill(who, two::jsonb, null, 0);
  reset role;
  if (select discount from public.bills where patient_id = who) <> 0 then
    raise exception 'FAIL 2: the discount could not be taken off';
  end if;

  update public.bills set status = 'paid' where patient_id = who;
  perform pg_temp.be(3);
  if public.add_bill(who, two::jsonb, null, 500) <> 'discount_not_changed' then
    raise exception 'FAIL 3: a paid bill took a discount, or the doctor was not told';
  end if;

  if public.add_bill(who, '[{"kind": "others", "item": "T107 c", "amount": 10000}]', null, 0) <> 'sent' then
    raise exception 'FAIL 4: another bill for the same amount was lost';
  end if;
  reset role;
  perform pg_temp.be(4);
  if public.add_bill(who, two::jsonb, null, 0) <> 'sent' then
    raise exception 'FAIL 4: another doctor''s bill was lost';
  end if;
  reset role;
  if pg_temp.bills() <> 3 then
    raise exception 'FAIL 4: % bills, not 3', pg_temp.bills();
  end if;
  update public.bills set created_at = now() - interval '31 seconds' where patient_id = who;
  perform pg_temp.be(4);
  if public.add_bill(who, two::jsonb, null, 0) <> 'sent' then
    raise exception 'FAIL 4: the same bill later was refused';
  end if;
  reset role;
end $$;
\echo 'PASS 1: a double tap is one bill'
\echo 'PASS 2: sent again with another discount, the bill takes it'
\echo 'PASS 3: a paid bill keeps its discount, and the doctor is told'
\echo 'PASS 4: another bill for the same amount is another bill'

rollback;
