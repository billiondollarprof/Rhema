/*
 * scripts/screens/twodesks.cjs: one bill, two desks.
 * Why: a payment taken at another desk must always be said. Before, a stay's
 * bill left the second desk's screen without a word, with the cash in hand
 * (found by the second agent, 2026-12-23).
 * How: the Front Desk has Take payment open; the bill is paid, cancelled or
 * changed elsewhere; the words on the screen are checked.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase } = require('./mock.cjs')
let bad = 0
const ok = (right, words) => {
  console.log((right ? 'ok    ' : 'WRONG ') + words)
  if (!right) bad++
}
const PAID = 'This was already paid'
const SAVED = 'Payment saved'

// One Front Desk with one bill of 45,000 on Home, Take payment open.
async function desk(browser, { stay = false, more = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signIn(context, { role: 'front_desk', roomId: 1 })
  const page = await context.newPage()
  await page.clock.install()
  const db = { status: 'awaiting_payment', balance: 45000, calls: [] }
  const row = () => ({
    id: 21,
    patient_id: 1,
    note: null,
    status: db.status,
    created_at: new Date(Date.now() - 36e5).toISOString(),
    created_by: 'x',
    admission_id: stay ? 5 : null,
    discount: 0,
    patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
    maker: { full_name: 'Dr Emeka Obi' },
    lines: [{ id: 1, kind: 'medicines_given', item: 'Medicines given', amount: 45000 }],
  })
  await mockSupabase(page, {
    'rest/v1/bills': (r) => {
      if (r.url().includes('id=eq.21')) return [row()]
      return db.status === 'awaiting_payment' ? [row()] : []
    },
    'rpc/bill_statement': () => ({
      admitted: true,
      admission_id: 5,
      billed: 45000,
      paid: 45000 - db.balance,
      balance: db.balance,
    }),
    ...more,
  })
  page.on('request', (r) => {
    if (/rpc\/pay_bill/.test(r.url())) db.calls.push(r.url().split('/').pop())
  })
  await page.goto('http://127.0.0.1:3100/')
  await page.getByRole('button', { name: 'Take payment' }).click()
  await page.getByRole('button', { name: /^Record payment/ }).waitFor()
  return { context, page, db, record: page.getByRole('button', { name: /^Record payment/ }) }
}
// Case 3's made up database, changed by its own payment.
let db0 = null
const count = (page, words) => page.getByText(words).count()

;(async () => {
  const browser = await chromium.launch()

  // 1. A stay's bill, paid elsewhere, then Record payment here.
  {
    const { context, page, db, record } = await desk(browser, { stay: true })
    db.status = 'paid'
    db.balance = 0
    await record.click()
    await page
      .getByText(PAID)
      .waitFor({ timeout: 5000 })
      .catch(() => {})
    ok((await count(page, PAID)) === 1, "a stay's bill paid elsewhere: said, once")
    ok(db.calls.length === 0 && !(await count(page, SAVED)), 'nothing recorded, never "saved"')
    await context.close()
  }

  // 2. The list loads again by itself and the bill is gone.
  for (const [status, words] of [
    ['paid', PAID],
    ['voided', 'The doctor cancelled this bill'],
  ]) {
    for (const stay of [false, true]) {
      const { context, page, db } = await desk(browser, { stay })
      db.status = status
      await page.clock.runFor(31000)
      await page
        .getByText(words)
        .waitFor({ timeout: 5000 })
        .catch(() => {})
      ok((await count(page, words)) === 1, `${status} elsewhere, ${stay ? 'stay' : 'visit'}: said`)
      await context.close()
    }
  }

  // 3. This desk's own payment is never called "already paid".
  {
    const { context, page, db, record } = await desk(browser, {
      more: {
        'rpc/pay_bill_if_same': () => {
          db0.status = 'paid'
          return JSON.parse('"paid"')
        },
      },
    }).then((made) => {
      db0 = made.db
      return made
    })
    await record.click()
    await page.getByText(SAVED).waitFor()
    await page.clock.runFor(31000)
    ok(!(await count(page, PAID)) && (await count(page, SAVED)) === 1, 'our own payment: saved')
    ok(db.calls.join() === 'pay_bill_if_same', 'one payment sent')
    await context.close()
  }

  // 4. Cancelled the form, then paid elsewhere: nobody is waiting, so quiet.
  {
    const { context, page, db } = await desk(browser)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    db.status = 'paid'
    await page.clock.runFor(31000)
    await page.waitForTimeout(500)
    ok(!(await count(page, PAID)), 'form closed first: no message')
    await context.close()
  }

  // 5. The app is live a minute before its database change.
  {
    const { context, page, db, record } = await desk(browser, {
      more: { 'rpc/pay_bill': () => JSON.parse('"paid"') },
    })
    await page.route(/rpc\/pay_bill_if_same/, (route) =>
      route.fulfill({
        status: 404,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify({ code: 'PGRST202', message: 'not found', details: '', hint: '' }),
      }),
    )
    await record.click()
    await page
      .getByText(SAVED)
      .waitFor({ timeout: 5000 })
      .catch(() => {})
    ok((await count(page, SAVED)) === 1, 'before the database change: the payment still saves')
    ok(db.calls.join() === 'pay_bill_if_same,pay_bill', 'by the earlier function, once')
    await context.close()
  }

  // 6. Two forms open, for two patients: each is said, by name, and "Payment
  // saved" for one never stands beside "already paid" for the other.
  for (const way of ['both paid elsewhere', 'one paid here']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(context, { role: 'front_desk', roomId: 1 })
    const page = await context.newPage()
    await page.clock.install()
    const paid = new Set()
    const rows = [
      [21, 'Adaeze Okafor'],
      [22, 'Bola Ade'],
    ].map(([id, name]) => ({
      id,
      patient_id: id,
      note: null,
      status: 'awaiting_payment',
      created_at: new Date(Date.now() - 36e5).toISOString(),
      created_by: 'x',
      admission_id: null,
      discount: 0,
      patient: { full_name: name, patient_number: `RMC-0000${id}` },
      maker: { full_name: 'Dr Emeka Obi' },
      lines: [{ id, kind: 'medicines_given', item: 'Medicines given', amount: 45000 }],
    }))
    await mockSupabase(page, {
      'rest/v1/bills': (r) => {
        const one = /[?&]id=eq\.(\d+)/.exec(r.url())
        if (!one) return rows.filter((row) => !paid.has(row.id))
        const row = rows.find((found) => found.id === Number(one[1]))
        return [{ ...row, status: paid.has(row.id) ? 'paid' : row.status }]
      },
      'rpc/pay_bill_if_same': (r) => {
        paid.add(r.postDataJSON().bill)
        return JSON.parse('"paid"')
      },
    })
    await page.goto('http://127.0.0.1:3100/')
    await page.getByRole('button', { name: 'Take payment' }).nth(1).click()
    await page.getByRole('button', { name: 'Take payment' }).first().click()
    if (way === 'one paid here') {
      await page
        .getByRole('button', { name: /^Record payment/ })
        .first()
        .click()
      await page.getByText(SAVED).waitFor()
      paid.add(22)
    } else {
      paid.add(21)
      paid.add(22)
    }
    await page.clock.runFor(31000)
    await page.waitForTimeout(700)
    ok((await count(page, `Bola Ade: ${PAID}`)) === 1, `${way}: the second patient is said`)
    const first = way === 'one paid here' ? 0 : 1
    ok((await count(page, `Adaeze Okafor: ${PAID}`)) === first, `${way}: the first is right`)
    ok(!(await count(page, SAVED)), `${way}: no "saved" beside it`)
    await context.close()
  }
  await browser.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
