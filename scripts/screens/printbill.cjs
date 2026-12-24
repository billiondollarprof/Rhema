/*
 * scripts/screens/printbill.cjs: what comes out when a bill is printed.
 * Why: requests 355 and 356. The director, through Anthony, 2026-12-22, wants
 * the bill printed as the preview shows it, by the doctor and the Front Desk,
 * and no medicine or test named. The other checks look at screens; the paper
 * is never on a screen. Found with it: a blank second page.
 * How: presses Print bill as each person and reads the paper it makes.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
const ok = (c, w) => {
  console.log((c ? 'ok    ' : 'WRONG ') + w)
  if (!c) process.exitCode = 1
}
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString()
const st = (o) => ({
  admitted: true,
  admission_id: 1,
  admitted_at: ago(30),
  medicines: [
    { id: 7, medicine: 'Ceftriaxone 1 g injection', doses: 6, dose_price: 2500, amount: 15000 },
  ],
  prescriptions: [],
  labs: [{ id: 4, at: ago(20), paid: false, tests: 'Widal', amount: 3000 }],
  bills: [],
  billed: 0,
  deposits: 10000,
  paid: 10000,
  balance: -10000,
  ...o,
})
const bill = (o) => ({
  id: 21,
  patient_id: 1,
  note: null,
  status: 'awaiting_payment',
  created_at: ago(1),
  created_by: 'x',
  admission_id: 1,
  discount: 0,
  patient: { full_name: 'Adaeze Okafor', patient_number: 'RMC-000001' },
  maker: { full_name: 'Dr Emeka Obi' },
  lines: [
    { id: 1, kind: 'medicines_given', item: 'Medicines given', amount: 15000 },
    { id: 2, kind: 'lab_tests', item: 'Laboratory tests', amount: 3000 },
  ],
  ...o,
})
const sq = (t) => t.replace(/\s+/g, ' ')
;(async () => {
  const b = await chromium.launch()
  const run = async (name, who, url, wait, extra, act) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    await signIn(c, who)
    const p = await c.newPage()
    p.on('pageerror', (e) => ok(false, name + ' ' + e.message))
    await p.addInitScript(() => {
      window.printed = 0
      window.print = () => {
        window.printed++
      }
    })
    await mockSupabase(p, {
      'rest/v1/patients': (r) =>
        (r.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
      ...extra,
    })
    await p.goto('http://127.0.0.1:3100' + url)
    await p.getByText(wait).first().waitFor()
    if (act) await act(p)
    await p.getByRole('button', { name: 'Print bill' }).first().click()
    await p.waitForTimeout(500)
    const n = await p.evaluate(() => window.printed)
    const text = n ? sq(await p.locator('.bill-sheet').first().textContent()) : ''
    // The real paper: one page, never a blank second one.
    if (n) {
      const paper = await p.pdf({ format: 'A4' })
      const pages = (paper.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
      ok(pages === 1, `${name}: prints on one page (${pages})`)
    }
    const alert = await p.getByRole('alert').allTextContents()
    await c.close()
    return { n, text, alert }
  }
  const doc = { role: 'doctor', roomId: 2, medical: true },
    fd = { role: 'front_desk', roomId: 1 }
  let r = await run(
    'doctor-preview',
    doc,
    '/bills/add/?p=1',
    'Medicines given',
    {
      'rpc/bill_statement': st(),
      'rest/v1/lab_requests': [{ id: 4, tests: ['Widal'], prices: { Widal: 3000 } }],
    },
    async (p) => {
      await p.getByRole('button', { name: 'Preview' }).click()
      await p.getByText('Bill preview').waitFor()
    },
  )
  ok(
    r.n === 1 &&
      /Medicines given₦15,000/.test(r.text) &&
      /Laboratory tests₦3,000/.test(r.text) &&
      /Total₦18,000/.test(r.text) &&
      /Paid since admission₦10,000/.test(r.text) &&
      /Balance₦8,000/.test(r.text),
    'doctor, preview: ' + r.text,
  )
  ok(!/Ceftriaxone|Widal/.test(r.text), 'no medicine or test named')
  ok(/Patient numberRMC-000001/.test(r.text), 'the patient number is on it (request 365)')
  const billed = st({ billed: 18000, balance: 8000, medicines: [], labs: [] })
  for (const [w, url] of [
    ['fd-home', '/'],
    ['fd-patient', '/patients/?p=1'],
  ]) {
    r = await run(w, fd, url, 'Not paid yet', {
      'rest/v1/bills': [bill()],
      'rpc/bill_statement': billed,
    })
    ok(
      r.n === 1 &&
        /Total₦18,000/.test(r.text) &&
        /Balance₦8,000/.test(r.text) &&
        !/Other bills/.test(r.text),
      w + ': ' + r.text,
    )
  }
  r = await run('fd-discount', fd, '/', 'Not paid yet', {
    'rest/v1/bills': [bill({ discount: 1800 })],
    'rpc/bill_statement': st({ billed: 21200, balance: 11200 }),
  })
  ok(
    /To pay₦16,200/.test(r.text) &&
      /Other bills in this stay₦5,000/.test(r.text) &&
      /Balance₦11,200/.test(r.text),
    'discount and another bill: ' + r.text,
  )
  r = await run('fd-outpatient', fd, '/', 'Not paid yet', {
    'rest/v1/bills': [bill({ admission_id: null })],
  })
  ok(r.n === 1 && !/Balance|admission/.test(r.text), 'outpatient: no stay lines')
  r = await run('fd-broken', fd, '/', 'Not paid yet', {
    'rest/v1/bills': [bill()],
    'rpc/bill_statement': null,
  })
  ok(r.n === 0 && r.alert.length > 0, 'stay cannot be read: nothing prints, it says so ' + r.alert)
  r = await run(
    'nurse',
    { role: 'nurse', roomId: 6, medical: true },
    '/patients/?p=1',
    'Not paid yet',
    { 'rest/v1/bills': [bill()], 'rpc/bill_statement': null },
  )
  ok(r.n === 1 && !/Balance/.test(r.text), 'nurse: the lines and total, no balance')
  // Two bills printed one after the other: the second paper carries nothing of
  // the first patient (found by the review before the go-live, 2026-12-23).
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(c, fd)
    const p = await c.newPage()
    // A phone that never says the printing ended: the worst case.
    await p.addInitScript(() => (window.print = () => {}))
    const second = bill({
      id: 22,
      patient: { full_name: 'Musa Bello', patient_number: 'RMC-000002' },
      admission_id: null,
    })
    await mockSupabase(p, { 'rest/v1/bills': [bill({ admission_id: null }), second] })
    await p.goto('http://127.0.0.1:3100/')
    await p.getByText('Not paid yet').first().waitFor()
    for (const at of [0, 1]) {
      await p.getByRole('button', { name: 'Print bill' }).nth(at).click()
      await p.waitForTimeout(400)
    }
    const papers = await p.locator('.bill-sheet').allTextContents()
    ok(
      papers.length === 1 && /Musa Bello/.test(papers[0]) && !/Adaeze/.test(papers[0]),
      `second bill printed alone (${papers.length} paper)`,
    )
    // An iPhone says "afterprint" while its print window is still open. The
    // paper must still be there, or a blank page comes out (request 364).
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    await p.waitForTimeout(200)
    const still = await p.evaluate(() => {
      const logo = document.querySelector('.bill-sheet img')
      return document.body.classList.contains('printing-bill') && Boolean(logo?.naturalWidth)
    })
    ok(still, 'afterprint said early, as an iPhone does: the paper and its logo stay')
    await p.getByRole('heading', { name: /Bills to pay/ }).click()
    await p.waitForTimeout(200)
    ok((await p.locator('.bill-sheet').count()) === 0, 'the next touch takes the paper away')
    // Tapped twice quickly: one paper, one print window.
    await p.evaluate(() => {
      window.prints = 0
      window.print = () => (window.prints += 1)
    })
    await p.getByRole('button', { name: 'Print bill' }).first().dblclick()
    await p.waitForTimeout(500)
    ok(
      (await p.evaluate(() => window.prints)) === 1 &&
        (await p.locator('.bill-sheet').count()) === 1,
      'tapped twice: printed once',
    )
    // Printed, never said it ended, then another screen: nothing stays behind.
    await p.getByRole('button', { name: 'Print bill' }).first().click()
    await p.waitForTimeout(300)
    const during = await p.evaluate(() => document.body.classList.contains('printing-bill'))
    await p.getByRole('link', { name: 'Patients' }).first().click()
    await p.waitForURL('**/patients/**')
    await p.waitForTimeout(500)
    ok(
      during && !(await p.evaluate(() => document.body.classList.contains('printing-bill'))),
      'leaving the page ends the printing',
    )
    await c.close()
  }
  // Another screen is opened while the stay's balance is still being read:
  // nothing prints (found by the second agent, 2026-12-23).
  {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(c, { role: 'front_desk', roomId: 1 })
    const p = await c.newPage()
    await p.addInitScript(() => {
      window.prints = 0
      window.print = () => (window.prints += 1)
    })
    await mockSupabase(p, { 'rest/v1/bills': [bill({})], 'rpc/bill_statement': st({}) })
    let reading = false
    await p.route(/rpc\/bill_statement/, async (route) => {
      reading = true
      await new Promise((later) => setTimeout(later, 1500))
      await route.fallback()
    })
    await p.goto('http://127.0.0.1:3100/')
    await p.getByRole('button', { name: 'Print bill' }).first().click()
    await p.getByRole('link', { name: 'Patients' }).first().click()
    await p.waitForURL('**/patients/**')
    await p.waitForTimeout(2500)
    const left = await p.evaluate(() => [
      window.prints,
      document.body.classList.contains('printing-bill'),
    ])
    ok(reading && left[0] === 0 && !left[1], 'left while the balance was read: nothing prints')
    await c.close()
  }
  await b.close()
})()
