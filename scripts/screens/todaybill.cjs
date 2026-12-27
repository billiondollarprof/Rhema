/*
 * scripts/screens/todaybill.cjs: the bill screen shows what is already paid
 * (request 370).
 *
 * Why: Anthony, 2026-12-26: "beneath every item that was paid for, there
 * should be... a little green copy that says paid... the total amount and
 * balance to pay." It writes a bill for an admitted patient and for one who is
 * not, and checks every amount, that only the new lines are sent, and that a
 * failed read says so instead of showing nothing paid.
 *
 * Usage: scripts/screens/serve.sh, then node scripts/screens/todaybill.cjs
 * Never: point it at the live or testing site. It uses made up data.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
const APP = process.env.APP_URL || 'http://127.0.0.1:3100'

let bad = 0
const ok = (right, words) => {
  if (!right) bad++
  console.log(`${right ? 'ok   ' : 'WRONG'} ${words}`)
}
const sq = (text) => text.replace(/\s+/g, ' ')
const sums = async (page) =>
  sq(await page.getByRole('group', { name: 'The amounts' }).first().textContent())

async function open(browser, extra) {
  const context = await browser.newContext({ viewport: { width: 390, height: 1300 } })
  await signIn(context, { role: 'doctor', roomId: 2, medical: true })
  const page = await context.newPage()
  let sent = null
  await mockSupabase(page, {
    'rest/v1/patients': (request) =>
      (request.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
    'rpc/add_bill': (request) => {
      sent = request.postDataJSON()
      return 'sent'
    },
    ...extra,
  })
  await page.goto(`${APP}/bills/add/?p=1`)
  await page.locator('#bill-kind-0, [id^="bill-kind-"]').first().waitFor()
  await page.waitForTimeout(500)
  return { context, page, sent: () => sent }
}
async function addLine(page, amount) {
  await page.locator('[id^="bill-kind-"]').last().click()
  await page.getByText('Oxygen', { exact: true }).first().click()
  await page.locator('[id^="bill-amount-"]').last().fill(amount)
}
const shot = (page, name) =>
  process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
    : null

const TODAY = [
  { kind: 'drugs', id: 3, words: 'Amoxicillin 500 mg', amount: 3000, left: 0, unpriced: [] },
  { kind: 'lab', id: 5, words: 'Widal', amount: 1000, left: 1000, unpriced: [] },
  { kind: 'lab', id: 6, words: 'ECG', amount: null, left: null, unpriced: ['ECG'] },
]

// ===== 1. Not admitted =====
async function notAdmitted(browser) {
  const { context, page, sent } = await open(browser, {
    'rpc/bill_statement': { admitted: false },
    'rpc/bill_today': TODAY,
  })
  const list = sq(await page.getByLabel('Today so far').textContent())
  ok(
    /Amoxicillin 500 mgPaid₦3,000WidalNot paid₦1,000ECGNo price yet for ECG/.test(list),
    'today: ' + list,
  )
  const green = await page
    .getByText('Paid', { exact: true })
    .first()
    .evaluate((one) => getComputedStyle(one).color)
  ok(green === 'rgb(21, 128, 61)', 'Paid is green: ' + green)
  ok(/^Total₦4,000Already paid₦3,000Balance to pay₦1,000$/.test(await sums(page)), 'before a line')
  await addLine(page, '7000')
  ok(
    /This bill₦7,000Today so far₦4,000Total₦11,000Already paid₦3,000Balance to pay₦8,000$/.test(
      await sums(page),
    ),
    'with a line: ' + (await sums(page)),
  )
  await page.getByRole('button', { name: '10%' }).click()
  ok(
    /Total₦11,000Discount \(10%\)- ₦700Already paid₦3,000Balance to pay₦7,300$/.test(
      await sums(page),
    ),
    'the discount is of this bill only: ' + (await sums(page)),
  )
  await shot(page, 'today')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const preview = sq(await page.getByLabel('Bill preview').textContent())
  ok(
    /Oxygen₦7,000Today so far.*Paid₦3,000.*Balance to pay₦7,300$/.test(preview),
    'the preview: ' + preview,
  )
  await shot(page, 'today-preview')
  await page.getByRole('button', { name: 'Send bill' }).click()
  await page.getByText('Bill sent to the Front Desk: ₦6,300.').waitFor()
  const lines = sent().lines
  ok(lines.length === 1 && Number(lines[0].amount) === 7000, 'only the new line is sent')
  await context.close()
}

// ===== 2. Nothing yet today, and a read that failed =====
async function nothing(browser) {
  const { context, page } = await open(browser, {
    'rpc/bill_statement': { admitted: false },
    'rpc/bill_today': [],
  })
  ok((await page.getByText('Today so far').count()) === 0, 'nothing today: no empty list')
  await addLine(page, '7000')
  ok(
    (await sums(page)) === 'Total₦7,000Already paid₦0Balance to pay₦7,000',
    'total and balance are the same',
  )
  ok((await page.getByText('could not be read').count()) === 0, 'and no warning')
  await context.close()
  for (const extra of [
    { 'rpc/bill_statement': { admitted: false }, 'rpc/bill_today': null },
    { 'rpc/bill_statement': null },
  ]) {
    const failed = await open(browser, extra)
    ok(
      (await failed.page.getByText('What is already paid could not be read.').count()) === 1,
      'a failed read says so',
    )
    await failed.context.close()
  }
}

// ===== 3. Admitted =====
async function admitted(browser) {
  const { context, page } = await open(browser, {
    'rpc/bill_statement': {
      admitted: true,
      admission_id: 4,
      medicines: [{ id: 1, medicine: 'Ceftriaxone 1 g', doses: 2, dose_price: 500, amount: 1000 }],
      prescriptions: [
        { id: 3, at: '', paid: true, drugs: 'Amoxicillin 500 mg', amount: 3000 },
        { id: 4, at: '', paid: false, drugs: 'Vitamin C 100 mg', amount: 1000 },
      ],
      labs: [{ id: 5, at: '', paid: true, tests: 'Widal', amount: 2000 }],
      bills: [],
      billed: 5000,
      paid: 5000,
      balance: 0,
    },
    'rest/v1/prescription_items': [
      { prescription_id: 4, drug: 'Vitamin C', strength: '100 mg', price: 1000 },
    ],
  })
  const form = sq(await page.locator('main').textContent())
  ok(
    /Amoxicillin 500 mgPaid₦3,000Vitamin C 100 mgNot paid₦1,000/.test(form) &&
      /WidalPaid₦2,000/.test(form),
    'every drug and test shows, with Paid beneath',
  )
  ok(/Ceftriaxone 1 g: ₦500 × 2₦1,000/.test(form), 'a dose given says no Paid of its own')
  ok(
    /This bill₦7,000Billed before in this stay₦5,000Total₦12,000Already paid₦10,000Balance to pay₦2,000$/.test(
      await sums(page),
    ),
    'the amounts: ' + (await sums(page)),
  )
  await shot(page, 'stay')
  await context.close()
}

// ===== 4. An unfinished bill put back, after things changed (the review, 2026-12-27) =====
async function draftBack(browser) {
  const rx = (id, amount, paid) => ({ id, at: '', paid, drugs: `Drug ${id}`, amount })
  const stay = (prescriptions, paid) => ({
    admitted: true,
    admission_id: 4,
    medicines: [],
    prescriptions,
    labs: [],
    bills: [],
    billed: 0,
    paid,
    balance: 0,
  })
  // A changed amount is kept only while the stay is as it was.
  for (const [name, now, today, wanted] of [
    ['another paid', stay([rx(3, 1000, false), rx(4, 3000, true)], 0), [], '11000,3000,8000'],
    ['the same', stay([rx(3, 1000, false)], 0), [], '7900,0,7900'],
    [
      'sent home',
      { admitted: false },
      [{ kind: 'drugs', id: 3, words: 'Drug 3', amount: 1000, left: 1000, unpriced: [] }],
      '8000,0,8000',
    ],
  ]) {
    const { context, page } = await open(browser, {
      'rpc/bill_statement': stay([rx(3, 1000, false)], 0),
      'rest/v1/prescription_items': [
        { prescription_id: 3, drug: 'Drug 3', strength: '', price: 1000 },
      ],
    })
    await page
      .getByRole('textbox', { name: /amount/i })
      .first()
      .fill('900')
    await addLine(page, '7000')
    await page.waitForTimeout(1200)
    await page.route(/rpc\/bill_statement/, (route) => route.fulfill({ json: now }))
    await page.route(/rpc\/bill_today/, (route) => route.fulfill({ json: today }))
    await page.reload()
    await page.getByText('Your unsaved draft').waitFor()
    await page.waitForTimeout(600)
    const said = await sums(page)
    const amount = (words) => said.match(new RegExp(`${words}₦([\\d,]+)`))?.[1].replace(',', '')
    const got = [amount('Total'), amount('Already paid'), amount('Balance to pay')].join(',')
    ok(got === wanted, `a draft put back, ${name}: ${said}`)
    await context.close()
  }
}

// ===== 5. While it is still being read =====
async function slow(browser) {
  const { context, page } = await open(browser, { 'rpc/bill_today': [] })
  await page.route(/rpc\/bill_statement/, async (route) => {
    await new Promise((done) => setTimeout(done, 2500))
    await route.fulfill({ json: { admitted: false } }).catch(() => {})
  })
  await page.reload()
  await page.getByText('Reading what is already paid').waitFor()
  ok(
    (await page.getByText('Already paid', { exact: true }).count()) === 0 &&
      (await page.getByRole('button', { name: 'Preview', exact: true }).isDisabled()),
    'still reading: no amounts and no preview',
  )
  await page.getByText('Reading what is already paid').waitFor({ state: 'detached' })
  ok(
    await page.getByRole('button', { name: 'Preview', exact: true }).isEnabled(),
    'read: the preview opens',
  )
  await context.close()
}

;(async () => {
  const browser = await chromium.launch()
  await Promise.all([notAdmitted(browser), nothing(browser), admitted(browser)])
  await Promise.all([draftBack(browser), slow(browser)])
  await browser.close()
  console.log(bad ? `${bad} WRONG` : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
