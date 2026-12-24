/*
 * scripts/screens/twoorders.cjs: one lab request or prescription, two desks
 * (request 364).
 * Why: a payment taken at another desk must always be said. Before, the line
 * left the second desk's screen without a word. Also: a list that could not
 * be read must never look like "nothing waiting", and is tried again soon.
 * How: the Front Desk has Take payment open on Home, on the patient's page
 * and on Notifications; it is paid, cancelled or expired elsewhere; the words
 * on the screen are checked. Then the same for a list that fails to load.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
let bad = 0
const ok = (right, words) => {
  console.log((right ? 'ok    ' : 'WRONG ') + words)
  if (!right) bad++
}
const HOME = 'http://127.0.0.1:3100/'
const PAID = 'Adaeze Okafor: This was already paid'
const OURS = 'Adaeze Okafor: This is now paid. It may be your own payment'
const SAVED = 'Payment saved'
const ENDS = {
  paid: [{ payment_id: 9, status: 'awaiting_test' }, PAID],
  cancelled: [{ status: 'voided' }, 'Adaeze Okafor: This was cancelled'],
  expired: [
    { status: 'voided', expired_at: '2026-12-23T10:00:00Z' },
    'Adaeze Okafor: This has expired',
  ],
}
const KINDS = {
  lab: {
    table: 'rest/v1/lab_requests',
    pay: 'rpc/pay_lab_request_lines',
    empty: 'Nothing waiting for payment.',
    notice: /lab request is waiting for payment/,
    row: { tests: ['Widal'], prices: { Widal: 3000 }, requester: { full_name: 'Dr Emeka Obi' } },
  },
  pharmacy: {
    table: 'rest/v1/prescriptions',
    pay: 'rpc/pay_prescription',
    empty: 'No drugs waiting for payment.',
    notice: /prescription is waiting for payment/,
    row: {
      prescriber: { full_name: 'Dr Emeka Obi' },
      items: [{ id: 1, drug: 'Paracetamol', strength: '500 mg', price: 3000 }],
    },
  },
}

// One Front Desk, one line to pay for.
async function desk(browser, kind, { answer = 'paid', fails = () => false } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signIn(context, { role: 'front_desk', roomId: 1 })
  const page = await context.newPage()
  page.on('pageerror', (error) => ok(false, `page error: ${error.message}`))
  await page.clock.install()
  const at = new Date(Date.now() - 36e5).toISOString()
  const row = {
    id: 5,
    patient_id: 1,
    note: null,
    status: 'awaiting_payment',
    payment_id: null,
    expired_at: null,
    requested_at: at,
    prescribed_at: at,
    patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
    ...kind.row,
  }
  const db = { row, reads: 0, payments: 0 }
  await mockSupabase(page, {
    [kind.table]: (request) => {
      if (/[?&]id=eq\.5/.test(request.url())) return db.row
      return db.row.payment_id === null && db.row.status !== 'voided' ? [db.row] : []
    },
    [kind.pay]: () => {
      db.payments++
      if (answer === 'paid') db.row = { ...db.row, payment_id: 8, status: 'awaiting_test' }
      return answer
    },
    'rest/v1/patients': PATIENT,
  })
  await page.route(new RegExp(`${kind.table}\\?`), (route) =>
    fails(++db.reads) ? refuse(route) : route.fallback(),
  )
  return { context, page, db, record: page.getByRole('button', { name: /^Record payment/ }) }
}
// The patient's page has another Take payment, for other things: wait for ours.
const open = async (page) => {
  if (page.url().includes('/patients/'))
    await page
      .getByText(/(tests|Drugs) to pay for/)
      .first()
      .waitFor()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Take payment' }).first().click()
  await page.getByRole('button', { name: /^Record payment/ }).waitFor()
}
// The database answers with an error. A dropped connection is not enough here:
// the database library tries that again by itself.
const refuse = (route) =>
  route.fulfill({
    status: 500,
    headers: { 'access-control-allow-origin': '*' },
    contentType: 'application/json',
    body: JSON.stringify({ code: 'XX000', message: 'made up', details: '', hint: '' }),
  })
const count = (page, words) => page.getByText(words).count()
const shows = (page, words) =>
  page
    .getByText(words)
    .first()
    .waitFor({ timeout: 5000 })
    .catch(() => {})

async function checkKind(browser, name) {
  const kind = KINDS[name]
  // 1. Gone elsewhere while the form is open, on each screen that has it.
  for (const [how, [change, words]] of Object.entries(ENDS)) {
    for (const where of ['', 'patients/?p=1', 'notifications/']) {
      if (where && how !== 'paid') continue
      const { context, page, db } = await desk(browser, kind)
      await page.goto(HOME + where)
      if (where === 'notifications/') await page.getByText(kind.notice).click()
      await open(page)
      db.row = { ...db.row, ...change }
      await page.clock.runFor(31000)
      await shows(page, words)
      await page.clock.runFor(31000)
      ok((await count(page, words)) === 1, `${name}, ${how} elsewhere, /${where}: said, once`)
      await context.close()
    }
  }
  // 2. Record payment pressed after the other desk: refused, and said on the card.
  {
    const { context, page, db, record } = await desk(browser, kind, { answer: 'already_paid' })
    await page.goto(HOME)
    await open(page)
    db.row = { ...db.row, payment_id: 9 }
    await record.click()
    await shows(page, PAID)
    ok(
      (await count(page, PAID)) === 1 && !(await count(page, SAVED)),
      `${name}: pressed second, said`,
    )
    await context.close()
  }
  // 3. Our own payment is "saved", on each screen, never "already paid".
  for (const where of ['', 'patients/?p=1', 'notifications/']) {
    const { context, page, db, record } = await desk(browser, kind)
    await page.goto(HOME + where)
    if (where === 'notifications/') await page.getByText(kind.notice).click()
    await open(page)
    await record.click()
    await shows(page, SAVED)
    await page.clock.runFor(31000)
    await page.waitForTimeout(300)
    ok(
      (await count(page, SAVED)) === 1 && !(await count(page, PAID)) && db.payments === 1,
      `${name}, our own payment, /${where}: saved, with its receipt, once`,
    )
    await context.close()
  }
  // 3b. Our own payment is saved, but the list cannot be read after it: the
  // form is closed, so nobody can press Record payment again.
  {
    let away = false
    const { context, page, record } = await desk(browser, kind, { fails: () => away })
    await page.goto(HOME)
    await open(page)
    away = true
    await record.click()
    await shows(page, SAVED)
    await page.waitForTimeout(300)
    ok(
      (await count(page, SAVED)) === 1 && !(await record.count()),
      `${name}, saved: the form closes`,
    )
    await context.close()
  }
  // 3c. The payment was saved and its answer lost: never "somebody else's".
  {
    const { context, page, db, record } = await desk(browser, kind, { answer: 'lost' })
    await page.goto(HOME)
    await open(page)
    db.row = { ...db.row, payment_id: 8 }
    await record.click()
    await shows(page, OURS)
    ok((await count(page, OURS)) === 1 && !(await count(page, PAID)), `${name}, answer lost: said`)
    await context.close()
  }
  // 4. The form was closed first: nobody is waiting, so nothing is said.
  {
    const { context, page, db } = await desk(browser, kind)
    await page.goto(HOME)
    await open(page)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    db.row = { ...db.row, payment_id: 9 }
    await page.clock.runFor(31000)
    await page.waitForTimeout(300)
    ok(!(await count(page, PAID)), `${name}, form closed first: no message`)
    await context.close()
  }
  // 5. The list cannot be read: the form and the line stay, never "nothing waiting".
  {
    let away = false
    const { context, page } = await desk(browser, kind, { fails: () => away })
    await page.goto(HOME)
    await open(page)
    away = true
    await page.clock.runFor(31000)
    await page.waitForTimeout(300)
    ok(
      (await count(page, /^Record payment/)) === 1 && !(await count(page, kind.empty)),
      `${name}, list cannot be read: the open payment stays`,
    )
    await context.close()
  }
}

// 6. The first read of Bills to pay fails: it is there seconds later, not 30.
async function checkRetry(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signIn(context, { role: 'front_desk', roomId: 1 })
  const page = await context.newPage()
  // SLOW=6 slows the processor 6 times, to be a busy computer.
  const processor = await context.newCDPSession(page)
  await processor.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) || 1 })
  await page.clock.install()
  let away = true
  const bill = {
    id: 21,
    patient_id: 1,
    note: null,
    status: 'awaiting_payment',
    created_at: new Date().toISOString(),
    created_by: 'x',
    admission_id: null,
    discount: 0,
    patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
    maker: { full_name: 'Dr Emeka Obi' },
    lines: [{ id: 1, kind: 'medicines_given', item: 'Medicines given', amount: 45000 }],
  }
  await mockSupabase(page, { 'rest/v1/bills': [bill] })
  let reads = 0
  await page.route(/rest\/v1\/bills\?/, (route) => {
    reads++
    return away ? refuse(route) : route.fallback()
  })
  // Every read asked for has come and been answered: half a second with no new
  // one. On a busy computer a fixed wait ended before the first read.
  const settled = async () => {
    for (let quiet = 0, seen = reads; quiet < 5 || reads === 0;) {
      await page.waitForTimeout(100)
      quiet = reads === seen ? quiet + 1 : 0
      seen = reads
    }
  }
  await page.goto(HOME)
  await page.clock.runFor(1000)
  await settled()
  const missing = (await count(page, 'Bills to pay')) === 0 && reads > 0
  away = false
  await page.clock.runFor(4000)
  await shows(page, 'Bills to pay')
  ok(
    missing && (await count(page, 'Bills to pay')) === 1,
    'a failed first read is tried again in 3 s',
  )
  // Not readable for a long time: it does not keep asking quickly.
  away = true
  await page.clock.runFor(31000)
  await settled()
  reads = 0
  for (let second = 0; second < 120; second += 3) {
    await page.clock.runFor(3000)
    await page.waitForTimeout(20)
  }
  // The card's own 8, and one each 30 seconds for the red counter, which
  // counts bills too since request 365.
  ok(reads <= 12, `not readable for 2 minutes: ${reads} tries`)
  await context.close()
}

;(async () => {
  const browser = await chromium.launch()
  await Promise.all([
    checkKind(browser, 'lab'),
    checkKind(browser, 'pharmacy'),
    checkRetry(browser),
  ])
  await browser.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
