/*
 * scripts/screens/orderprices.cjs: who puts the price of a prescription or a
 * lab request, a bill that covers one, and what Cancel bill shows (request 368), with made up data.
 *
 * Use: serve the app (serve.sh), then node scripts/screens/orderprices.cjs.
 * SHOTS=<folder> also keeps pictures.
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

// ===== 1. The Front Desk: the doctor's price is shown, one left out is typed =====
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
  const paid = []
  for (const [who, boxes, words] of [
    [DESK, 2, 'the Front Desk types the 2 tests the doctor did not price'],
    [{ role: 'admin', admin: true }, 3, 'an admin may change all 3'],
  ]) {
    const { context, page } = await screen(browser, who, '/patients/?p=1', {
      'rest/v1/price_list': listed,
      'rest/v1/lab_requests': answer(() => [request]),
      'rpc/last_prices': { Widal: 1, Urinalysis: 700 },
      'rpc/pay_lab_request_lines': (r) => (paid.push(r.postDataJSON()), 'paid'),
    })
    const card = page.locator('[class*=inPatient]').filter({ hasText: 'Lab tests to pay for' })
    await card.getByRole('button', { name: 'Take payment' }).click()
    await card.getByRole('button', { name: /^Record payment/ }).waitFor()
    ok((await card.locator('input').count()) === boxes, `lab: ${words}`)
    const at = (n) => card.locator(`#lab-5-${n}`)
    ok(
      (await at(0).inputValue()) === '3000' &&
        (await at(2).inputValue()) === '700' &&
        (await card.getByText('Standard price', { exact: true }).count()) === 1 &&
        (await card.getByText('Last price used', { exact: true }).count()) === 1,
      'the standard price and the last one used are suggested',
    )
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/desk-${boxes}.png` })
    if (boxes === 2) {
      await at(0).fill('2,800')
      await at(2).fill('')
      ok(
        await card.getByRole('button', { name: /^Record payment/ }).isDisabled(),
        'no payment with an amount missing',
      )
      await at(2).fill('650')
      await card.getByRole('button', { name: /^Record payment/ }).click()
      await card.getByText('Payment saved.').waitFor()
      ok(
        paid[0].lines.map((line) => line.amount).join() === '2800,2500,650',
        'the changed amounts are what is paid',
      )
    }
    await button(page, 'Take payment').last().click()
    await page.getByRole('group', { name: 'Paying for' }).waitFor()
    const typed = await page.getByLabel('Price for Consultation').count()
    ok(
      typed === (boxes === 2 ? 0 : 1),
      `consultation: ${typed ? 'can be changed' : 'its price is set'}`,
    )
    await context.close()
  }
}

// ===== 2. A prescription and a lab request go with or without a price =====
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
    'rest/v1/price_list': [
      { id: 1, kind: 'lab_test', item: 'Malaria Parasite (MP)', amount: 3500 },
    ],
    'rest/v1/prescriptions': [],
    'rest/v1/lab_requests': [],
  }
  const drug = await screen(browser, DOCTOR, '/pharmacy/prescribe/?p=1', data)
  await drug.page.locator('#drug-0').click()
  await drug.page.getByRole('option', { name: 'Made Up Syrup' }).click()
  await button(drug.page, 'Send prescription').click()
  await drug.page.getByText('Sent to the Front Desk').first().waitFor()
  ok(sent.length === 1 && sent[0].items[0].price === null, 'a drug with no price is sent')
  await drug.page.goto('http://127.0.0.1:3100/pharmacy/prescribe/?p=1')
  await drug.page.locator('#drug-0').click()
  await drug.page.getByRole('option', { name: 'Made Up Syrup' }).click()
  await drug.page.locator('#price-0').fill('1.2.3')
  await button(drug.page, 'Send prescription').click()
  await drug.page.getByText('The price in red is not an amount').waitFor()
  ok(sent.length === 1, 'a price that is not an amount is not sent')
  await drug.page.locator('#price-0').fill('2,500')
  await button(drug.page, 'Send prescription').click()
  await drug.page.getByText('Sent to the Front Desk').first().waitFor()
  ok(sent.length === 2 && sent[1].items[0].price === 2500, "the doctor's price is sent")
  await drug.context.close()

  for (const [who, prices] of [
    [DOCTOR, true],
    [{ role: 'nurse', roomId: 6, medical: true }, false],
  ]) {
    sent.length = 0
    const { context, page } = await screen(browser, who, '/lab/request/?p=1', data)
    await button(page, 'Malaria Parasite (MP)').click()
    if (prices) {
      await button(page, 'Urinalysis').click()
      const box = page.getByRole('textbox', { name: 'Malaria Parasite (MP)' })
      ok((await box.inputValue()) === '3500', 'the standard price fills in')
      await box.fill('')
      await page.getByRole('textbox', { name: 'Urinalysis' }).fill('2,000')
    }
    await button(page, 'Send request').click()
    await page.getByText('Sent to the Lab').waitFor()
    ok(
      sent.length === 1 &&
        JSON.stringify(sent[0].test_prices) === (prices ? '{"Urinalysis":2000}' : undefined),
      prices
        ? 'a cleared price stays empty, and the other is sent'
        : 'a nurse sends a test without a price',
    )
    await context.close()
  }
}

// ===== 3. Cancel bill shows what is cancelled and what is left =====
async function cancel(browser) {
  for (const [admission_id, left, words] of [
    [null, 7000, 'Left to pay on other bills'],
    [4, 0, 'Left to pay for this stay'],
  ]) {
    const { context, page } = await screen(browser, DOCTOR, '/patients/?p=1', {
      'rest/v1/bills': [row({ created_by: STAFF_ID, admission_id })],
      'rpc/left_if_cancelled': left,
    })
    await button(page, 'Cancel bill').click()
    const box = page.getByRole('dialog')
    await box.getByText(words).waitFor()
    await page.waitForTimeout(400)
    const seen = (await box.innerText()).replace(/\s+/g, ' ')
    ok(
      /You are cancelling ₦[\d,]+/.test(seen) &&
        seen.includes(`${words} ₦${left.toLocaleString('en')}`),
      `cancel: ${seen.slice(100, 220)}`,
    )
    if (process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/cancel-${left}.png` })
    await button(page, 'Keep it').click()
    ok((await page.getByRole('dialog').count()) === 0, 'Keep it: nothing is cancelled')
    await context.close()
  }
}

// ===== 4. An order on this bill was already paid: what is left is not guessed =====
async function paidApart(browser) {
  for (const [payment_id, shown] of [
    [null, 1],
    [7, 1],
  ]) {
    const mine = row({ created_by: STAFF_ID, admission_id: 4, covers_prescriptions: [3] })
    const { context, page } = await screen(browser, DOCTOR, '/patients/?p=1', {
      'rest/v1/bills': [mine],
      // With its drugs, as the database always sends them: the notifications
      // read the same made up prescription.
      'rest/v1/prescriptions': [{ id: 3, payment_id, items: [{ drug: 'Drug A' }] }],
      'rpc/left_if_cancelled': 2000,
    })
    await button(page, 'Cancel bill').click()
    await page.getByText('You are cancelling').waitFor()
    await page.waitForTimeout(800)
    const seen = await page.getByText('Left to pay for this stay').count()
    ok(seen === shown, `cancel, order paid apart ${payment_id !== null}: left shown ${seen}`)
    await context.close()
  }
}

// ===== 5. A stay's bill never sums only the priced part of an order =====
async function partPriced(browser) {
  const stay = {
    admitted: true,
    admission_id: 4,
    medicines: [],
    prescriptions: [{ id: 3, at: '', paid: false, drugs: 'Drug A, Drug B', amount: 500 }],
    labs: [{ id: 5, at: '', paid: false, tests: 'Widal', amount: 3000 }],
    bills: [],
    billed: 0,
    paid: 0,
    balance: 0,
  }
  const items = (price) => [
    { prescription_id: 3, drug: 'Drug A', strength: null, price: 500 },
    { prescription_id: 3, drug: 'Drug B', strength: '5 mg', price },
  ]
  for (const [rows, on, words] of [
    [items(null), false, 'one drug with no price: not ticked, not summed'],
    [items(700), true, 'every drug priced: ticked'],
    [[], false, 'the drugs could not be read: not ticked'],
  ]) {
    const { context, page } = await screen(browser, DOCTOR, '/bills/add/?p=1', {
      'rpc/bill_statement': stay,
      'rest/v1/prescription_items': rows,
      'rest/v1/lab_requests': [{ id: 5, tests: ['Widal'], prices: { Widal: 3000 } }],
    })
    await page.getByText('Laboratory tests').first().waitFor()
    const ticks = page.getByRole('checkbox', { name: 'Put on this bill' })
    ok((await ticks.nth(0).isChecked()) === on && (await ticks.nth(1).isChecked()), words)
    if (rows.length && !on) {
      await page.getByText('No price yet for Drug B 5 mg.').waitFor()
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/part.png` })
      await ticks.nth(0).check()
      ok((await page.locator('#bill-amount-0').inputValue()) === '', 'ticked: the amount is empty')
      await button(page, 'Preview').click()
      await page.waitForTimeout(300)
      ok((await page.getByText('Bill preview').count()) === 0, 'and no bill without it')
    }
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  await Promise.all([prices(browser), noPrice(browser), cancel(browser)])
  await Promise.all([paidApart(browser), partPriced(browser)])
  await browser.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
