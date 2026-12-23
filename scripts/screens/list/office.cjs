/*
 * scripts/screens/list/office.cjs: old files, messages, history, automations, the website and receipts.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { WEBSITE_EXTRA, MESSAGES_EXTRA } = require('./data-work.cjs')
module.exports = [
  { path: '/patients/old-file/', waitFor: 'Register from old file' },
  // Request 228b: Family on an old file opens the Family details card.
  {
    path: '/patients/old-file/',
    waitFor: 'Register from old file',
    press: 'Family',
    mustSee: ['Family details', 'Family name (surname)', 'Add family member'],
  },
  // Request 227o: Antenatal on an old file shows the antenatal card's details.
  {
    path: '/patients/old-file/',
    waitFor: 'Register from old file',
    press: 'Antenatal',
    mustSee: ['Antenatal details', 'Marital status', 'Occupation', 'Age'],
  },
  { path: '/messages/', waitFor: 'From Front Desk' },
  { path: '/messages/?c=room:8', waitFor: 'Write the first one below' },
  { path: '/announce/', waitFor: 'Show on Home until', medical: true },
  { path: '/notifications/', waitFor: 'Notifications' },
  // History (requests 215, 216): money for the Front Desk, numbers for others.
  {
    path: '/history/',
    waitFor: 'Money I took',
    extra: {
      'rpc/my_shift_start': new Date(Date.now() - 9 * 3600 * 1000).toISOString(),
      'rpc/money_summary': {
        total: 46500,
        count: 9,
        by_category: [
          { key: 'lab_test', count: 4, amount: 18000 },
          { key: 'consultation', count: 3, amount: 15000 },
          { key: 'card_antenatal', count: 1, amount: 5000 },
          { key: 'card_individual', count: 1, amount: 2000 },
          { key: 'drugs', count: 2, amount: 6500 },
        ],
        by_mode: [
          { key: 'cash', count: 5, amount: 21500 },
          { key: 'pos', count: 3, amount: 17000 },
          { key: 'transfer', count: 1, amount: 8000 },
        ],
        payments: [
          {
            id: 1,
            at: new Date().toISOString(),
            receipt: 'RCT-000009',
            patient: 'RMC-000012',
            category: 'lab_test',
            mode: 'cash',
            amount: 4500,
            taken_by: 'Chioma Eze',
          },
          {
            id: 2,
            at: new Date().toISOString(),
            receipt: 'RCT-000008',
            patient: 'RMC-000011',
            category: 'card_antenatal',
            mode: 'pos',
            amount: 5000,
            taken_by: 'Chioma Eze',
          },
        ],
        registered: [
          {
            at: new Date().toISOString(),
            patient: 'RMC-000012',
            category: 'individual',
            old_file: false,
          },
          {
            at: new Date().toISOString(),
            patient: 'RMC-000011',
            category: 'antenatal',
            old_file: false,
          },
        ],
      },
    },
  },
  {
    path: '/history/',
    waitFor: 'Money taken by everybody',
    role: 'admin',
    admin: true,
    extra: {
      'rpc/money_summary': {
        total: 46500,
        count: 9,
        by_category: [{ key: 'lab_test', count: 4, amount: 18000 }],
        by_mode: [{ key: 'cash', count: 5, amount: 21500 }],
        payments: [],
        registered: [],
      },
    },
  },
  {
    path: '/history/',
    waitFor: 'Pharmacy',
    role: 'pharmacy',
    extra: {
      'rpc/pharmacy_summary': {
        dispensed: 7,
        waiting: 2,
        unpaid: 1,
        by_drug: [
          { drug: 'Paracetamol 500 mg tablet', times: 4, amount: 120, unit: 'tablets' },
          {
            drug: 'Artemether and lumefantrine 80/480 mg tablet',
            times: 3,
            amount: 18,
            unit: 'tablets',
          },
        ],
      },
    },
  },
  {
    path: '/history/',
    waitFor: 'My work',
    role: 'doctor',
    medical: true,
    extra: {
      'rpc/my_summary': {
        patients: 6,
        counts: { consultation: 6, lab: 3, prescription: 4 },
        list: [{ patient: 'RMC-000012', at: new Date().toISOString(), times: 3 }],
      },
    },
  },
  { path: '/automations/', waitFor: 'Messages to patients', extra: MESSAGES_EXTRA },
  {
    path: '/automations/',
    waitFor: 'Messages from patients',
    role: 'admin',
    admin: true,
    extra: MESSAGES_EXTRA,
    mustSee: ['Adaeze Okafor', 'Switch'],
  },
  // Request 340: the hospital website run from the app (admin only).
  { path: '/website/', waitFor: 'Website', mustSee: ['Only an admin can open this page.'] },
  {
    path: '/website/',
    waitFor: 'Posting platform',
    role: 'admin',
    admin: true,
    extra: WEBSITE_EXTRA,
    mustSee: ['Open Buffer', 'A mother thanks the maternity team', 'Mrs A. O.'],
  },
  {
    path: '/website/',
    waitFor: 'Posting platform',
    role: 'admin',
    admin: true,
    extra: WEBSITE_EXTRA,
    press: 'Take off',
    mustSee: ['Take it off the website?'],
  },
  {
    path: '/payments/receipt/?id=1',
    waitFor: 'RHEMA MEDICAL CENTRE',
    extra: {
      'rest/v1/payments': {
        id: 1,
        receipt_number: 'RCT-000001',
        amount: 46500,
        purpose: 'other',
        mode: 'cash',
        received_at: '2026-11-02T10:00:00Z',
        voided_at: null,
        receiver: { full_name: 'Chioma Eze' },
        patient: {
          id: 1,
          full_name: 'Oluwaseyifunmi Chukwuemeka-Adebayo Okonkwo',
          patient_number: 'RMC-000001',
          // The Send to email button shows only with an email (request 159).
          email: 'made.up@example.com',
        },
        lines: [
          { label: 'Admission and overnight observation in the female ward', amount: 45000 },
          { label: 'Card', amount: 1500 },
        ],
      },
    },
  },
]
