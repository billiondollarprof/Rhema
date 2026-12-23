/*
 * scripts/screens/list/births.cjs: pregnancy, births and vaccines.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const {
  ANTENATAL,
  EXPECTING,
  DELIVERED,
  BABY,
  VISITS,
  VACCINES,
  DUE_MOTHERS,
} = require('./data-births.cjs')
module.exports = [
  // At antenatal: how far gone, and the due date as she picks.
  {
    path: '/patients/record/?p=1',
    waitFor: 'How far gone is she?',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: { 'rest/v1/patients': ANTENATAL(), '/rpc/pregnancy_state': null },
    mustSee: ['Months', 'Weeks, if she knows', 'Days, if she knows', 'Save due date'],
  },
  // 20 days to go: the countdown and Baby born.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Due in 20 days',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: { 'rest/v1/patients': ANTENATAL(), '/rpc/pregnancy_state': EXPECTING(20) },
    mustSee: ['Baby born', 'Change how far gone', 'Pregnancy ended another way'],
  },
  // 45 days to go: the countdown, and Baby born already (request 326).
  {
    path: '/patients/record/?p=1',
    waitFor: 'Due in 45 days',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: { 'rest/v1/patients': ANTENATAL(), '/rpc/pregnancy_state': EXPECTING(45) },
    mustSee: ['Baby born', 'Change how far gone'],
  },
  // The Baby born window.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Due in 20 days',
    medical: true,
    role: 'nurse',
    roomId: 6,
    press: 'Baby born',
    extra: { 'rest/v1/patients': ANTENATAL(), '/rpc/pregnancy_state': EXPECTING(20) },
    mustSee: ['Day of birth', 'Time of birth', 'Girl', 'Boy', 'Record the birth'],
  },
  // Twins born: each baby, and the way to its record.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Baby born',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: { 'rest/v1/patients': ANTENATAL(), '/rpc/pregnancy_state': DELIVERED },
    mustSee: ['New pregnancy', 'Open record'],
  },
  // The baby's record: the vaccines, 6 weeks due now.
  {
    path: '/patients/record/?p=31',
    waitFor: 'Due now: 6 weeks',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: { 'rest/v1/patients': BABY(), '/rpc/vaccines_state': VACCINES },
    mustSee: ['Record vaccines given', 'Recorded by mistake'],
  },
  {
    path: '/patients/record/?p=31',
    waitFor: 'Due now: 6 weeks',
    medical: true,
    role: 'nurse',
    roomId: 6,
    press: 'Record vaccines given',
    extra: { 'rest/v1/patients': BABY(), '/rpc/vaccines_state': VACCINES },
    mustSee: ['Tick what was given today', 'Other', 'Save vaccines'],
  },
  // Add name on a baby born here (request 335): the card, then the window.
  {
    path: '/patients/record/?p=31',
    waitFor: 'Add name',
    medical: true,
    role: 'nurse',
    roomId: 6,
    extra: {
      'rest/v1/patients': BABY(),
      '/rpc/vaccines_state': VACCINES,
      '/rpc/baby_name_start': { mother_name: 'Adaeze Okafor', family_name: 'Okafor' },
    },
    mustSee: ["This baby's name is not added yet."],
  },
  {
    path: '/patients/record/?p=31',
    waitFor: 'Add name',
    medical: true,
    role: 'nurse',
    roomId: 6,
    press: 'Add name',
    extra: {
      'rest/v1/patients': BABY(),
      '/rpc/vaccines_state': VACCINES,
      '/rpc/baby_name_start': { mother_name: 'Adaeze Okafor', family_name: 'Okafor' },
    },
    mustSee: [
      "Baby's name",
      'Family name',
      'Is this the correct family name? Ask the mother.',
      'Save name',
    ],
  },
  // Home for a nurse: Due for birth.
  {
    path: '/',
    waitFor: 'Due for birth',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: { '/rpc/births_due': DUE_MOTHERS },
    mustSee: ['3 days past the due date', 'Due in 12 days', 'Last seen by Nurse Bisi Ade'],
  },
  // Notifications: a mother past her due date.
  {
    path: '/notifications/',
    waitFor: 'past the due date',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: { '/rpc/births_due': DUE_MOTHERS },
  },
  // The admin's switches (request 354): Immunisation is on in the mock.
  {
    path: '/admin/?tab=settings',
    waitFor: 'Immunisation',
    role: 'admin',
    admin: true,
    mustSee: ['Immunisation', 'Switch off'],
  },
  // Immunisation switched off: the Vaccines tab is gone and the message says Switch on.
  {
    path: '/admin/?tab=settings',
    waitFor: 'Immunisation',
    role: 'admin',
    admin: true,
    extra: { 'rest/v1/feature_switches': { switched_on: false } },
    mustSee: ['Immunisation', 'Switch on'],
  },
  // The admin's vaccine lists.
  {
    path: '/admin/?tab=vaccines',
    waitFor: 'At birth',
    role: 'admin',
    admin: true,
    extra: {
      'rest/v1/vaccine_visits': VISITS.map(([key, title, age, vaccines]) => ({
        key,
        title,
        age_days: age,
        vaccines,
      })),
    },
    mustSee: ['6 weeks', 'Add'],
  },
]
