/*
 * scripts/screens/discount.cjs: the discount, by hand, from start to payment.
 * Why: request 356. It is money, so the percentage, the amount to pay, the
 * printed bill and the payment must all agree, also when the discount changes
 * while the Front Desk has Take payment open.
 * The maker does the same on their own bill since request 365 (bills.cjs).
 * How: an admin gives, changes and removes a discount; the Front Desk sees,
 * prints and takes the payment.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
let bad = 0
const ok = (c, w) => {
  console.log((c ? 'ok    ' : 'WRONG ') + w)
  if (!c) bad++
}
const sq = (t) => t.replace(/\s+/g, ' '),
  N = (n) => '₦' + n.toLocaleString('en-NG')
const db = { discount: 0 }
const sent = []
const lines = [
  { id: 1, kind: 'medicines_given', item: 'Medicines given', amount: 30000 },
  { id: 2, kind: 'lab_tests', item: 'Laboratory tests', amount: 15000 },
]
const bill = () => ({
  id: 21,
  patient_id: 1,
  note: null,
  status: 'awaiting_payment',
  created_at: new Date(Date.now() - 36e5).toISOString(),
  created_by: 'x',
  admission_id: null,
  discount: db.discount,
  patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
  maker: { full_name: 'Dr Emeka Obi' },
  lines,
})
;(async () => {
  const b = await chromium.launch()
  const open = async (who, url) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    await signIn(c, who)
    const p = await c.newPage()
    await p.clock.install()
    p.on('pageerror', (e) => ok(false, e.message))
    await p.addInitScript(() => {
      window.print = () => {}
    })
    await mockSupabase(p, {
      'rest/v1/patients': (r) =>
        (r.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
      'rest/v1/bills': (r) => ((r.headers().accept || '').includes('object') ? bill() : [bill()]),
      'rpc/set_bill_discount': (r) => {
        const a = r.postDataJSON()
        if (a.pin !== '4821') return 'wrong_pin'
        sent.push(a)
        db.discount = Number(a.amount)
        return JSON.parse('"saved"')
      },
      'rpc/bill_to_pay': () => 45000 - db.discount,
      'rpc/pay_bill_if_same': (r) => {
        const a = r.postDataJSON()
        // The database compares the amount while it holds the bill.
        if (a.amount_due !== 45000 - db.discount) return 'changed'
        sent.push(a)
        return 'paid'
      },
    })
    await p.goto('http://127.0.0.1:3100' + url)
    await p.getByText('Not paid yet').first().waitFor()
    return p
  }
  const admin = { role: 'admin', admin: true, medical: true },
    fd = { role: 'front_desk', roomId: 1 }
  let p = await open(admin, '/patients/?p=1')
  const box = () => p.getByLabel('Discount (₦)'),
    save = () => p.getByRole('button', { name: 'Save discount' })
  ok(await save().isDisabled(), 'nothing typed: Save is off')
  for (const [t, d, pc] of [
    ['4500', 4500, '10'],
    ['5,000', 5000, '11.1'],
    ['₦ 15000', 15000, '33.3'],
    ['1', 1, '0'],
    ['22500.50', 22500.5, '50'],
    ['44999', 44999, '100'],
  ]) {
    await box().fill(t)
    const s = sq(await p.locator('[class*=discountBox]').textContent())
    console.log(`      ${t} -> ${s.match(/[\d.]+% of [^S]*/)}`)
    ok(
      s.includes(`${pc}% of ₦45,000`) && s.includes('To pay ' + N(45000 - d).split('.')[0]),
      `${t}: ${pc}%`,
    )
  }
  for (const t of ['45000', '50000']) {
    await box().fill(t)
    ok(
      (await save().isDisabled()) &&
        (await p.getByText('must be less than the total').count()) === 1,
      t + ' is refused',
    )
  }
  ok(sent.length === 0, 'nothing saved while typing')
  await box().fill('5000')
  await save().click()
  ok(sent.length === 0, 'nothing sent before the PIN')
  await p.getByRole('dialog').getByLabel('Your PIN, digit 1').fill('4821')
  await p.getByRole('button', { name: 'Remove discount' }).waitFor()
  ok(sent.length === 1 && Number(sent[0].amount) === 5000, 'saved ' + JSON.stringify(sent[0]))
  await p.reload()
  await p.getByText('Not paid yet').first().waitFor()
  ok((await box().inputValue()) === '5000', 'still there after a refresh')
  await p.context().close()
  p = await open(fd, '/')
  let t = sq(await p.locator('#bills').textContent())
  ok(
    /discount ₦5,000 \(11.1%\)/.test(t) && /To pay ₦40,000/.test(t),
    'Front Desk sees: ' + t.slice(0, 190),
  )
  ok((await p.getByText('Save discount').count()) === 0, 'Front Desk cannot give a discount')
  await p.getByRole('button', { name: 'Print bill' }).click()
  await p.waitForTimeout(400)
  t = sq(await p.locator('.bill-sheet').textContent())
  ok(
    /Total₦45,000Discount \(11.1%\)- ₦5,000To pay₦40,000/.test(t),
    'paper: ' + t.slice(t.indexOf('Service')),
  )
  await p.getByRole('button', { name: 'Take payment' }).click()
  await p.waitForTimeout(300)
  t = sq(await p.locator('#bills').textContent())
  ok(/Record payment · ₦40,000/.test(t), 'payment asks for ₦40,000')
  await p.context().close()
  p = await open(admin, '/patients/?p=1')
  await p.getByRole('button', { name: 'Remove discount' }).click()
  await p.getByRole('dialog').getByLabel('Your PIN, digit 1').fill('4821')
  await p.waitForTimeout(500)
  ok(db.discount === 0 && (await box().inputValue()) === '', 'Remove puts it back to nothing')
  // The discount changes while Take payment is open: the old amounts must not
  // be recorded (found by the review before the go-live, 2026-12-23).
  for (const [before, after, words] of [
    [0, 5000, 'given'],
    [5000, 0, 'removed'],
    [5000, 9000, 'changed'],
  ]) {
    for (const listReloads of [true, false]) {
      db.discount = before
      sent.length = 0
      p = await open(fd, '/')
      await p.getByRole('button', { name: 'Take payment' }).click()
      const pay = p.getByRole('button', { name: /^Record payment/ })
      await pay.waitFor()
      db.discount = after
      if (listReloads) {
        await p.clock.runFor(31000).catch(() => {})
        await p.getByText('The amount to pay changed').waitFor()
      } else {
        await pay.click()
        await p.getByText('The amount to pay changed').first().waitFor()
      }
      ok(
        !sent.some((one) => 'lines' in one || 'mode' in one),
        `discount ${words} while paying, ${listReloads ? 'list reloads' : 'before the list reloads'}: nothing recorded`,
      )
      await p.getByRole('button', { name: 'Take payment' }).click()
      const due = '₦' + (45000 - after).toLocaleString('en-NG')
      await p.getByRole('button', { name: /^Record payment/ }).click()
      await p.waitForTimeout(500)
      const paid = sent.find((one) => JSON.stringify(one).includes('amount'))
      const sum = paid?.amount_due
      ok(sum === 45000 - after, `opened again: ${due} recorded (${sum})`)
      await p.context().close()
    }
  }
  // A stay with two bills: the OTHER bill gets a discount, or a deposit is
  // taken, while Take payment is open on this one. The balance is new.
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(c, fd)
    p = await c.newPage()
    await p.clock.install()
    let balance = 60000
    const paid = []
    const stay = () => ({
      admitted: true,
      admission_id: 5,
      billed: 65000,
      paid: 65000 - balance,
      balance,
    })
    db.discount = 0
    const row = () => ({ ...bill(), admission_id: 5 })
    await mockSupabase(p, {
      'rest/v1/bills': (r) => ((r.headers().accept || '').includes('object') ? row() : [row()]),
      'rpc/bill_statement': stay,
      'rpc/bill_to_pay': () => balance,
      'rpc/pay_bill_if_same': (r) => {
        if (r.postDataJSON().amount_due !== balance) return 'changed'
        paid.push(r.postDataJSON())
        return 'paid'
      },
    })
    await p.goto('http://127.0.0.1:3100/')
    await p.getByRole('button', { name: 'Take payment' }).click()
    await p.getByRole('button', { name: /^Record payment/ }).waitFor()
    balance = 55000
    await p.getByRole('button', { name: /^Record payment/ }).click()
    await p.getByText('The amount to pay changed').waitFor()
    ok(paid.length === 0, 'a stay: the balance changed while paying, nothing recorded')
    ok((await p.getByText('Payment saved').count()) === 0, 'and it does not say saved')
    await p.getByRole('button', { name: 'Take payment' }).click()
    await p.getByRole('button', { name: /^Record payment/ }).click()
    await p.waitForTimeout(500)
    ok(
      paid.length === 1 && paid[0].lines[0].amount === 55000,
      'opened again: ' + JSON.stringify(paid),
    )
    await c.close()
  }
  // Two desks, one bill: the second is told it was already paid, and is never
  // offered "Payment saved" (found 2026-12-23).
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(c, fd)
    p = await c.newPage()
    db.discount = 0
    let paidElsewhere = false
    await mockSupabase(p, {
      'rest/v1/bills': (r) =>
        (r.headers().accept || '').includes('object') ? bill() : paidElsewhere ? [] : [bill()],
      'rpc/bill_to_pay': 45000,
      'rpc/pay_bill_if_same': () => {
        paidElsewhere = true
        return JSON.parse('"already_paid"')
      },
    })
    await p.goto('http://127.0.0.1:3100/')
    await p.getByRole('button', { name: 'Take payment' }).click()
    await p.getByRole('button', { name: /^Record payment/ }).click()
    await p.getByText('This was already paid').waitFor()
    await p.waitForTimeout(500)
    ok(
      (await p.getByText('This was already paid').count()) === 1,
      'the second desk is told, after the bill left the list',
    )
    ok((await p.getByText('Payment saved').count()) === 0, 'and never "Payment saved"')
    await c.close()
  }
  // The database is the last to check: it says "changed" and nothing is saved.
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(c, fd)
    p = await c.newPage()
    db.discount = 1000
    let asked = null
    await mockSupabase(p, {
      'rest/v1/bills': (r) => ((r.headers().accept || '').includes('object') ? bill() : [bill()]),
      'rpc/bill_to_pay': 44000,
      'rpc/pay_bill_if_same': (r) => {
        asked = r.postDataJSON()
        return JSON.parse('"changed"')
      },
    })
    await p.goto('http://127.0.0.1:3100/')
    await p.getByRole('button', { name: 'Take payment' }).click()
    await p.getByRole('button', { name: /^Record payment/ }).click()
    await p.getByText('The amount to pay changed').first().waitFor()
    const total = bill().lines.reduce((sum, line) => sum + line.amount, 0)
    ok(asked.amount_due === total - 1000, 'the amount sent is the bill less its discount')
    ok((await p.getByText('Payment saved').count()) === 0, 'changed: never "Payment saved"')
    await c.close()
  }
  await b.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
