/*
 * scripts/screens/bills.cjs: who may change a bill, a deposit on it, its
 * discount while it is prepared, its receipt, the banner, and no order without a price (request 365).
 * Why: Anthony, 2026-12-23: the Front Desk could change the doctor's amounts.
 * It is money, so every rule is pressed here, by each person it is about.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT, STAFF_ID } = require('./mock.cjs')
let bad = 0
const ok = (right, words) => {
  console.log((right ? 'ok    ' : 'WRONG ') + words)
  if (!right) bad++
}
const sq = (text) => text.replace(/\s+/g, ' ')
const HOME = 'http://127.0.0.1:3100'
const DESK = { role: 'front_desk', roomId: 1 }
const DOCTOR = { role: 'doctor', roomId: 2, medical: true }
const row = (more = {}) => ({
  id: 21,
  patient_id: 1,
  note: null,
  status: 'awaiting_payment',
  created_at: new Date(Date.now() - 36e5).toISOString(),
  created_by: 'x',
  admission_id: null,
  discount: 0,
  deposited: 0,
  patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
  maker: { full_name: 'Dr Emeka Obi' },
  edits: [],
  lines: [
    { id: 1, kind: 'dressing', item: 'Wound dressing', amount: 5000 },
    { id: 2, kind: 'others', item: 'Suturing', amount: 10000 },
  ],
  ...more,
})
// PostgREST sends one row alone when one is asked for.
const answer = (rows) => (r) =>
  (r.headers().accept || '').includes('object') ? (rows()[0] ?? null) : rows()

async function screen(browser, who, address, data = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signIn(context, who)
  const page = await context.newPage()
  page.on('pageerror', (error) => ok(false, `page error: ${error.message}`))
  await page.clock.install()
  await mockSupabase(page, {
    'rest/v1/patients': (r) =>
      (r.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
    ...data,
  })
  await page.goto(HOME + address)
  return { context, page }
}
const button = (page, name) => page.getByRole('button', { name, exact: true })

// ===== 1. The Front Desk: amounts are shown, never typed; a deposit =====
async function desk(browser) {
  const db = { bill: row({ discount: 1500 }), sent: [] }
  const left = () => 13500 - db.bill.deposited
  const { context, page } = await screen(browser, DESK, '/', {
    'rest/v1/bills': answer(() => [db.bill]),
    'rpc/bill_to_pay': left,
    'rpc/take_bill_deposit': (r) => {
      const asked = r.postDataJSON()
      db.sent.push(asked)
      db.bill = { ...db.bill, deposited: db.bill.deposited + Number(asked.amount) }
      return 'taken'
    },
    'rpc/pay_bill_if_same': (r) => {
      db.sent.push(r.postDataJSON())
      return 'paid'
    },
  })
  const card = page.locator('#bills')
  await button(page, 'Take payment').click()
  await page.getByRole('button', { name: /^Record payment/ }).waitFor()
  let text = sq(await card.textContent())
  ok((await card.locator('input').count()) === 0, 'the Front Desk has no box to type an amount in')
  ok(
    /Wound dressing₦5,000Suturing₦10,000Total₦15,000Discount- ₦1,500To pay₦13,500/.test(text),
    'it sees each line, the total, the discount and what to pay',
  )
  ok(!(await card.getByText('Edit bill').count()), 'the Front Desk has no Edit bill')
  await button(page, 'Cancel').click()
  await button(page, 'Take deposit').click()
  const box = page.getByLabel('Deposit', { exact: true })
  for (const [typed, words] of [
    ['13500', 'That pays all of it'],
    ['20000', 'Only ₦13,500 is left to pay'],
  ]) {
    await box.fill(typed)
    ok(
      (await page.getByText(words).count()) === 1 &&
        (await button(page, 'Record deposit').isDisabled()),
      `a deposit of ${typed}: ${words}`,
    )
  }
  await button(page, '₦5,000').click()
  text = sq(await card.textContent())
  ok(/Left after this₦8,500/.test(text), 'one tap on 5,000: 8,500 is left after it')
  await button(page, 'POS').click()
  await button(page, 'Record deposit').click()
  await page.getByText('Payment saved').waitFor()
  await page.getByText('Deposit paid ₦5,000').waitFor()
  ok(
    db.sent.length === 1 && db.sent[0].amount === 5000 && db.sent[0].paid_by === 'pos',
    'one deposit sent: ' + JSON.stringify(db.sent[0]),
  )
  await button(page, 'Take payment').click()
  await page.getByRole('button', { name: 'Record payment · ₦8,500' }).click()
  await page.waitForTimeout(400)
  ok(db.sent[1]?.amount_due === 8500, 'then the payment is only what is left')
  await context.close()
}

// ===== 2. Edit bill: the maker and an admin, nobody else =====
async function edit(browser) {
  for (const [who, bill, may, words] of [
    [DOCTOR, row({ created_by: STAFF_ID }), true, 'the doctor who made it'],
    [DOCTOR, row(), false, 'another doctor'],
    [{ role: 'admin', admin: true }, row(), true, 'an admin'],
    [{ role: 'nurse', roomId: 6, medical: true }, row(), false, 'a nurse'],
    [DESK, row(), false, 'the Front Desk'],
  ]) {
    const { context, page } = await screen(browser, who, '/patients/?p=1', {
      'rest/v1/bills': answer(() => [bill]),
    })
    await page.getByText('Not paid yet').first().waitFor()
    const link = await page.getByRole('link', { name: 'Edit bill' }).count()
    const box = await page.getByLabel('Discount (₦)').count()
    ok(
      link === (may ? 1 : 0) && box === link,
      `${words}: Edit bill and discount ${may ? 'shown' : 'not shown'}`,
    )
    await page.goto(`${HOME}/bills/edit/?b=21`)
    if (may) await button(page, 'Save bill').waitFor()
    else await page.getByText('Only an admin, or who made the bill, changes it.').waitFor()
    await context.close()
  }
  // Paid already: closed for everybody.
  {
    const { context, page } = await screen(
      browser,
      { role: 'admin', admin: true },
      '/bills/edit/?b=21',
      {
        'rest/v1/bills': answer(() => [row({ status: 'paid' })]),
      },
    )
    await page.getByText('already paid, so it cannot be changed').waitFor()
    ok(true, 'a paid bill cannot be opened to change')
    await context.close()
  }
  // Change a line, take one off, add one, give a discount, save.
  let sent = null
  let elsewhere = true
  const { context, page } = await screen(browser, DOCTOR, '/bills/edit/?b=21', {
    'rest/v1/bills': answer(() => [row({ created_by: STAFF_ID })]),
    'rpc/edit_bill_if_same': (r) => {
      if (elsewhere) return 'changed'
      sent = r.postDataJSON()
      return 'saved'
    },
  })
  await button(page, 'Save bill').waitFor()
  await page.locator('#bill-amount-0').fill('')
  await button(page, 'Save bill').click()
  ok((await page.getByText('Each line needs').count()) === 1 && !sent, 'an empty amount is refused')
  await page.locator('#bill-amount-0').fill('6,000')
  await page.getByLabel(/^Discount/).fill('16000')
  await button(page, 'Save bill').click()
  ok(
    (await page.getByText('must be less than the total').count()) > 0 && !sent,
    'a discount as big as the total is refused',
  )
  await button(page, '10%').click()
  await button(page, 'Save bill').click()
  await page.getByText('Somebody else changed this bill.').waitFor()
  ok(!sent, 'changed by somebody else meanwhile: not saved, and it says so')
  elsewhere = false
  await button(page, 'Save bill').click()
  await page.getByText('Bill changed. To pay: ₦14,400.').waitFor()
  ok(
    sent.discount === 1600 &&
      sent.discount_seen === 0 &&
      sent.changes_seen === 0 &&
      sent.lines.map((one) => one.amount).join() === '6000,10000',
    'saved: ' + JSON.stringify(sent),
  )
  await context.close()
}

// ===== 3. The discount while a bill is prepared =====
async function prepare(browser) {
  for (const admin of [false, true]) {
    let sent = null
    const { context, page } = await screen(browser, { ...DOCTOR, admin }, '/bills/add/?p=1', {
      'rpc/add_bill': (r) => {
        sent = r.postDataJSON()
        return 'sent'
      },
    })
    await page.locator('#bill-item-0').waitFor()
    ok(!(await page.getByLabel(/^Discount/).count()), 'no total yet: no discount box')
    await page.locator('#bill-kind-0').click()
    await page.getByText('Oxygen', { exact: true }).first().click()
    await page.locator('#bill-amount-0').fill('20000')
    await page.getByLabel(/^Discount/).fill('2500')
    ok(
      /Discount ₦2,500 \(12.5%\) · To pay ₦17,500/.test(
        sq(await page.locator('main').textContent()),
      ),
      'the percentage and what to pay show beside it',
    )
    await button(page, 'Preview').click()
    const preview = page.getByLabel('Bill preview')
    ok(
      /RMC-000001.*Total₦20,000Discount \(12.5%\)- ₦2,500To pay₦17,500/.test(
        sq(await preview.textContent()),
      ),
      'the preview: ' + sq(await preview.textContent()),
    )
    // The discount is changed on the preview itself (request 367).
    const box = page.getByLabel(/^Discount/)
    await box.fill('30000')
    ok(
      (await button(page, 'Send bill').isDisabled()) &&
        (await button(page, 'Print bill').isDisabled()) &&
        /Oxygen.*Total₦20,000$/.test(sq(await preview.textContent())),
      'a discount above the total: not sent, not printed, the lines still show',
    )
    await button(page, '10%').click()
    ok(
      /Discount \(10%\)- ₦2,000To pay₦18,000/.test(sq(await preview.textContent())),
      'the preview follows the discount tapped on it',
    )
    await box.fill('')
    ok(!/Discount/.test(await preview.textContent()), 'no discount: its line goes')
    await box.fill('2500')
    await button(page, 'Change').click()
    ok((await page.getByLabel(/^Discount/).inputValue()) === '2500', 'Change keeps it')
    await button(page, 'Preview').click()
    await button(page, 'Send bill').click()
    await page.waitForTimeout(400)
    await page.getByText('Bill sent to the Front Desk: ₦17,500.').waitFor()
    ok(sent?.discount === 2500, 'the discount goes with the bill')
    const offers = await page.getByText('Make these the standard prices?').count()
    ok(offers === (admin ? 1 : 0), `admin access ${admin}: standard price offered ${offers}`)
    await context.close()
  }
}

// ===== 4. A receipt lists each thing once =====
async function receipt(browser) {
  const bill = row({ status: 'paid', discount: 1500 })
  const payment = (more) => ({
    id: 9,
    receipt_number: 'RCT-000123',
    amount: 13500,
    purpose: 'bill',
    mode: 'cash',
    received_at: new Date().toISOString(),
    voided_at: null,
    receiver: { full_name: 'Chioma Eze' },
    patient: { id: 1, full_name: 'Adaeze Okafor', patient_number: 'RMC-000001', email: null },
    lines: [{ label: 'After the discount', amount: 13500 }],
    bills: [bill],
    ...more,
  })
  const other = payment({
    id: 10,
    amount: 5000,
    purpose: 'consultation',
    lines: [{ label: 'Consultation', amount: 5000 }],
    bills: [],
  })
  for (const [address, rows, wanted, words] of [
    ['?id=9', [payment()], /Total₦15,000Discount \(10%\)- ₦1,500Total paid₦13,500/, 'one bill'],
    [
      '?id=9',
      [payment({ amount: 8500 })],
      /Discount \(10%\)- ₦1,500Paid before- ₦5,000Total paid₦8,500/,
      'after a deposit',
    ],
    ['?p=1&day=today', [payment(), other], /Total paid₦18,500/, "the day's receipt"],
  ]) {
    const { context, page } = await screen(browser, DESK, `/payments/receipt/${address}`, {
      'rest/v1/payments': answer(() => rows),
      'rest/v1/bills': answer(() => [bill]),
    })
    await page.getByRole('heading', { name: 'Receipt' }).waitFor()
    await page.getByText('Total paid').waitFor()
    await page.getByText('Suturing').first().waitFor()
    const text = sq(await page.locator('article').textContent())
    ok(
      wanted.test(text) && text.split('Suturing').length === 2 && !/After the discount/.test(text),
      `${words}: ${text.slice(text.indexOf('Amount'))}`,
    )
    await context.close()
  }
}

// ===== 5. Home and the banner =====
async function banner(browser) {
  const db = { bills: [row()] }
  const { context, page } = await screen(browser, DESK, '/', {
    'rest/v1/bills': answer(() => db.bills),
  })
  await page.getByText('Bills to pay').first().waitFor()
  ok(!(await page.locator('#queue').count()), 'no queue on the Front Desk’s Home')
  await page.clock.runFor(3000)
  await page.waitForTimeout(500)
  ok(!(await button(page, 'Close').count()), 'opening the app: no banner for what was waiting')
  db.bills = [row({ id: 23 }), row({ id: 22 }), row()]
  await page.clock.runFor(31000)
  await page.getByText('New bill to pay.').first().waitFor()
  const bubble = () => page.getByLabel('3 waiting').count()
  ok(
    (await button(page, 'Close').count()) === 2 && (await bubble()) > 0,
    '2 new bills: 2 banners, 3 on the counter',
  )
  await button(page, 'Close').first().click()
  ok(
    (await button(page, 'Close').count()) === 1 && (await bubble()) > 0,
    'X closes one, the counter stays 3',
  )
  await page.clock.runFor(31000)
  await page.waitForTimeout(300)
  ok((await button(page, 'Close').count()) === 1, 'and it does not come back')
  // Another screen keeps the banner; in Notifications the bills are there.
  await page.getByRole('link', { name: 'Notifications' }).first().click()
  await page.waitForURL('**/notifications/**')
  ok((await button(page, 'Close').count()) === 1, 'another screen: the banner stays')
  await page.getByRole('button', { name: '3 bills are waiting for payment.' }).click()
  await button(page, 'Take payment').first().waitFor()
  ok(
    (await button(page, 'Take payment').count()) === 3,
    'Notifications: the 3 bills, payable there',
  )
  db.bills = [row()]
  await page.clock.runFor(31000)
  await page.waitForTimeout(500)
  ok(!(await button(page, 'Close').count()), 'paid: its banner goes by itself')
  await context.close()
}

// ===== 6. Set prices at the Front Desk: shown, not typed =====
async function prices(browser) {
  const listed = [
    { id: 1, kind: 'lab_test', item: 'Widal', amount: 3000 },
    { id: 2, kind: 'consultation', item: 'Consultation', amount: 5000 },
  ]
  const request = {
    id: 5,
    patient_id: 1,
    note: null,
    status: 'awaiting_payment',
    requested_at: new Date().toISOString(),
    patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
    requester: { full_name: 'Dr Emeka Obi' },
    tests: ['Widal', 'Genotype', 'Urinalysis'],
    prices: { Genotype: 2500 },
  }
  for (const [who, boxes, words] of [
    [DESK, 1, 'the Front Desk types only the test with no price'],
    [{ role: 'admin', admin: true }, 3, 'an admin may change all 3'],
  ]) {
    const { context, page } = await screen(browser, who, '/patients/?p=1', {
      'rest/v1/price_list': listed,
      'rest/v1/lab_requests': answer(() => [request]),
    })
    const card = page.locator('[class*=inPatient]').filter({ hasText: 'Lab tests to pay for' })
    await card.getByRole('button', { name: 'Take payment' }).click()
    await card.getByRole('button', { name: /^Record payment/ }).waitFor()
    ok((await card.locator('input').count()) === boxes, `lab: ${words}`)
    await button(page, 'Take payment').last().click()
    await page.getByRole('group', { name: 'Paying for' }).waitFor()
    const typed = await page.getByLabel('Price for Consultation').count()
    ok(
      typed === (boxes === 1 ? 0 : 1),
      `consultation: ${typed ? 'can be changed' : 'its price is set'}`,
    )
    await context.close()
  }
}

// ===== 7. No price, not sent: a prescription and a lab request =====
async function noPrice(browser) {
  const sent = []
  const data = {
    'rpc/prescribe': (r) => (sent.push(r.postDataJSON()), 'sent'),
    'rpc/request_lab': (r) => (sent.push(r.postDataJSON()), 'sent'),
    'rest/v1/medicine_list': [
      {
        id: 1,
        name: 'Made Up Syrup',
        strength: '100 ml',
        kind: 'medicine',
        status: 'standard',
        is_active: true,
        in_stock: null,
      },
    ],
    'rest/v1/my_prices': [],
    'rest/v1/price_list': [],
    'rest/v1/prescriptions': [],
    'rest/v1/lab_requests': [],
  }
  const drug = await screen(browser, DOCTOR, '/pharmacy/prescribe/?p=1', data)
  await drug.page.locator('#drug-0').click()
  await drug.page.getByRole('option', { name: 'Made Up Syrup' }).click()
  await button(drug.page, 'Send prescription').click()
  await drug.page.getByText('Each drug needs its price').waitFor()
  ok(sent.length === 0, 'a drug with no price is not sent')
  await drug.page.locator('#price-0').fill('2,500')
  await button(drug.page, 'Send prescription').click()
  await drug.page.getByText('Sent to the Front Desk').first().waitFor()
  ok(sent.length === 1 && sent[0].items[0].price === 2500, "the doctor's price is sent")
  await drug.context.close()

  for (const [who, prices] of [
    [DOCTOR, true],
    [{ role: 'nurse', roomId: 6, medical: true }, false],
  ]) {
    sent.length = 0
    const { context, page } = await screen(browser, who, '/lab/request/?p=1', data)
    await button(page, 'Malaria Parasite (MP)').click()
    if (prices) {
      await button(page, 'Send request').click()
      await page.getByText('Each test needs its price').waitFor()
      ok(sent.length === 0, 'a test with no price is not sent')
      await page.getByRole('textbox', { name: 'Malaria Parasite (MP)' }).fill('2,000')
    }
    await button(page, 'Send request').click()
    await page.getByText('Sent to the Lab').waitFor()
    ok(
      sent.length === 1 && Boolean(sent[0].test_prices) === prices,
      prices ? "a doctor's test is sent with its price" : 'a nurse sends a test without a price',
    )
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  await Promise.all([desk(browser), edit(browser), prepare(browser)])
  await Promise.all([receipt(browser), banner(browser), prices(browser)])
  await noPrice(browser)
  await browser.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})().catch((error) => {
  console.log('WRONG ' + error.message)
  process.exit(1)
})
