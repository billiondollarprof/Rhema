#!/usr/bin/env bash
# =============================================================================
# load-test.sh: start a throwaway Supabase, make 50 made up staff and 5,000
# made up patients, then run scripts/load-test.mjs (all 50 using the app at
# the same moment).
#
# Why: request 292 (2026-12-07). Runs on GitHub's computer
# (.github/workflows/load-test.yml). Needs Docker and the Supabase CLI.
#
# Never: run against the hospital's projects. Everything here is local and
# thrown away when the job ends. The password below exists only inside this
# throwaway copy; the real app has no passwords.
# =============================================================================
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"
STAFF="${STAFF:-50}"
export LOAD_PASSWORD="made-up-load-test-only"

# ===== 1. Throwaway Supabase: database, sign in and the API =====
supabase start -x studio,storage-api,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor,realtime,mailpit
eval "$(supabase status -o env)"
KEY="${PUBLISHABLE_KEY:-${ANON_KEY:-}}"
SECRET="${SERVICE_ROLE_KEY:-${SECRET_KEY:-}}"
test -n "$KEY" && test -n "$SECRET" || { echo "Local keys not found"; exit 1; }

# ===== 2. The made up staff: invited, a sign in account each, then a staff row =====
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -c "
insert into public.staff_invites (email, full_name, role)
select 'load' || n || '@test.rhema', 'Load Staff ' || n,
       (case when n % 2 = 1 then 'front_desk' else 'nurse' end)::public.staff_role
from generate_series(1, $STAFF) as n;"
for n in $(seq 1 "$STAFF"); do
  curl -fsS -X POST "$API_URL/auth/v1/admin/users" \
    -H "apikey: $SECRET" -H "Authorization: Bearer $SECRET" -H "Content-Type: application/json" \
    -d "{\"email\":\"load$n@test.rhema\",\"password\":\"$LOAD_PASSWORD\",\"email_confirm\":true}" > /dev/null
done
psql "$DB_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
update public.staff_invites set status = 'accepted', accepted_at = now() where email like 'load%@test.rhema';
insert into public.staff (id, full_name, email, role, room_id)
select u.id, i.full_name, u.email, i.role, (select id from public.rooms where name = 'Consultant Room 1')
from auth.users u join public.staff_invites i on i.email = u.email
where u.email like 'load%@test.rhema';
-- 5,000 made up patients, so the lists are the size of a busy hospital's.
insert into public.patients (full_name, date_of_birth, sex, created_by)
select 'Made Up Patient ' || n, date '1960-01-01' + (n % 20000), (case when n % 2 = 0 then 'male' else 'female' end)::public.patient_sex,
       (select id from public.staff where email = 'load1@test.rhema')
from generate_series(1, 5000) as n;
SQL
ROOM_ID=$(psql "$DB_URL" -At -c "select id from public.rooms where name = 'Consultant Room 1'")

# ===== 3. Everybody at once =====
API_URL="$API_URL" KEY="$KEY" STAFF="$STAFF" DURATION="${DURATION:-60}" ROOM_ID="$ROOM_ID" node scripts/load-test.mjs
