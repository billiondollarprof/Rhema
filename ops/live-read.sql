-- ops/live-read.sql: the one read only question asked of the LIVE database
-- by .github/workflows/live-read.yml.
--
-- Why: live holds real patients, so an agent reads it only with Anthony's
-- yes, and only through this file, in a transaction that cannot write.
--
-- Never: return a name, a phone, a diagnosis or any record. Counts, times
-- and averages only. Replace this question with the next approved one.
--
-- Asked 2026-12-08 (request 296, his yes): how many clinical entries
-- reached the server more than 2 minutes after they were typed (saved on
-- the device with no network), and how long they took on average.

select l.table_name,
       count(*) as all_saves,
       count(*) filter (where l.happened_at - t.saved > interval '2 minutes') as sent_later,
       round(avg(extract(epoch from l.happened_at - t.saved) / 60)
             filter (where l.happened_at - t.saved > interval '2 minutes')) as average_minutes,
       round((percentile_cont(0.5) within group (order by extract(epoch from l.happened_at - t.saved) / 60)
             filter (where l.happened_at - t.saved > interval '2 minutes'))::numeric) as middle_minutes,
       round(max(extract(epoch from l.happened_at - t.saved) / 60)) as longest_minutes,
       min(l.happened_at)::date as first_day
from public.activity_log l
join (
  select 'nursing_notes' as tbl, id::text as rid, created_at as saved from public.nursing_notes
  union all select 'consultation_notes', id::text, created_at from public.consultation_notes
  union all select 'vital_signs', id::text, recorded_at from public.vital_signs
  union all select 'medications_given', id::text, given_at from public.medications_given
) t on t.tbl = l.table_name and t.rid = l.record_id
where l.action = 'insert'
group by l.table_name
order by l.table_name;

-- The same delays in bands, all four kinds together.
select case
         when l.happened_at - t.saved <= interval '2 minutes' then '1. at once'
         when l.happened_at - t.saved <= interval '15 minutes' then '2. within 15 minutes'
         when l.happened_at - t.saved <= interval '1 hour' then '3. within 1 hour'
         when l.happened_at - t.saved <= interval '6 hours' then '4. within 6 hours'
         else '5. more than 6 hours'
       end as band,
       count(*) as entries
from public.activity_log l
join (
  select 'nursing_notes' as tbl, id::text as rid, created_at as saved from public.nursing_notes
  union all select 'consultation_notes', id::text, created_at from public.consultation_notes
) t on t.tbl = l.table_name and t.rid = l.record_id
where l.action = 'insert'
group by 1
order by 1;
