/*
 * scripts/screens/list/patients.cjs: registering, the record, and a family.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { hoursAgo, DOCTOR, EDIT_LOCKED, RECORD_DAY } = require('./data-record.cjs')
const { detailsLog } = require('../mock.cjs')
const { FAMILY_ROWS, FAMILY_PATIENT } = require('./data-work.cjs')
const BIRTH_SCREENS = require('./births.cjs')
module.exports = [
  // The log of both edits, for the Front Desk (request 373).
  {
    path: '/patients/?p=1',
    waitFor: 'Name and details log',
    extra: { 'rpc/patient_details_log': detailsLog(2) },
    mustSee: ['Registered by Chioma Eze', 'Edit 2 of 2 by Chioma Eze'],
  },
  { path: '/patients/register/', waitFor: 'Register patient' },
  { path: '/patients/edit/?p=1', waitFor: 'Edit patient' },
  // Edited 2 times (request 373) and registered long ago (358), so the name,
  // date of birth, sex and phone are words, not boxes; with a second number; and the two windows.
  {
    path: '/patients/edit/?p=1',
    waitFor: '08099990000',
    extra: EDIT_LOCKED,
    mustSee: ['Add a number', 'Make main', 'They are locked.'],
  },
  {
    path: '/patients/edit/?p=1',
    waitFor: '08099990000',
    extra: EDIT_LOCKED,
    press: 'Add a number',
    mustSee: ['Add a phone number', 'Yes, make it main'],
  },
  {
    path: '/patients/edit/?p=1',
    waitFor: '08099990000',
    extra: EDIT_LOCKED,
    press: 'Make main',
    mustSee: ['Make 08099990000 the main number?'],
  },
  { path: '/patients/record/?p=1', waitFor: 'Current medications', medical: true },
  // Request 217c: the nurse's record (plan, chart) and the doctor's (note open).
  {
    path: '/patients/record/?p=1',
    waitFor: 'Medication chart',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: RECORD_DAY,
  },
  {
    path: '/patients/record/?p=1',
    waitFor: 'Write a consultation',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: RECORD_DAY,
    // Request 227: Print and Email at the top; Void on a saved note.
    // Request 235, part 3: Add a bill.
    mustSee: ['Prescribe', 'Request lab', 'Add a bill', 'Print', 'Email record', 'Void'],
  },
  // Request 228a: a drug and a lab test not paid in 72 hours, in grey.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Write a consultation',
    medical: true,
    role: 'doctor',
    roomId: 2,
    press: 'Prescriptions',
    extra: {
      ...RECORD_DAY,
      'rest/v1/prescriptions': [
        {
          id: 7,
          patient_id: 1,
          note: null,
          status: 'voided',
          prescribed_at: hoursAgo(30),
          dispensed_at: null,
          expired_at: hoursAgo(6),
          also_sent: false,
          payment_id: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          prescriber: DOCTOR,
          items: [
            {
              id: 1,
              drug: 'Amoxicillin',
              strength: '500 mg',
              dose: '1 capsule',
              how_often: 'Three times daily',
              days: 5,
              quantity: null,
              note: null,
            },
          ],
        },
      ],
    },
    mustSee: ['Expired, not paid'],
  },
  // Request 224: the ward's sheets and the consultation, full page.
  {
    path: '/patients/record/sheet/?p=1&s=drugs',
    waitFor: 'Save line',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: RECORD_DAY,
    // Request 227b.
    mustSee: ['+ Add another row', 'Save line'],
  },
  {
    path: '/patients/record/sheet/?p=1&s=vitals',
    waitFor: 'Save readings',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: RECORD_DAY,
    // Request 235: Glucose and Pain columns, and a reading in them.
    mustSee: ['Random', '4/10', 'Save readings'],
  },
  {
    path: '/patients/record/consult/?p=1',
    waitFor: 'Seen by',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: RECORD_DAY,
    // Request 227d: Prescription and Request lab inside the note.
    mustSee: ['+ Write a prescription', '+ Request a lab test', 'Save consultation'],
  },
  // Request 170: an antenatal patient's record, with the booking and the consent.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Antenatal booking',
    medical: true,
    mustSee: ['Consent for an operation', 'Consent to video for social media'],
    extra: { 'rest/v1/patients': { ...require('../mock.cjs').PATIENT, category: 'antenatal' } },
  },
  ...BIRTH_SCREENS,
  { path: '/install/', waitFor: 'Get RHEMA on every device', mustSee: ['Back to the app'] },
  // Request 228c: the Front Desk's Take vitals, and its form.
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    press: 'Take vitals',
    mustSee: ['Take vitals for Adaeze Okafor', 'Temperature °C', 'Save vital signs'],
  },
  // Request 228b: the category first; Individual opens the form.
  {
    path: '/patients/register/',
    waitFor: 'Register patient',
    press: 'Individual',
    mustSee: ['Category', 'Who are we registering?', 'Save patient'],
  },
  // Request 228b: Family opens the Family details card and Add family member.
  {
    path: '/patients/register/',
    waitFor: 'Register patient',
    press: 'Family',
    mustSee: ['Family details', 'Family name (surname)', 'Add family member'],
  },
  // Request 228b: adding to a family that exists: no card fee.
  {
    path: '/patients/register/?family=12',
    waitFor: 'Adding to family',
    extra: { 'rest/v1/families': FAMILY_ROWS },
    mustSee: ['The family card covers this member. No card fee.'],
  },
  // Request 228b: a member's page shows the family's details, and Edit.
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    extra: { 'rest/v1/families': FAMILY_ROWS, 'rest/v1/patients': FAMILY_PATIENT },
    mustSee: ['Family name', 'Family address', 'Edit family details', 'Add family member'],
  },
  // Request 227g: choosing Antenatal shows the antenatal card's details.
  {
    path: '/patients/register/',
    waitFor: 'Register patient',
    press: 'Antenatal',
    mustSee: ['Antenatal details', 'Marital status', 'Occupation', 'Age'],
  },
  // Request 227k: the Front Desk sees what is waiting for payment.
  {
    path: '/patients/?p=1',
    waitFor: 'Adaeze Okafor',
    extra: {
      'rest/v1/prescriptions': [
        {
          id: 1,
          patient_id: 1,
          note: null,
          status: 'dispensed',
          prescribed_at: '2026-11-18T08:00:00Z',
          dispensed_at: null,
          also_sent: false,
          payment_id: null,
          patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
          prescriber: { full_name: 'Dr Bello' },
          items: [
            {
              id: 10,
              drug: 'Amoxicillin',
              strength: '500 mg capsule',
              dose: null,
              how_often: null,
              days: null,
              quantity: '15',
              note: null,
            },
          ],
        },
      ],
    },
    mustSee: ['Drugs to pay for', 'Owed: already given, not paid yet.', 'Take payment'],
  },
  // Request 156: the two documents, open without signing in.
]
