/*
 * scripts/screens/list/lab-pharmacy.cjs: the law pages, the Laboratory and the Pharmacy.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { hoursAgo, DOCTOR, QUEUE_PRIORITY } = require('./data-record.cjs')
const { PHARMACY_ALERTS, MANY_MEDICINES } = require('./data-work.cjs')
module.exports = [
  { path: '/privacy/', waitFor: 'Your rights' },
  { path: '/terms/', waitFor: 'Your account is yours alone' },
  { path: '/lab/request/?p=1', waitFor: 'Send to', medical: true },
  // Request 233: Front Desk and Lab (the default), or Front Desk only.
  {
    path: '/lab/request/?p=1',
    waitFor: 'Send to',
    medical: true,
    mustSee: ['Front Desk and Lab', 'Front Desk only'],
  },
  { path: '/lab/result/', waitFor: 'Add a lab result' },
  // Request 240h: a request with one result sent and two pending.
  {
    path: '/lab/result/?r=5',
    waitFor: 'Enter results',
    role: 'laboratory',
    extra: {
      'rest/v1/lab_requests': (req) => {
        const one = {
          id: 5,
          patient_id: 1,
          tests: ['Widal', 'Full Blood Count', 'Urinalysis'],
          note: null,
          status: 'awaiting_test',
          requested_at: hoursAgo(26),
          completed_at: null,
          sample_taken_at: hoursAgo(25),
          expired_at: null,
          results_at: hoursAgo(20),
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          requester: DOCTOR,
        }
        return (req.headers().accept || '').includes('vnd.pgrst.object') ? one : [one]
      },
      'rest/v1/lab_results': [
        {
          id: 9,
          request_id: 5,
          test: 'Widal',
          result: 'S. typhi O 1/80',
          file_key: null,
          file_name: null,
          file_type: null,
          file_size: null,
          recorded_at: hoursAgo(20),
          voided_at: null,
          void_reason: null,
          recorder: { full_name: 'Lab Tunde' },
        },
      ],
    },
    mustSee: [
      'Sent already, and in the record. The tests below are still pending.',
      'Full Blood Count',
      'Urinalysis',
      'Type the results that are ready, then send them.',
    ],
  },
  // Request 309c: a Full Blood Count with its PCV box sent, the rest later.
  {
    path: '/lab/result/?r=6',
    waitFor: 'Enter results',
    role: 'laboratory',
    extra: {
      'rest/v1/lab_requests': (req) => {
        const one = {
          id: 6,
          patient_id: 1,
          tests: ['Full Blood Count (FBC)', 'Widal'],
          note: null,
          status: 'awaiting_test',
          requested_at: hoursAgo(6),
          completed_at: null,
          sample_taken_at: hoursAgo(5),
          expired_at: null,
          results_at: hoursAgo(4),
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          requester: DOCTOR,
        }
        return (req.headers().accept || '').includes('vnd.pgrst.object') ? one : [one]
      },
      'rest/v1/lab_results': [
        {
          id: 11,
          request_id: 6,
          test: 'Full Blood Count (FBC)',
          result: 'PCV: 35 % (normal M 40 to 54, F 36 to 46)',
          file_key: null,
          file_name: null,
          file_type: null,
          file_size: null,
          recorded_at: hoursAgo(4),
          voided_at: null,
          void_reason: null,
          boxes_left: true,
          recorder: { full_name: 'Lab Tunde' },
        },
      ],
    },
    mustSee: ['Sent', 'WBC', 'Widal', 'Print results'],
  },
  // Request 309b: one request's results on paper for the patient.
  {
    path: '/lab/print/?r=6',
    waitFor: 'Laboratory results',
    role: 'laboratory',
    extra: {
      'rest/v1/lab_requests': (req) => {
        const one = {
          id: 6,
          patient_id: 1,
          tests: ['Full Blood Count (FBC)', 'Widal', 'Malaria Parasite (MP)'],
          note: null,
          status: 'awaiting_test',
          requested_at: hoursAgo(6),
          completed_at: null,
          sample_taken_at: hoursAgo(5),
          expired_at: null,
          results_at: hoursAgo(1),
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          requester: DOCTOR,
        }
        return (req.headers().accept || '').includes('vnd.pgrst.object') ? one : [one]
      },
      'rest/v1/lab_results': [
        {
          id: 11,
          request_id: 6,
          test: 'Full Blood Count (FBC)',
          result: 'PCV: 35 % (normal M 40 to 54, F 36 to 46)',
          file_key: null,
          file_name: null,
          file_type: null,
          file_size: null,
          recorded_at: hoursAgo(4),
          voided_at: null,
          void_reason: null,
          boxes_left: true,
          recorder: { full_name: 'Lab Tunde' },
        },
        {
          id: 12,
          request_id: 6,
          test: 'Full Blood Count (FBC)',
          result:
            'WBC: 12.5 x10³/mm³ (normal 4 to 10)\nHB: 11 g/dl (normal M 14 to 18, F 12 to 14)\nPlatelets: 250 x10³/mm³ (normal 100 to 300)',
          file_key: null,
          file_name: null,
          file_type: null,
          file_size: null,
          recorded_at: hoursAgo(1),
          voided_at: null,
          void_reason: null,
          boxes_left: false,
          recorder: { full_name: 'Lab Tunde' },
        },
        {
          id: 13,
          request_id: 6,
          test: 'Widal',
          result: 'S. typhi O 1/80',
          file_key: null,
          file_name: null,
          file_type: null,
          file_size: null,
          recorded_at: hoursAgo(1),
          voided_at: null,
          void_reason: null,
          boxes_left: false,
          recorder: { full_name: 'Lab Tunde' },
        },
      ],
    },
    mustSee: ['Laboratory results', 'Adaeze Okafor', 'Pending', 'Print results', '↑ High'],
  },
  // Every test, no patient (2026-11-16).
  { path: '/lab/tests/', waitFor: 'Lab test list', role: 'laboratory' },
  // Find a patient's paid tests, to correct (request 214).
  { path: '/lab/patient/', waitFor: "Find a patient's tests", role: 'laboratory' },
  { path: '/pharmacy/prescribe/?p=1', waitFor: 'Prescribe', medical: true },
  // Request 235: a price box per drug for the doctor.
  {
    path: '/pharmacy/prescribe/?p=1',
    waitFor: 'Prescribe',
    medical: true,
    role: 'doctor',
    mustSee: ['Price ₦ (optional)'],
  },
  // Request 233: Front Desk and Pharmacy (the default), or Front Desk only.
  {
    path: '/pharmacy/prescribe/?p=1',
    waitFor: 'Prescribe',
    medical: true,
    role: 'doctor',
    mustSee: ['Front Desk and Pharmacy', 'Front Desk only'],
  },
  { path: '/pharmacy/list/', waitFor: 'Medicine list', role: 'pharmacy' },
  // Request 231: every name shows (not only 60), each with Add another strength.
  {
    path: '/pharmacy/list/',
    waitFor: 'Medicine list',
    role: 'pharmacy',
    extra: { 'rest/v1/medicine_list': MANY_MEDICINES },
    mustSee: ['The list (80 medicines)', 'Zz Medicine 80', '+ Add another strength'],
  },
  // Request 219c: Running low and Expiring soon at the top.
  { path: '/pharmacy/list/', waitFor: 'Running low', role: 'pharmacy', extra: PHARMACY_ALERTS },
  // Request 219c: the queue shows emergencies first.
  {
    path: '/',
    waitFor: 'Emergency',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: QUEUE_PRIORITY,
  },
]
