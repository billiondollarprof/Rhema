/*
 * scripts/screens/list/admin-money.cjs: the Admin Office, debts, bills and discounts.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const {
  hoursAgo,
  BILL_ROWS,
  DISCOUNT_BILL_ROWS,
  DEBT_ROWS,
  ADMISSIONS,
  STATEMENT,
  STATEMENT_DRUGS,
  PAID_STATEMENT,
  RECORD_DAY,
} = require('./data-record.cjs')
const {
  ago,
  STAFF_ROWS,
  REVOKED_ROWS,
  SHIFT_EXTRA,
  sessionsFor,
  STAFF_LINES,
} = require('./data-staff.cjs')
module.exports = [
  {
    path: '/admin/',
    waitFor: 'Tap a name',
    admin: true,
    // Request 268: online or offline with the last time seen. Made up people.
    extra: {
      __staffList: STAFF_ROWS,
      '/rest/v1/staff_sessions': sessionsFor,
      '/rest/v1/activity_log': () => STAFF_LINES,
    },
    mustSee: ['Online', 'Last seen', 'Tap a name'],
  },
  // Request 311: the Staff list with an extended shift (red outline) and a
  // person the admin stopped at the end of a shift (Restart).
  {
    path: '/admin/',
    waitFor: 'Shift ended',
    admin: true,
    extra: {
      ...SHIFT_EXTRA,
      shift_stopped_at: () => [{ id: STAFF_ROWS[2].id, shift_stopped_at: ago(30) }],
      __staffList: STAFF_ROWS.map((row, at) => (at === 2 ? { ...row, is_active: false } : row)),
      '/rest/v1/staff_sessions': sessionsFor,
      '/rest/v1/activity_log': () => STAFF_LINES,
    },
    mustSee: ['Extended shift', 'Shift ended'],
  },
  { path: '/admin/?tab=invite', waitFor: 'Invite a new staff member', admin: true },
  // Request 310: revoked people on their own page, behind the menu.
  {
    path: '/admin/revoked/',
    waitFor: 'Blessing Okoro',
    admin: true,
    extra: { __staffList: [...STAFF_ROWS, ...REVOKED_ROWS] },
    mustSee: ['Revoked staff', 'Blessing Okoro', 'Invite again'],
  },
  // Inviting them again as a doctor: the floating window reminds.
  {
    path: '/admin/?tab=invite&name=Blessing+Okoro&email=made-up5%40example.com&role=doctor&room=2',
    waitFor: 'Invite a new staff member',
    admin: true,
    extra: { __staffList: [...STAFF_ROWS, ...REVOKED_ROWS] },
    press: 'Send invitation',
    mustSee: ['This person was revoked before', 'Keep Nurse, Nursing Station 1', 'Cancel'],
  },
  { path: '/admin/?tab=rooms', waitFor: 'Add a room', admin: true },
  {
    path: '/admin/?tab=activity',
    waitFor: 'activities today',
    admin: true,
    // Request 296: both times on a line saved with no network, and the
    // device copy said as the app's doing, so the layout and contrast
    // checks cover the longer lines. (Not in mustSee: a line is a time and
    // its words together, which that check cannot match.)
    extra: {
      __staffList: STAFF_ROWS,
      '/rest/v1/staff_sessions': sessionsFor,
      '/rest/v1/activity_log': () => STAFF_LINES,
    },
  },
  {
    path: '/admin/?tab=data',
    waitFor: 'This file holds every patient',
    admin: true,
    // Request 226b.
    mustSee: ['Download our data', 'Monthly copy to Google Drive', 'Connect Google Drive'],
  },
  // Settings part 1 (2026-11-16): the price list, with made up prices.
  {
    path: '/admin/?tab=prices',
    waitFor: 'Lab test prices',
    admin: true,
    extra: {
      'rest/v1/price_list': [
        { id: 1, kind: 'card', item: 'Registration card', amount: 2000 },
        { id: 2, kind: 'lab_test', item: 'Full Blood Count', amount: 3500 },
        { id: 3, kind: 'lab_test', item: 'Malaria test', amount: 1500 },
        // Request 236: a drug's standard price.
        { id: 4, kind: 'drug', item: 'Ceftriaxone 1 g injection', amount: 2500 },
        // Request 235, part 3: a bill line's standard price.
        { id: 5, kind: 'procedure', item: 'Bed fee per day', amount: 5000 },
      ],
    },
    mustSee: [
      'Drug prices (1)',
      'Ceftriaxone 1 g injection',
      'Procedure and bill prices (1)',
      'Bed fee per day',
    ],
  },
  // Request 240: Inpatient or Outpatient on the patient's page.
  {
    path: '/patients/?p=1',
    waitFor: 'Outpatient',
    mustSee: ['Outpatient', 'Admit'],
  },
  {
    path: '/patients/?p=1',
    waitFor: 'Inpatient',
    extra: { 'rest/v1/admissions': ADMISSIONS },
    // Request 247: the day the stay began can be set.
    mustSee: ['Inpatient', 'Change admitted on'],
  },
  // The bill is paid: the doctor is offered Discharge.
  {
    path: '/patients/?p=1',
    waitFor: 'Inpatient',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: { 'rest/v1/admissions': ADMISSIONS, 'rpc/bill_statement': PAID_STATEMENT },
    mustSee: ['The bill is paid. Discharge this patient?', 'Discharge'],
  },
  // Request 273 and 276: Outstanding balances, the list and (by a walk) one debt.
  {
    path: '/debts/',
    waitFor: 'Outstanding balances',
    extra: { 'rpc/outstanding_debts': DEBT_ROWS },
    mustSee: ['Owing', 'Old debts', 'Ada Obi', 'Chuka Eze'],
  },
  {
    path: '/debts/',
    waitFor: 'Outstanding balances',
    role: 'doctor',
    medical: true,
    roomId: 2,
    extra: { 'rpc/outstanding_debts': [] },
    mustSee: ['Nobody owes.'],
  },
  // Request 260 and 273: Discharge opens the pop-up (are you sure, the bill, the PIN).
  {
    path: '/patients/?p=1',
    waitFor: 'Inpatient',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: { 'rest/v1/admissions': ADMISSIONS, 'rpc/bill_statement': PAID_STATEMENT },
    press: 'Discharge',
    mustSee: ['Discharge this patient?', 'Cancel', 'Yes'],
  },
  // An inpatient's bill starts with the lines worked out from the stay.
  {
    path: '/bills/add/?p=1',
    waitFor: 'Medicines given',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: { 'rpc/bill_statement': STATEMENT, 'rest/v1/prescription_items': STATEMENT_DRUGS },
    mustSee: [
      'Medicines given',
      'Take Home Drugs',
      'Laboratory tests',
      'Put on this bill',
      'Preview',
      'Metronidazole 500 mg infusion × 2: price of one dose ₦',
    ],
  },
  {
    path: '/bills/add/?p=1',
    waitFor: 'Medicines given',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: { 'rpc/bill_statement': STATEMENT, 'rest/v1/prescription_items': STATEMENT_DRUGS },
    press: 'Preview',
    mustSee: ['Bill preview', 'RMC-000001', 'Already paid', 'Balance to pay', 'Send bill'],
  },
  // Request 370: not admitted, what they had today, with Paid in green.
  {
    path: '/bills/add/?p=1',
    waitFor: 'Today so far',
    medical: true,
    role: 'doctor',
    roomId: 2,
    extra: {
      'rpc/bill_statement': { admitted: false },
      'rpc/bill_today': [
        { kind: 'drugs', id: 3, words: 'Amoxicillin 500 mg', amount: 3000, left: 0, unpriced: [] },
        { kind: 'lab', id: 5, words: 'Widal', amount: 2000, left: 2000, unpriced: [] },
        { kind: 'lab', id: 6, words: 'ECG', amount: null, left: null, unpriced: ['ECG'] },
        { kind: 'bill', id: 7, words: 'Wound dressing', amount: 5000, left: 3000, unpriced: [] },
      ],
    },
    mustSee: ['Paid', 'Not paid', 'No price yet for ECG', 'Already paid', 'Balance to pay'],
  },
  // The Pharmacy dispenses from the chart.
  {
    path: '/patients/?p=1',
    waitFor: 'Taking now',
    role: 'pharmacy',
    extra: {
      'rpc/patient_medicines_for_pharmacy': [
        {
          id: 7,
          medicine: 'Ceftriaxone 1 g injection',
          dose: '1 g',
          how_often: 'Twice daily',
          status: 'active',
          started: hoursAgo(30),
          added_by: 'Dr Emeka Obi',
          last_change: null,
          last_reason: null,
          last_changed_at: null,
          doses: 6,
          given: 2,
          dispensed: 2,
        },
      ],
    },
    press: 'Dispense',
    mustSee: ['Last given', 'Next due', 'Returned', 'How many doses', 'Dispense'],
  },
  // Request 241: the matron in a consulting room prescribes and bills.
  {
    path: '/patients/record/?p=1',
    waitFor: 'Write a consultation',
    medical: true,
    role: 'matron',
    roomId: 2,
    extra: RECORD_DAY,
    mustSee: ['Prescribe', 'Request lab', 'Add a bill'],
  },
  {
    path: '/pharmacy/prescribe/?p=1',
    waitFor: 'Prescribe',
    medical: true,
    role: 'matron',
    roomId: 2,
    mustSee: ['Price ₦'],
  },
  // Request 235, part 3: Add a bill, for a doctor.
  {
    path: '/bills/add/?p=1',
    waitFor: 'Add a bill',
    medical: true,
    role: 'doctor',
    roomId: 2,
    mustSee: ['What for', 'Amount ₦', '+ Add another line', 'Preview'],
  },
  // The Front Desk: Bills to pay on Home, and on the patient's page.
  {
    path: '/',
    waitFor: 'Bills to pay',
    extra: { 'rest/v1/bills': BILL_ROWS },
    mustSee: ['Bills to pay', 'Wound dressing', 'Take payment'],
  },
  {
    path: '/patients/?p=1',
    waitFor: 'Not paid yet',
    extra: { 'rest/v1/bills': BILL_ROWS, 'rpc/bill_to_pay': 15000 },
    press: 'Take payment',
    mustSee: ['Bills', 'Not paid yet', 'To pay', 'Record payment · ₦15,000'],
  },
  // Request 355 and 356: the Front Desk sees the discount, the amount left
  // to pay, and can print the bill; paying asks for the amount after it.
  {
    path: '/',
    waitFor: 'Bills to pay',
    extra: { 'rest/v1/bills': DISCOUNT_BILL_ROWS },
    mustSee: ['Bills to pay', 'To pay ₦13,500', 'Print bill'],
  },
  {
    path: '/patients/?p=1',
    waitFor: 'Not paid yet',
    extra: { 'rest/v1/bills': DISCOUNT_BILL_ROWS, 'rpc/bill_to_pay': 13500 },
    press: 'Take payment',
    mustSee: ['Discount', 'Record payment · ₦13,500'],
  },
  // An admin gives or removes a discount on the patient's page (not the Front Desk).
  {
    path: '/patients/?p=1',
    waitFor: 'Not paid yet',
    role: 'admin',
    admin: true,
    medical: true,
    extra: { 'rest/v1/bills': DISCOUNT_BILL_ROWS },
    mustSee: ['Discount (₦)', 'Save discount', 'Remove discount', 'Print bill', '10% of ₦15,000.'],
  },
  // Everybody sees the bill (Anthony, 2026-11-22); only the Front Desk pays.
  {
    path: '/patients/?p=1',
    waitFor: 'Not paid yet',
    role: 'nurse',
    medical: true,
    roomId: 6,
    extra: { 'rest/v1/bills': BILL_ROWS },
    mustSee: ['Bills', 'Not paid yet', 'Wound dressing'],
  },
  // Request 372: a bill updated twice, with the longest names.
  {
    path: '/patients/?p=1',
    waitFor: 'Updated by',
    role: 'admin',
    admin: true,
    medical: true,
    extra: {
      'rest/v1/bills': [
        {
          ...BILL_ROWS[0],
          edits: [2, 1].map((id) => ({
            id,
            edited_at: ago(id === 2 ? 5 : 50),
            editor: { full_name: 'Oluwaseun Adebayo-Williams' },
            lines_before: [{ amount: 1250000 * id }],
            discount_before: 0,
          })),
        },
      ],
    },
    mustSee: ['Prepared by', 'Updated by', '₦1,250,000', '₦2,500,000'],
  },
  // Request 365: a deposit on a bill, editing it, its discount while preparing.
  {
    path: '/patients/?p=1',
    waitFor: 'Not paid yet',
    extra: { 'rest/v1/bills': BILL_ROWS, 'rpc/bill_to_pay': 15000 },
    press: 'Take deposit',
    mustSee: ['Deposit', 'Left after this', 'Record deposit'],
  },
  {
    path: '/bills/edit/?b=1',
    waitFor: 'Save bill',
    role: 'admin',
    admin: true,
    extra: { 'rest/v1/bills': DISCOUNT_BILL_ROWS[0] },
    mustSee: ['Update bill', 'Discount ₦ (optional)', '₦13,500', 'Save bill'],
  },
]
