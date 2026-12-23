/*
 * scripts/screens/list/data-staff.cjs: made up staff, shifts, and the activity log.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const NOW = Date.now()
const ago = (minutes) => new Date(NOW - minutes * 60000).toISOString()
const person = (n, name, role, room) => ({
  id: `00000000-0000-0000-0000-00000000f0${n}`,
  full_name: name,
  email: `made-up${n}@example.com`,
  role,
  room_id: room,
  is_active: true,
  revoked_at: null,
  can_patients: true,
  can_medical: true,
  can_pharmacy: false,
  can_lab: false,
  can_announce: false,
  can_admin: false,
})
const STAFF_ROWS = [
  person(1, 'Akpodiogaga Prisca', 'nurse', 6),
  person(2, 'Celebrate Jacob', 'laboratory', 8),
  person(3, 'Dr. Evans', 'doctor', 2),
  person(4, 'Esther Ofoesuwa', 'pharmacy', 9),
]
// Request 310: a nurse revoked on 3 December, in Nursing Station 1 (room 6).
const REVOKED_ROWS = [
  {
    ...person(5, 'Blessing Okoro', 'nurse', 6),
    is_active: false,
    revoked_at: '2026-12-03T10:00:00Z',
  },
]
// Request 311: made up shifts. Nurse Prisca's shift is extended; Dr. Evans
// was stopped by the admin at the end of his shift; the system has learned
// Celebrate Jacob's pattern.
const inMinutes = (minutes) => new Date(NOW + minutes * 60000).toISOString()
const myShift = (endsInMinutes) => ({
  needs_shift: true,
  open: { id: 41, started_at: ago(11 * 60), ends_at: inMinutes(endsInMinutes), extended: false },
  ask_next: true,
  usual_hours: null,
})
const EXTENDED_ROWS = [
  {
    id: 42,
    staff_id: '00000000-0000-0000-0000-00000000f01',
    started_at: ago(13 * 60),
    ends_at: inMinutes(120),
    extended_why: 'extended',
    person: { full_name: 'Akpodiogaga Prisca', role: 'nurse' },
  },
]
const SUGGESTION_ROWS = [
  {
    staff_id: '00000000-0000-0000-0000-00000000f02',
    full_name: 'Celebrate Jacob',
    hours_on: 24,
    hours_off: 48,
  },
]
const SHIFT_EXTRA = {
  '/rest/v1/staff_shifts': () => EXTENDED_ROWS,
  '/rpc/shift_suggestions': () => SUGGESTION_ROWS,
}
const STAFF_SESSIONS = [
  { staff_id: STAFF_ROWS[0].id, started_at: ago(120), last_seen_at: ago(1), ended_at: null },
  { staff_id: STAFF_ROWS[1].id, started_at: ago(500), last_seen_at: ago(380), ended_at: ago(380) },
  {
    staff_id: STAFF_ROWS[2].id,
    started_at: ago(60 * 30),
    last_seen_at: ago(60 * 26),
    ended_at: null,
  },
]

// One person's stretches when the screen asks for one person (staff_id=eq.),
// else everybody's (request 302: each person's last stretch is looked up).
const sessionsFor = (req) => {
  const one = /staff_id=eq\.([^&]+)/.exec(req.url())
  return one
    ? STAFF_SESSIONS.filter((s) => s.staff_id === decodeURIComponent(one[1]))
    : STAFF_SESSIONS
}

const line = (id, minutes, table, action, fields) => ({
  id,
  happened_at: ago(minutes),
  actor_id: STAFF_ROWS[0].id,
  action,
  table_name: table,
  record_id: String(id),
  patient_id: 1,
  changed_fields: fields,
  patient: { patient_number: 'RMC-000012' },
})
const STAFF_LINES = [
  // Request 296: saved on the device with no network, uploaded 40 minutes later.
  { ...line(1, 5, 'vital_signs', 'insert', null), saved_on_device_at: ago(45) },
  line(6, 15, 'record_openings', 'offline_copy', null),
  line(2, 25, 'medications_given', 'insert', null),
  line(3, 70, 'record_openings', 'view', null),
  line(4, 60 * 26, 'nursing_notes', 'insert', null),
  line(5, 60 * 27, 'patients', 'update', ['phone', 'address']),
]

module.exports = {
  NOW,
  ago,
  person,
  STAFF_ROWS,
  REVOKED_ROWS,
  inMinutes,
  myShift,
  EXTENDED_ROWS,
  SUGGESTION_ROWS,
  SHIFT_EXTRA,
  STAFF_SESSIONS,
  sessionsFor,
  line,
  STAFF_LINES,
}
