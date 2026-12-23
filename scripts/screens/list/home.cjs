/*
 * scripts/screens/list/home.cjs: Home, shifts and finding a patient.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { hoursAgo, DOCTOR } = require('./data-record.cjs')
const { myShift, SHIFT_EXTRA } = require('./data-staff.cjs')
module.exports = [
  { path: '/', waitFor: 'Registered today' },
  // Request 311: the last 30 minutes of a shift, then the hour of grace.
  {
    path: '/',
    waitFor: 'Your shift ends in',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: { '/rpc/my_shift': () => myShift(20) },
    mustSee: ['Your shift ends in', 'End shift', 'Extend shift'],
  },
  {
    path: '/',
    waitFor: 'You are signed out in',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: { '/rpc/my_shift': () => myShift(-15) },
    mustSee: ['You are signed out in', 'End shift', 'Extend shift'],
  },
  // The admin's Home: one line (request 346), and the Shifts page it opens.
  {
    path: '/',
    waitFor: 'extended their shift',
    role: 'admin',
    admin: true,
    extra: SHIFT_EXTRA,
    mustSee: ['extended their shift', 'shift pattern to approve'],
  },
  {
    path: '/shifts/',
    waitFor: 'Extended shift',
    role: 'admin',
    admin: true,
    extra: SHIFT_EXTRA,
    mustSee: ['Akpodiogaga Prisca · Extended shift', 'Decide', 'Approve', 'Change'],
  },
  { path: '/shifts/', waitFor: 'Only the admin and the matron open this page.' },
  // Home is different for every role (review pass, 2026-11-02).
  { path: '/', waitFor: 'Registered today', role: 'doctor', medical: true },
  { path: '/', waitFor: 'Registered today', role: 'laboratory' },
  { path: '/', waitFor: 'Registered today', role: 'pharmacy' },
  // Request 235: the Front Desk sees the doctor's price, locked.
  {
    path: '/',
    waitFor: 'Ceftriaxone 1 g injection',
    roomId: 1,
    press: 'Take payment',
    extra: {
      'rest/v1/prescriptions': [
        {
          id: 8,
          patient_id: 1,
          note: null,
          status: 'awaiting_payment',
          prescribed_at: hoursAgo(1),
          dispensed_at: null,
          expired_at: null,
          also_sent: true,
          payment_id: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          prescriber: DOCTOR,
          items: [
            {
              id: 80,
              drug: 'Ceftriaxone',
              strength: '1 g injection',
              dose: '1 g',
              how_often: 'Once daily',
              days: 3,
              quantity: '3',
              note: null,
              price: 2500,
            },
          ],
        },
      ],
    },
    mustSee: ["Doctor's price", 'Record payment · ₦2,500'],
  },
  // Request 251: the same drug on two prescriptions of one patient. Take
  // payment warns first, with Take payment anyway and Cancel.
  {
    path: '/',
    waitFor: 'Amoxicillin 500 mg capsule',
    roomId: 1,
    press: 'Take payment',
    extra: {
      'rest/v1/prescriptions': [8, 9].map((id) => ({
        id,
        patient_id: 1,
        note: null,
        status: 'awaiting_payment',
        prescribed_at: hoursAgo(id === 8 ? 2 : 1),
        dispensed_at: null,
        expired_at: null,
        also_sent: false,
        payment_id: null,
        patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
        prescriber: DOCTOR,
        items: [
          {
            id: id * 10,
            drug: 'Amoxicillin',
            strength: '500 mg capsule',
            dose: '500 mg',
            how_often: 'Three times daily',
            days: 5,
            quantity: '15',
            note: null,
            price: null,
          },
        ],
      })),
    },
    mustSee: ['Take payment anyway', 'Check before taking payment twice.'],
  },
  // Request 251: the same test on two lab requests of one patient.
  {
    path: '/',
    waitFor: 'Malaria Parasite (MP), Widal',
    roomId: 1,
    press: 'Take payment',
    extra: {
      'rest/v1/lab_requests': [5, 6].map((id) => ({
        id,
        patient_id: 1,
        tests: ['Malaria Parasite (MP)', 'Widal'],
        note: null,
        status: 'awaiting_payment',
        requested_at: hoursAgo(id === 5 ? 2 : 1),
        completed_at: null,
        sample_taken_at: null,
        expired_at: null,
        sent_to_lab: true,
        prices: null,
        results_at: null,
        payment_id: null,
        patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
        requester: DOCTOR,
      })),
    },
    mustSee: ['Take payment anyway', 'Check before taking payment twice.'],
  },
  // Request 233: the Pharmacy finds a patient's drugs to give, paid or not.
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    role: 'pharmacy',
    extra: {
      'rest/v1/prescriptions': [
        {
          id: 5,
          patient_id: 1,
          note: null,
          status: 'awaiting_payment',
          prescribed_at: hoursAgo(2),
          dispensed_at: null,
          expired_at: null,
          also_sent: false,
          payment_id: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          prescriber: DOCTOR,
          items: [
            {
              id: 50,
              drug: 'Paracetamol',
              strength: '500 mg tablet',
              dose: '1 g',
              how_often: 'Three times daily',
              days: 3,
              quantity: '18',
              note: null,
            },
          ],
        },
      ],
    },
    mustSee: ['Drugs to give', 'Not paid yet', 'Dispensed'],
  },
  // Request 232: an unpaid drug can still be dispensed; an unpaid test done.
  {
    path: '/',
    waitFor: 'Registered today',
    role: 'pharmacy',
    extra: {
      'rest/v1/prescriptions': [
        {
          id: 3,
          patient_id: 1,
          note: null,
          status: 'awaiting_payment',
          prescribed_at: hoursAgo(1),
          dispensed_at: null,
          expired_at: null,
          also_sent: true,
          payment_id: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          prescriber: DOCTOR,
          items: [
            {
              id: 30,
              drug: 'Ceftriaxone',
              strength: '1 g injection',
              dose: '1 g',
              how_often: 'Once daily',
              days: 3,
              quantity: '3',
              note: null,
            },
          ],
        },
      ],
    },
    mustSee: ['Not paid yet', 'Dispensed'],
  },
  {
    path: '/',
    waitFor: 'Registered today',
    role: 'laboratory',
    extra: {
      'rest/v1/lab_requests': [
        {
          id: 4,
          patient_id: 1,
          tests: ['Malaria Parasite (MP)'],
          note: null,
          status: 'awaiting_payment',
          requested_at: hoursAgo(1),
          completed_at: null,
          sample_taken_at: null,
          expired_at: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          requester: DOCTOR,
        },
      ],
    },
    mustSee: ['Not paid yet', 'Sample taken', 'Enter results'],
  },
  { path: '/', waitFor: 'Registered today', role: 'matron', medical: true },
  { path: '/', waitFor: 'Registered today', role: 'admin', admin: true, medical: true },
  { path: '/patients/', waitFor: 'Find patient' },
  { path: '/patients/?p=1', waitFor: 'Adaeze Okafor' },
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    extra: {
      '/rpc/patient_messages_state': {
        has_phone: true,
        stopped: false,
        how: null,
        changed_at: null,
        can_change: true,
      },
    },
    mustSee: ['Stop messages'],
  },
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    extra: {
      '/rpc/patient_messages_state': {
        has_phone: true,
        stopped: true,
        how: 'admin',
        changed_at: '2026-12-10T09:00:00Z',
        can_change: true,
      },
    },
    mustSee: ['Start messages'],
  },
]
