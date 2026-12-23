/*
 * scripts/screens/filled.cjs: every screen is already filled when it is
 * tapped, even on a slow network.
 *
 * Why: request 363 (Anthony, 2026-12-23): "every screen is instantly
 * populated on click." speed-check.cjs times how fast a screen opens; this
 * times how fast its DATA shows.
 * How: the app opens, and is left a moment to load ahead (lib/warm). Then
 * every answer from the database is made to take SLOW ms, each screen is
 * tapped, and words that come only from the database must show within LIMIT.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase } = require('./mock.cjs')

const APP = 'http://127.0.0.1:3100'
const SLOW = 3000
const LIMIT = 1200

// ===== 1. Made up answers, each with a word only the database could give =====
const now = new Date().toISOString()
const DATA = {
  'rpc/outstanding_debts': [
    {
      patient_id: 7,
      full_name: 'Debt Datu',
      patient_number: 'RMC-000007',
      owed: 12500,
      since: now,
      state: 'outpatient',
      last_touched: now,
    },
  ],
  'rpc/my_shift_start': now,
  'rpc/money_summary': {
    total: 46501,
    count: 9,
    by_category: [],
    by_mode: [],
    payments: [],
    registered: [],
  },
  'rpc/lab_summary': { done: 3, waiting: 1, by_test: [], list: [] },
  'rest/v1/website_links': [
    {
      id: 1,
      section: 'testimonials',
      link: 'https://www.youtube.com/watch?v=x',
      title: 'Video Datu',
    },
  ],
  'rest/v1/website_words': [],
  'rest/v1/website_settings': { posting_platform: null },
  'rest/v1/message_kinds': [
    { key: 'check_in', title: 'Kind Datu', sort: 1, channel: 'whatsapp', switched_on: true },
  ],
  'rest/v1/price_list': [{ id: 1, kind: 'lab_test', item: 'Full blood count (FBC)', amount: 2345 }],
  'rest/v1/medicine_list': [
    {
      id: 1,
      name: 'Datumol',
      strength: '500 mg',
      kind: 'medicine',
      status: 'standard',
      source: 'added',
      is_active: true,
      added_by: null,
      created_at: now,
      adder: null,
      unit: null,
      in_stock: 2,
      low_level: 10,
    },
  ],
}

// ===== 2. Who opens what: the address, and the words that prove the data =====
const PEOPLE = [
  {
    who: { name: 'Ada Admin', role: 'admin', admin: true, medical: true },
    screens: [
      ['/debts/', 'Debt Datu'],
      ['/history/', '46,501'],
      ['/admin/', 'Ada Admin'],
      ['/automations/', 'Kind Datu'],
      ['/website/', 'Video Datu'],
      ['/messages/', 'From Front Desk'],
    ],
  },
  {
    who: { role: 'front_desk', roomId: 1 },
    screens: [
      ['/debts/', 'Debt Datu'],
      ['/history/', '46,501'],
    ],
  },
  { who: { role: 'pharmacy', roomId: 9 }, screens: [['/pharmacy/list/', 'Datumol']] },
  {
    who: { role: 'laboratory', roomId: 8 },
    screens: [['/lab/tests/', '2,345', 'Blood (haematology)']],
  },
]

// ===== 3. Tap each one =====
;(async () => {
  const browser = await chromium.launch()
  let bad = 0
  await Promise.all(
    PEOPLE.map(async ({ who, screens }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
      await signIn(context, who)
      const page = await context.newPage()
      let slow = 0
      await mockSupabase(page, DATA)
      await page.route('http://fake-supabase.local/**', async (route) => {
        if (slow) await new Promise((done) => setTimeout(done, slow))
        await route.fallback().catch(() => {})
      })
      await page.goto(APP + '/')
      await page.waitForSelector('nav[aria-label="Main menu"] a')
      await page.waitForTimeout(9000)
      slow = SLOW
      for (const [path, words, section] of screens) {
        const link = page.locator(`a[href="${path}"]`).filter({ visible: true }).first()
        if (!(await link.count())) await page.getByRole('button', { name: /^Menu/ }).first().click()
        const start = Date.now()
        const shown = await link
          .click({ timeout: 4000 })
          .then(() => page.waitForURL('**' + path + '**', { timeout: 4000 }))
          // A folded section is opened first.
          .then(() => section && page.getByText(section).first().click())
          .then(() => page.locator('main').getByText(words).first().waitFor({ timeout: 8000 }))
          .then(() => true)
          .catch(() => false)
        const ms = Date.now() - start
        const good = shown && ms <= LIMIT
        if (!good) bad++
        console.log(
          `${good ? 'ok   ' : 'EMPTY'} ${String(ms).padStart(5)} ms  ${who.role.padEnd(10)} ${path}`,
        )
      }
      await context.close()
    }),
  )
  await browser.close()
  console.log(bad ? `${bad} SCREEN(S) OPEN EMPTY` : 'EVERY SCREEN IS FILLED WHEN IT IS TAPPED')
  process.exit(bad ? 1 : 0)
})()
