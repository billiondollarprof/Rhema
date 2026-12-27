/*
 * scripts/screens/list/data-record.cjs: made up bills, a stay, and a day on one record.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { PATIENT, detailsLog } = require('../mock.cjs')
// A made up day on one record (request 217c): two medicines on the chart,
// two doses, a consultation with a plan, and vital signs. Times are hours ago.
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString()
const NURSE = { full_name: 'Nurse Bisi Ade' }
const DOCTOR = { full_name: 'Dr Emeka Obi' }
const NOT_VOIDED = { voided_at: null, void_reason: null, voider: null }
// A made up bill (request 235, part 3): two lines, not paid yet.
const BILL_ROWS = [
  {
    id: 1,
    patient_id: 1,
    note: null,
    status: 'awaiting_payment',
    created_at: hoursAgo(1),
    created_by: 'someone-else',
    patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
    maker: DOCTOR,
    lines: [
      { id: 1, kind: 'dressing', item: 'Wound dressing', amount: 5000 },
      { id: 2, kind: 'bed', item: 'Bed fee, 2 days', amount: 10000 },
    ],
  },
]
// The same bill with a discount of 1,500 (request 356): 10% of 15,000.
const DISCOUNT_BILL_ROWS = BILL_ROWS.map((bill) => ({ ...bill, discount: 1500 }))
// An inpatient (request 240): the stay, and its statement with a medicine
// given, a take home prescription, a lab test paid, and a deposit.
const STAY = { id: 1, admitted_at: hoursAgo(30), admitter: { full_name: 'Front Desk Ada' } }
// The app reads admissions two ways (lib/stay/stay.ts): one patient's open stay
// (one record) and everybody in the hospital now (a list of patient numbers,
// for the In and Out pill, request 258). Each gets its own shape, or the list
// read breaks with "t.map is not a function" (found 2026-12-02, request 269).
// A patient registered long ago, with a second phone number (request 358).
const EDIT_LOCKED = {
  '/rest/v1/patients': { ...PATIENT, created_at: '2026-01-05T09:00:00Z' },
  '/rest/v1/patient_phones': [{ phone: '08099990000' }],
  'rpc/patient_details_log': detailsLog(2),
}

// Made up people who owe (request 276): a stay discharged on credit and an
// outpatient's old drugs.
const DEBT_ROWS = [
  {
    patient_id: 11,
    full_name: 'Ada Obi',
    patient_number: 'RMC-000011',
    owed: 30000,
    since: hoursAgo(72),
    state: 'discharged',
    last_touched: hoursAgo(72),
  },
  {
    patient_id: 12,
    full_name: 'Chuka Eze',
    patient_number: 'RMC-000012',
    owed: 1500,
    since: hoursAgo(50),
    state: 'outpatient',
    last_touched: hoursAgo(50),
  },
]
const ADMISSIONS = (request) =>
  request.url().includes('select=patient_id') ? [{ patient_id: 1 }] : STAY
const STATEMENT = {
  admitted: true,
  admission_id: 1,
  admitted_at: hoursAgo(30),
  medicines: [
    { id: 7, medicine: 'Ceftriaxone 1 g injection', doses: 6, dose_price: 2500, amount: 15000 },
    // Request 247: given, with no price yet.
    { id: 8, medicine: 'Metronidazole 500 mg infusion', doses: 2, dose_price: null, amount: null },
  ],
  prescriptions: [
    { id: 3, at: hoursAgo(2), paid: false, drugs: 'Amoxicillin 500 mg capsule', amount: 1500 },
  ],
  labs: [{ id: 4, at: hoursAgo(20), paid: true, tests: 'Widal', amount: 3000 }],
  bills: [],
  billed: 0,
  deposits: 50000,
  paid: 50000,
  balance: -50000,
}
// What prescription 3 above is made of.
const STATEMENT_DRUGS = [
  { prescription_id: 3, drug: 'Amoxicillin', strength: '500 mg capsule', price: 1500 },
]
const PAID_STATEMENT = {
  ...STATEMENT,
  medicines: [],
  prescriptions: [],
  labs: [],
  bills: [{ id: 9, at: hoursAgo(1), status: 'paid', total: 69500 }],
  billed: 69500,
  paid: 69500,
  balance: 0,
}
const RECORD_DAY = {
  'rest/v1/patient_medications': [
    {
      id: 1,
      ...NOT_VOIDED,
      medicine: 'Artemether/Lumefantrine 80/480 mg tablet',
      dose: '1 tablet',
      how_often: 'Twice daily',
      status: 'active',
      created_at: hoursAgo(14),
      author: DOCTOR,
    },
    {
      id: 2,
      ...NOT_VOIDED,
      medicine: 'Paracetamol 500 mg tablet',
      dose: '1 g',
      how_often: 'Every 8 hours',
      status: 'active',
      created_at: hoursAgo(14),
      author: DOCTOR,
    },
  ],
  'rest/v1/medications_given': [
    // A dose that was due and not given (request 219c, number 2).
    {
      id: 3,
      ...NOT_VOIDED,
      medication_id: 2,
      medicine: 'Paracetamol 500 mg tablet',
      dose: null,
      not_given_reason: 'Vomited',
      given_at: hoursAgo(1),
      note: null,
      giver: NURSE,
    },
    {
      id: 1,
      ...NOT_VOIDED,
      medication_id: 2,
      medicine: 'Paracetamol 500 mg tablet',
      dose: '1 g',
      given_at: hoursAgo(9),
      note: null,
      giver: NURSE,
    },
    {
      id: 2,
      ...NOT_VOIDED,
      medication_id: 1,
      medicine: 'Artemether/Lumefantrine 80/480 mg tablet',
      dose: '1 tablet',
      given_at: hoursAgo(2),
      note: null,
      giver: NURSE,
    },
  ],
  // A lab result with values outside the normal range (request 219c, number 3).
  'rest/v1/lab_results': [
    {
      id: 1,
      request_id: null,
      test: 'Full Blood Count',
      result:
        'HB: 10.2 g/dl (normal M 14 to 18, F 12 to 14)\nWBC: 12.5 x10³/mm³ (normal 4 to 10)\nNeutrophils: 62 % (normal 50 to 70)',
      file_key: null,
      file_name: null,
      file_type: null,
      file_size: null,
      recorded_at: hoursAgo(5),
      recorder: { full_name: 'Lab Scientist Uche' },
    },
  ],
  'rest/v1/consultation_notes': [
    {
      id: 1,
      ...NOT_VOIDED,
      title: 'Fever',
      complaint: 'Fever, headache, body pains, for 2 days',
      findings: 'Febrile, not pale, chest clear',
      assessment: 'Malaria',
      plan: 'Out-patient treatment, give medicines as charted, encourage oral fluids, review in 48 hours',
      // The day the doctor asked the patient to come back (request 317).
      come_back_on: new Date(Date.now() + 14 * 86400000).toLocaleDateString('en-CA', {
        timeZone: 'Africa/Lagos',
      }),
      created_at: hoursAgo(14),
      // Written by the signed in doctor, so Void shows (request 229).
      written_by: '00000000-0000-0000-0000-0000000000e1',
      signed_by: '00000000-0000-0000-0000-0000000000e1',
      author: DOCTOR,
    },
  ],
  'rest/v1/vital_signs': [
    {
      id: 1,
      ...NOT_VOIDED,
      systolic: 120,
      diastolic: 80,
      pulse: 92,
      temperature_c: 38.4,
      breathing_rate: 18,
      spo2: 98,
      weight_kg: 64,
      height_cm: 165,
      // Request 235: blood glucose and pain.
      blood_glucose: 6.8,
      glucose_unit: 'mmol/L',
      glucose_when: 'random',
      pain_score: 4,
      recorded_at: hoursAgo(14),
      recorder: NURSE,
    },
  ],
}

// The queue with an emergency and an urgent patient (request 219c, number 1).
const QUEUE_PRIORITY = {
  'rest/v1/queue_entries': [
    {
      id: 11,
      patient_id: 1,
      status: 'waiting',
      note: null,
      created_at: hoursAgo(1),
      priority: 'normal',
      room: { id: 6, name: 'Nursing Station 1', kind: 'nursing' },
      patient: { patient_number: 'RMC-000001', full_name: 'Adaeze Okafor', category: 'individual' },
    },
    {
      id: 12,
      patient_id: 2,
      status: 'waiting',
      note: null,
      created_at: hoursAgo(0.2),
      priority: 'emergency',
      room: { id: 6, name: 'Nursing Station 1', kind: 'nursing' },
      patient: { patient_number: 'RMC-000002', full_name: 'Tunde Bello', category: 'individual' },
    },
    {
      id: 13,
      patient_id: 3,
      status: 'waiting',
      note: null,
      created_at: hoursAgo(0.5),
      priority: 'urgent',
      room: { id: 6, name: 'Nursing Station 1', kind: 'nursing' },
      patient: { patient_number: 'RMC-000003', full_name: 'Ngozi Eze', category: 'family' },
    },
  ],
}
// The Pharmacy's list with a line running low and stock expiring (number 6).
module.exports = {
  hoursAgo,
  NURSE,
  DOCTOR,
  NOT_VOIDED,
  BILL_ROWS,
  DISCOUNT_BILL_ROWS,
  STAY,
  EDIT_LOCKED,
  DEBT_ROWS,
  ADMISSIONS,
  STATEMENT,
  STATEMENT_DRUGS,
  PAID_STATEMENT,
  RECORD_DAY,
  QUEUE_PRIORITY,
}
