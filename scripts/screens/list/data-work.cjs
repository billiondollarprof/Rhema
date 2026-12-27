/*
 * scripts/screens/list/data-work.cjs: made up pharmacy alerts, a family, messages and the website.
 *
 * Why: split from screens-list.cjs, which had grown past 500 lines (request 363,
 *      2026-12-23). A new screen goes in the file of its feature.
 * Never: put a real person's details here. Made up data only.
 */
const { hoursAgo } = require('./data-record.cjs')
const PHARMACY_ALERTS = {
  'rest/v1/stock_moves': [
    {
      id: 1,
      medicine_id: 7,
      change: 200,
      expiry_date: new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-CA', {
        timeZone: 'Africa/Lagos',
      }),
      medicine: { name: 'Amoxicillin', strength: '500 mg capsule', in_stock: 150, unit: 'capsule' },
    },
  ],
  'rest/v1/medicine_list': [
    {
      id: 7,
      name: 'Amoxicillin',
      strength: '500 mg capsule',
      kind: 'medicine',
      status: 'standard',
      source: 'pharmacy',
      is_active: true,
      added_by: null,
      created_at: hoursAgo(100),
      adder: null,
      unit: 'capsule',
      in_stock: 150,
      low_level: 50,
    },
    {
      id: 8,
      name: 'Paracetamol',
      strength: '500 mg tablet',
      kind: 'medicine',
      status: 'standard',
      source: 'pharmacy',
      is_active: true,
      added_by: null,
      created_at: hoursAgo(100),
      adder: null,
      unit: 'tablet',
      in_stock: 12,
      low_level: 100,
    },
  ],
}

// ===== 1. Every screen, and the text that shows it has loaded =====
// A made up family (request 228b): one row, or the list, as asked.
const FAMILY = {
  id: 12,
  family_number: 'FAM-000012',
  name: 'James',
  phone: null,
  address: '4 Okoro Close',
  town: 'Surulere',
  lga: 'Surulere',
  state: 'Lagos',
  country: 'Nigeria',
  created_at: hoursAgo(48),
}
const oneOrAll = (row) => (req) =>
  (req.headers().accept || '').includes('vnd.pgrst.object') ? row : [row]
const FAMILY_ROWS = oneOrAll(FAMILY)
const FAMILY_PATIENT = oneOrAll({
  ...require('../mock.cjs').PATIENT,
  category: 'family',
  family_id: 12,
  family: { family_number: 'FAM-000012' },
})

// 80 made up medicine names, two strengths each (request 231).
const MANY_MEDICINES = Array.from({ length: 160 }, (_, at) => ({
  id: at + 1,
  name: `Zz Medicine ${String(Math.floor(at / 2) + 1).padStart(2, '0')}`,
  strength: at % 2 ? '500 mg tablet' : '250 mg tablet',
  kind: 'medicine',
  status: 'standard',
  source: 'pharmacy',
  is_active: true,
  in_stock: null,
  low_level: null,
  unit: null,
}))

// ===== Made up staff for the Admin screen (request 268) =====
// Made up messages to patients (request 317): the 6 kinds, a week of counts,
// two conversations and one thread. Phone numbers are not real.
const MESSAGE_KINDS = [
  ['antenatal_tomorrow', 'Antenatal visit, the day before', 'whatsapp', true],
  ['antenatal_today', 'Antenatal visit, the morning of the day', 'whatsapp', true],
  ['appointment_tomorrow', 'Appointment, the day before', 'whatsapp', false],
  ['appointment_today', 'Appointment, the morning of the day', 'whatsapp', false],
  ['check_in', 'Check-in after discharge', 'whatsapp', true],
  ['birthday', 'Happy birthday', 'sms', false],
].map(([key, title, channel, on], at) => ({ key, title, sort: at + 1, channel, switched_on: on }))
const MESSAGE_COUNTS = [
  {
    kind: 'antenatal_tomorrow',
    waiting: 2,
    by_whatsapp: 11,
    by_sms: 3,
    not_reached: 1,
    cancelled: 0,
    likes: 6,
    dislikes: 1,
    stops: 0,
  },
  {
    kind: 'check_in',
    waiting: 0,
    by_whatsapp: 4,
    by_sms: 1,
    not_reached: 0,
    cancelled: 1,
    likes: 3,
    dislikes: 0,
    stops: 1,
  },
]
const INBOX = [
  {
    phone: '+2348000000001',
    names: 'Adaeze Okafor',
    last_words: 'Thank you, I will come tomorrow morning.',
    last_button: null,
    last_at: new Date(Date.now() - 20 * 60000).toISOString(),
    last_direction: 'in',
    unread: 2,
    can_answer: true,
    stopped: false,
  },
  {
    phone: '+2348000000002',
    names: null,
    last_words: null,
    last_button: 'stop',
    last_at: new Date(Date.now() - 26 * 3600000).toISOString(),
    last_direction: 'in',
    unread: 0,
    can_answer: false,
    stopped: true,
  },
]
const THREAD = [
  {
    id: 1,
    direction: 'out',
    channel: 'whatsapp',
    body: 'Dear Adaeze, your antenatal visit is tomorrow, Tuesday 15 December. We look forward to seeing you.',
    button: null,
    status: 'read',
    sent_by_name: null,
    created_at: new Date(Date.now() - 3 * 3600000).toISOString(),
    about_kind: 'antenatal_tomorrow',
  },
  {
    id: 2,
    direction: 'in',
    channel: 'whatsapp',
    body: null,
    button: 'like',
    status: null,
    sent_by_name: null,
    created_at: new Date(Date.now() - 2 * 3600000).toISOString(),
    about_kind: null,
  },
  {
    id: 3,
    direction: 'in',
    channel: 'whatsapp',
    body: 'Thank you, I will come tomorrow morning.',
    button: null,
    status: null,
    sent_by_name: null,
    created_at: new Date(Date.now() - 20 * 60000).toISOString(),
    about_kind: null,
  },
]
// Request 340: made up website items (no patient, only published words).
const WEBSITE_EXTRA = {
  'rest/v1/website_links': [
    {
      id: 1,
      section: 'testimonials',
      link: 'https://www.tiktok.com/@madeup/video/1234567890',
      title: 'A mother thanks the maternity team',
    },
    { id: 2, section: 'life', link: 'https://www.youtube.com/watch?v=abcdefghijk', title: null },
  ],
  'rest/v1/website_words': [
    { id: 3, shown_name: 'Mrs A. O.', words: 'The nurses were very kind to me and my baby.' },
  ],
  'rest/v1/website_settings': { posting_platform: 'https://publish.buffer.com/' },
}

const MESSAGES_EXTRA = {
  'rest/v1/message_kinds': MESSAGE_KINDS,
  '/rpc/messages_summary': MESSAGE_COUNTS,
  '/rpc/messages_inbox': INBOX,
  '/rpc/messages_thread': THREAD,
}

module.exports = {
  PHARMACY_ALERTS,
  FAMILY,
  oneOrAll,
  FAMILY_ROWS,
  FAMILY_PATIENT,
  MANY_MEDICINES,
  MESSAGE_KINDS,
  MESSAGE_COUNTS,
  INBOX,
  THREAD,
  WEBSITE_EXTRA,
  MESSAGES_EXTRA,
}
