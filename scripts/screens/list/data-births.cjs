/*
 * scripts/screens/list/data-births.cjs: made up pregnancies, births and vaccines.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
// ===== Births and vaccines (requests 323 to 325) =====
// A day from today, as YYYY-MM-DD (negative is past).
// The date in Nigeria, as the app counts: in UTC it was a day out between
// midnight and 1 am, and the checks went red (2026-12-27).
const dayFromNow = (days) =>
  new Date(Date.now() + days * 86400000).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
const ANTENATAL = () => ({ ...require('../mock.cjs').PATIENT, category: 'antenatal' })
const EXPECTING = (daysLeft) => ({
  id: 4,
  state: 'expecting',
  due_on: dayFromNow(daysLeft),
  gone_months: 8,
  gone_weeks: 2,
  gone_days: 0,
  ended_on: null,
  babies: [],
})
const DELIVERED = {
  ...EXPECTING(0),
  state: 'delivered',
  ended_on: dayFromNow(-2),
  babies: [
    { baby_id: 31, sex: 'female', born_on: dayFromNow(-2), born_time: '04:35:00', weight_kg: 3.2 },
    { baby_id: 32, sex: 'male', born_on: dayFromNow(-2), born_time: '04:52:00', weight_kg: 2.9 },
  ],
}
const BABY = () => ({
  ...require('../mock.cjs').PATIENT,
  full_name: 'Baby of Adaeze Okafor',
  date_of_birth: dayFromNow(-44),
  category: 'family',
})
const VISITS = [
  ['birth', 'At birth', 0, ['BCG', 'Oral polio 0', 'Hepatitis B 0']],
  ['weeks_6', '6 weeks', 42, ['Pentavalent 1', 'Oral polio 1', 'PCV 1', 'Rotavirus 1']],
  ['weeks_10', '10 weeks', 70, ['Pentavalent 2', 'Oral polio 2', 'PCV 2', 'Rotavirus 2']],
  ['weeks_14', '14 weeks', 98, ['Pentavalent 3', 'Oral polio 3', 'PCV 3', 'IPV']],
]
const VACCINES = VISITS.map(([key, title, age, vaccines]) => ({
  visit_key: key,
  title,
  vaccines,
  due_on: dayFromNow(age - 44),
  vaccination_id: key === 'birth' ? 9 : null,
  given: key === 'birth' ? vaccines : null,
  given_on: key === 'birth' ? dayFromNow(-44) : null,
}))
const DUE_MOTHERS = [
  ['Ngozi Eze', 'RMC-000003', -3, 'Nurse Bisi Ade'],
  ['Adaeze Okafor', 'RMC-000001', 12, null],
  ['Funmi Bello', 'RMC-000007', 29, 'Nurse Bisi Ade'],
].map(([name, number, left, midwife], at) => ({
  pregnancy_id: at + 1,
  mother_id: at + 1,
  full_name: name,
  patient_number: number,
  due_on: dayFromNow(left),
  days_left: left,
  midwife_id: midwife ? 'made-up' : null,
  midwife_name: midwife,
}))
module.exports = {
  dayFromNow,
  ANTENATAL,
  EXPECTING,
  DELIVERED,
  BABY,
  VISITS,
  VACCINES,
  DUE_MOTHERS,
}
