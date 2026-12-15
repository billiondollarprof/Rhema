/*
 * scripts/load-test.mjs: many made up staff use the app at the same moment,
 * and we measure how fast each answer comes back and whether any fails.
 *
 * Why: request 292 (Anthony, 2026-12-07: "go on with the error report and
 * load test"). It makes the same database calls the busiest screens make:
 * Home (today's counts and the open queue), Patients (the list), opening a
 * record, registering a patient, sending a patient to a room, and the
 * "still here" signal every open app sends.
 *
 * How: run by scripts/load-test.sh, which starts a throwaway Supabase on the
 * test machine and makes the staff. It is given:
 *   API_URL, KEY           the throwaway Supabase and its public key
 *   STAFF                  how many staff (made up: load1@test.rhema ...)
 *   DURATION               how long they keep working
 *   ROOM_ID                a room to send patients to
 * It ends with a table, and fails (exit 1) when any call failed or the
 * slowest 5 in 100 took longer than LIMIT_MS.
 *
 * Never: point it at the testing or live Supabase. It writes made up
 * patients and only ever runs against the throwaway one.
 */
import { createClient } from '@supabase/supabase-js'

// ===== 1. Settings =====
const API_URL = process.env.API_URL
const KEY = process.env.KEY
const STAFF = Number(process.env.STAFF ?? 50)
const DURATION = Number(process.env.DURATION ?? 60)
const ROOM_ID = Number(process.env.ROOM_ID)
const LIMIT_MS = Number(process.env.LIMIT_MS ?? 1500)
const PASSWORD = process.env.LOAD_PASSWORD ?? 'made-up-load-test-only'
if (!API_URL || !KEY || !ROOM_ID) {
  console.error('load-test: API_URL, KEY and ROOM_ID are needed')
  process.exit(1)
}
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API_URL)) {
  console.error('load-test: only ever against the throwaway Supabase on this machine')
  process.exit(1)
}

// The same columns the Patients screen asks for (web/lib/patients/patients.ts).
const CARD_COLUMNS =
  'id, patient_number, full_name, date_of_birth, sex, category, phone, email, address, town, lga, state, country, next_of_kin_name, next_of_kin_relationship, next_of_kin_phone, from_old_file, family_id, family:families(family_number), created_at, first_registered_on'

// ===== 2. Timing each call =====
const timings = {}
const failures = {}
async function timed(name, call) {
  const started = performance.now()
  let problem = null
  try {
    const result = await call()
    if (result && result.error) problem = result.error.code || result.error.message
  } catch (error) {
    problem = error.message
  }
  ;(timings[name] ??= []).push(performance.now() - started)
  if (problem) (failures[name] ??= []).push(problem)
}

// ===== 3. One member of staff at work =====
async function work(index) {
  const client = createClient(API_URL, KEY, { auth: { persistSession: false } })
  const email = `load${index}@test.rhema`
  const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD })
  if (signIn.error) {
    ;(failures['sign in'] ??= []).push(signIn.error.message)
    return
  }
  const staffId = signIn.data.user.id
  // The database keeps the PIN lock too (request 328): a fresh sign in
  // sets a PIN, which unlocks this session, as the app does.
  const pinSet = await client.rpc('set_my_pin', { pin: '2468' })
  if (pinSet.error) {
    ;(failures['set PIN'] ??= []).push(pinSet.error.message)
    return
  }
  // load-test.sh makes odd numbers front desk and even numbers nurses. Each does
  // only their own role's work: the database refuses the rest, on purpose
  // (front desk may not open a medical record; a nurse does not register).
  const frontDesk = index % 2 === 1
  const today = new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
  const until = Date.now() + DURATION * 1000
  let round = 0
  while (Date.now() < until) {
    round += 1
    // Home: today's counts and the open queue, as the screen asks for them.
    await timed('Home: counts', () =>
      Promise.all([
        client
          .from('patients')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', today),
        client
          .from('queue_entries')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'waiting'),
      ]).then((answers) => answers.find((answer) => answer.error) ?? answers[0]),
    )
    await timed('Home: open queue', () =>
      client
        .from('queue_entries')
        .select(
          'id, patient_id, status, note, created_at, priority, room:rooms(id, name, kind), patient:patients(patient_number, full_name, category)',
        )
        .neq('status', 'done')
        .order('created_at', { ascending: true }),
    )
    // Patients: the newest 30.
    let list = null
    await timed('Patients: list', async () => {
      const answer = await client
        .from('patients')
        .select(CARD_COLUMNS)
        .is('voided_at', null)
        .order('created_at', { ascending: false })
        .limit(30)
      list = answer.data
      return answer
    })
    // A nurse opens one record (this also writes to the activity log).
    if (!frontDesk && list && list.length) {
      const patient = list[Math.floor(Math.random() * list.length)]
      await timed('Open a record', () => client.rpc('open_record', { patient: patient.id }))
    }
    // Front desk, every third round: register a made up patient and send
    // them to a room.
    if (frontDesk && round % 3 === 1) {
      let created = null
      await timed('Register a patient', async () => {
        const answer = await client
          .from('patients')
          .insert({
            full_name: `Made Up Load ${index}-${round}`,
            date_of_birth: '1990-01-01',
            sex: round % 2 ? 'female' : 'male',
            created_by: staffId,
          })
          .select('id')
          .single()
        created = answer.data
        return answer
      })
      if (created) {
        await timed('Send to a room', () =>
          client
            .from('queue_entries')
            .insert({ patient_id: created.id, room_id: ROOM_ID, sent_by: staffId }),
        )
      }
    }
    // The "still here" signal an open app sends.
    await timed('Still here signal', () => client.rpc('note_presence', { kind: 'seen' }))
    // A person pauses between taps: 1 to 3 seconds.
    await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 2000))
  }
}

// ===== 4. Everybody at once, then the table =====
const started = Date.now()
await Promise.all(Array.from({ length: STAFF }, (_, index) => work(index + 1)))
const seconds = (Date.now() - started) / 1000

const percentile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
}
let calls = 0
let bad = false
console.log(`\n${STAFF} staff at once for ${seconds.toFixed(0)} seconds\n`)
console.log('Call                  Calls   Middle   Slowest 5%   Slowest   Failed')
for (const [name, values] of Object.entries(timings)) {
  calls += values.length
  const p95 = percentile(values, 0.95)
  const failed = (failures[name] ?? []).length
  if (failed || p95 > LIMIT_MS) bad = true
  console.log(
    `${name.padEnd(20)} ${String(values.length).padStart(6)} ${percentile(values, 0.5).toFixed(0).padStart(6)} ms ${p95
      .toFixed(0)
      .padStart(8)} ms ${Math.max(...values)
      .toFixed(0)
      .padStart(7)} ms ${String(failed).padStart(6)}`,
  )
}
for (const [name, problems] of Object.entries(failures)) {
  console.log(`  ${name} failed: ${[...new Set(problems)].slice(0, 3).join('; ')}`)
  bad = true
}
console.log(`\n${calls} calls, ${(calls / seconds).toFixed(1)} a second.`)
console.log(
  bad
    ? `LOAD TEST FAILED (limit: slowest 5% under ${LIMIT_MS} ms, no failures)`
    : 'LOAD TEST PASSED',
)
process.exit(bad ? 1 : 0)
