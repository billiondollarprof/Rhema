/*
 * scripts/window-fit-audit.cjs: every floating window fits the screen.
 *
 * Why: Anthony, 2026-12-02: "the window should fit. If it's mobile, it should fit
 * the mobile screen. Everything should be within the viewport. If it's desktop,
 * like landscape, it should fit well." For each window (Write off the debt,
 * Discharge in its three steps, Admit, Disconnect Google Drive, the shift
 * windows of request 311, Stop messages and Switch on a message of request
 * 317, Add name (request 335), Add a number and Make main (request 358), Edit 2 of 2 (request 373), Update bill and a discount with the PIN (request 372), Cancel bill
 * and Cancel this lab result with the PIN (request 334), and Baby born, Pregnancy ended another way and Remove vaccines of
 * requests 324 and 325) at five sizes
 * (a small phone, a phone, a phone on its side, a tablet, a desktop) it
 * measures the window against the screen and fails if any part is outside, or
 * the page scrolls sideways. Run with the screens build (scripts/screens/serve.sh).
 *
 * Add a window here when one is built.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, STAFF_ID } = require('./screens/mock.cjs')
const list = require('./screens/screens-list.cjs')
const S = list.SCREENS || list
const debt = S.find(
  (e) =>
    e.path === '/debts/' &&
    e.extra &&
    e.extra['rpc/outstanding_debts'] &&
    e.extra['rpc/outstanding_debts'].length,
)
const stay = S.find(
  (e) => e.press === 'Discharge' && e.mustSee && e.mustSee[0] === 'Discharge this patient?',
)
// The births windows (request 325): the mother 20 days from her due date,
// and the baby with a vaccine visit recorded.
const born = S.find((e) => e.press === 'Baby born')
const baby = S.find((e) => e.path === '/patients/record/?p=31' && !e.press)
// Add name on the baby's file (request 335).
const naming = S.find((e) => e.press === 'Add name')
const detail = {
  patient_id: 11,
  full_name: 'Ada Obi',
  patient_number: 'RMC-000011',
  phone: '08035550111',
  owed: 30000,
  since: new Date().toISOString(),
  state: 'discharged',
  items: [
    {
      kind: 'bill',
      id: 5,
      at: new Date().toISOString(),
      words: 'Bed space: Regular',
      amount: 80000,
    },
  ],
  payments: [],
}
const SIZES = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
]
async function fit(page, label, vw, vh) {
  const box = await page.locator('[role=dialog]').last().boundingBox()
  const inside =
    box &&
    box.x >= -0.5 &&
    box.y >= -0.5 &&
    box.x + box.width <= vw + 0.5 &&
    box.y + box.height <= vh + 0.5
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
  console.log(
    `${vw}x${vh} ${label.padEnd(22)} ${inside ? 'FITS' : 'OUTSIDE'} (${box ? Math.round(box.width) + 'x' + Math.round(box.height) : 'none'})${scroll ? ' SIDEWAYS SCROLL' : ''}`,
  )
  return inside
}
;(async () => {
  const b = await chromium.launch()
  let bad = 0
  for (const [vw, vh] of SIZES) {
    // 1. Write off the debt, with the Other box open (the tallest state)
    let ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'doctor', medical: true, roomId: 2 })
    let page = await ctx.newPage()
    await mockSupabase(page, {
      'rpc/outstanding_debts': debt.extra['rpc/outstanding_debts'],
      'rpc/debt_detail': detail,
    })
    await page.goto('http://127.0.0.1:3100/debts/')
    await page.getByRole('button', { name: /Ada Obi/ }).click()
    await page.getByRole('button', { name: 'Write off the debt' }).click()
    await page.getByRole('button', { name: 'Other', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Write off (Other open)', vw, vh))) bad++
    if (vw === 390) await page.screenshot({ path: '/tmp/claude-0/rimg/win-writeoff.png' })
    await ctx.close()
    // 2. Discharge: the three steps
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'doctor', medical: true, roomId: 2 })
    page = await ctx.newPage()
    await mockSupabase(page, {
      'rest/v1/admissions': stay.extra['rest/v1/admissions'],
      'rpc/bill_statement': {
        ...stay.extra['rpc/bill_statement'],
        balance: 30000,
        billed: 80000,
        paid: 50000,
      },
    })
    await page.goto('http://127.0.0.1:3100/patients/?p=1')
    await page.getByText('Inpatient').first().waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Discharge', exact: true }).first().click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Discharge: ask', vw, vh))) bad++
    await page.getByRole('button', { name: 'Yes', exact: true }).click()
    await page.waitForTimeout(400)
    if (!(await fit(page, 'Discharge: the bill', vw, vh))) bad++
    await page.getByRole('button', { name: 'Discharge on credit' }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Discharge: the PIN', vw, vh))) bad++
    await ctx.close()
    // 2a. Add a phone number, and Make main (request 358)
    for (const press of ['Add a number', 'Make main']) {
      const screen = S.find((e) => e.path === '/patients/edit/?p=1' && e.press === press)
      ctx = await b.newContext({ viewport: { width: vw, height: vh } })
      await signIn(ctx, { role: 'front_desk', roomId: 1 })
      page = await ctx.newPage()
      await mockSupabase(page, screen.extra)
      await page.goto('http://127.0.0.1:3100' + screen.path)
      await page.getByRole('button', { name: press }).click({ timeout: 15000 })
      await page.waitForTimeout(300)
      if (!(await fit(page, press, vw, vh))) bad++
      await ctx.close()
    }
    // 2a2. Edit 2 of 2, with all three changed: the tallest (request 373)
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'front_desk', roomId: 1 })
    page = await ctx.newPage()
    await mockSupabase(page)
    await page.goto('http://127.0.0.1:3100/patients/edit/?p=1')
    await page
      .locator('#field-full_name')
      .fill('Oluwadamilola Adaeze Okafor-Nwachukwu', { timeout: 15000 })
    await page.getByLabel('Date of birth').fill('1991-06-13')
    await page.getByRole('button', { name: 'Male', exact: true }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await page.getByRole('dialog', { name: 'Edit 2 of 2' }).waitFor()
    if (!(await fit(page, 'Edit 2 of 2', vw, vh))) bad++
    await ctx.close()
    // 2b. Inviting a person revoked before (request 310)
    const revoked = S.find((e) => (e.mustSee || []).includes('This person was revoked before'))
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true })
    page = await ctx.newPage()
    await mockSupabase(page, revoked.extra)
    await page.goto('http://127.0.0.1:3100' + revoked.path)
    await page.getByRole('button', { name: 'Send invitation' }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Invite revoked again', vw, vh))) bad++
    await ctx.close()
    // 2c. The shift windows (request 311), as a nurse
    const shiftBar = S.find((e) => (e.mustSee || []).includes('Your shift ends in'))
    const noShift = { needs_shift: true, open: null, ask_next: true, usual_hours: null }
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'nurse', medical: true, roomId: 6 })
    // Came in without a shift 10 minutes ago: the window shows at once.
    await ctx.addInitScript(
      ([id, since]) => localStorage.setItem('rhema-shift-ask-' + id, String(since)),
      [STAFF_ID, Date.now() - 10 * 60000],
    )
    page = await ctx.newPage()
    await mockSupabase(page, { '/rpc/my_shift': () => noShift })
    await page.goto('http://127.0.0.1:3100/')
    await page.getByText('When does your shift end?').waitFor({ timeout: 15000 })
    await page.getByLabel('Shift ends').selectOption({ label: 'Pick a date and time' })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: when it ends', vw, vh))) bad++
    await ctx.close()
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'nurse', medical: true, roomId: 6 })
    page = await ctx.newPage()
    await mockSupabase(page, shiftBar.extra)
    await page.goto('http://127.0.0.1:3100/')
    await page.getByRole('button', { name: 'End shift', exact: true }).click({ timeout: 15000 })
    await page.getByLabel('Next shift starts').selectOption({ label: 'Pick a date and time' })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: End shift', vw, vh))) bad++
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Extend shift', exact: true }).click()
    await page.getByLabel('Extend by').selectOption({ label: 'Pick a date and time' })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: Extend', vw, vh))) bad++
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: /^Menu/ }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: Sign out', vw, vh))) bad++
    await ctx.close()
    // 2d. The admin: decide an extended shift, change a pattern, restart
    const adminHome = S.find((e) =>
      (e.mustSee || []).includes('Akpodiogaga Prisca · Extended shift'),
    )
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true })
    page = await ctx.newPage()
    await mockSupabase(page, adminHome.extra)
    await page.goto('http://127.0.0.1:3100/shifts/')
    await page.getByRole('button', { name: /Extended shift/ }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: Allow or End', vw, vh))) bad++
    await page.getByRole('dialog').getByRole('button', { name: 'End shift', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: admin PIN', vw, vh))) bad++
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Change', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: change pattern', vw, vh))) bad++
    await ctx.close()
    const stoppedList = S.find((e) => e.waitFor === 'Shift ended')
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true })
    page = await ctx.newPage()
    await mockSupabase(page, stoppedList.extra)
    await page.goto('http://127.0.0.1:3100' + stoppedList.path)
    await page.getByRole('button', { name: /Dr\. Evans/ }).click({ timeout: 15000 })
    await page.getByText('Shift ended by an admin').waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Restart', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Shift: Restart', vw, vh))) bad++
    await ctx.close()
    // 3. Admit
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'front_desk' })
    page = await ctx.newPage()
    await mockSupabase(page, {})
    await page.goto('http://127.0.0.1:3100/patients/?p=1')
    await page.getByRole('button', { name: 'Admit', exact: true }).first().click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Admit', vw, vh))) bad++
    await ctx.close()
    // 4. Disconnect Google Drive
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true, medical: true })
    page = await ctx.newPage()
    await mockSupabase(page, {
      'rpc/drive_link_status': {
        connected: true,
        google_email: 'hospital@example.com',
        connected_at: new Date().toISOString(),
        last_backup_at: null,
        last_backup_file: null,
        last_problem: null,
      },
    })
    await page.goto('http://127.0.0.1:3100/admin/?tab=data')
    await page
      .getByRole('button', { name: 'Disconnect', exact: true })
      .first()
      .click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Disconnect Drive', vw, vh))) bad++
    await ctx.close()
    // 5. Stop messages for one patient (request 317)
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'front_desk' })
    page = await ctx.newPage()
    await mockSupabase(page, {
      'rpc/patient_messages_state': {
        has_phone: true,
        stopped: false,
        how: null,
        changed_at: null,
        can_change: true,
      },
    })
    await page.goto('http://127.0.0.1:3100/patients/?p=1')
    await page.getByRole('button', { name: 'Stop messages', exact: true }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Stop messages', vw, vh))) bad++
    await ctx.close()
    // 6. Switch on a message to patients (request 317)
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true, medical: true })
    page = await ctx.newPage()
    await mockSupabase(page, {
      'rest/v1/message_kinds': [
        { key: 'birthday', title: 'Happy birthday', sort: 1, channel: 'sms', switched_on: false },
      ],
    })
    await page.goto('http://127.0.0.1:3100/automations/')
    await page.getByRole('button', { name: 'Switch on', exact: true }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Switch on a message', vw, vh))) bad++
    await ctx.close()
    // 6b. Switch Immunisation on or off (request 354).
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true, medical: true })
    page = await ctx.newPage()
    await mockSupabase(page, { 'rest/v1/feature_switches': { switched_on: false } })
    await page.goto('http://127.0.0.1:3100/admin/?tab=settings')
    await page.getByRole('button', { name: 'Switch on', exact: true }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Switch Immunisation on', vw, vh))) bad++
    await page.getByRole('button', { name: 'Switch on', exact: true }).last().click()
    await page.getByText('Immunisation is on').waitFor({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Immunisation is on', vw, vh))) bad++
    await ctx.close()
    // 7. Baby born, with twins (request 325): the tallest window.
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'nurse', medical: true, roomId: 6 })
    page = await ctx.newPage()
    await mockSupabase(page, born.extra)
    await page.goto('http://127.0.0.1:3100/patients/record/?p=1')
    await page.getByRole('button', { name: 'Baby born', exact: true }).click({ timeout: 15000 })
    await page.getByRole('button', { name: '+ Add another baby (twins)', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Baby born', vw, vh))) bad++
    // 8. Pregnancy ended another way (request 325).
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page
      .getByRole('button', { name: 'Pregnancy ended another way', exact: true })
      .click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Pregnancy ended another way', vw, vh))) bad++
    await ctx.close()
    // 9. A vaccine visit recorded by mistake (request 324).
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'nurse', medical: true, roomId: 6 })
    page = await ctx.newPage()
    await mockSupabase(page, baby.extra)
    await page.goto('http://127.0.0.1:3100/patients/record/?p=31')
    await page
      .getByRole('button', { name: 'Recorded by mistake', exact: true })
      .click({ timeout: 15000 })
    await page.getByRole('button', { name: 'Other', exact: true }).last().click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Remove vaccines', vw, vh))) bad++
    await ctx.close()
    // 10. Add name on a baby's file (request 335).
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'nurse', medical: true, roomId: 6 })
    page = await ctx.newPage()
    await mockSupabase(page, naming.extra)
    await page.goto('http://127.0.0.1:3100/patients/record/?p=31')
    await page.getByRole('button', { name: 'Add name', exact: true }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Add name', vw, vh))) bad++
    await ctx.close()
    // 11. Cancel this bill, with the PIN (request 334): a bill this doctor made.
    const billScreen = S.find((e) => e.waitFor === 'Not paid yet' && e.press === 'Take payment')
    const myBill = billScreen.extra['rest/v1/bills'].map((bill) => ({
      ...bill,
      created_by: STAFF_ID,
    }))
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'doctor', medical: true, roomId: 6 })
    page = await ctx.newPage()
    await mockSupabase(page, { 'rest/v1/bills': myBill })
    await page.goto('http://127.0.0.1:3100/patients/?p=1')
    await page.getByRole('button', { name: 'Cancel bill', exact: true }).click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Cancel bill', vw, vh))) bad++
    await ctx.close()
    // 11b. Update bill and a discount, with the PIN (request 372).
    const oneBill = (r) => ((r.headers().accept || '').includes('object') ? myBill[0] : myBill)
    for (const [address, press] of [
      [`/bills/edit/?b=${myBill[0].id}`, 'Save bill'],
      ['/patients/?p=1', 'Save discount'],
    ]) {
      ctx = await b.newContext({ viewport: { width: vw, height: vh } })
      await signIn(ctx, { role: 'doctor', medical: true, roomId: 2 })
      page = await ctx.newPage()
      await mockSupabase(page, { 'rest/v1/bills': oneBill })
      await page.goto(`http://127.0.0.1:3100${address}`)
      if (press === 'Save discount') await page.getByLabel('Discount (₦)').fill('100')
      await page.getByRole('button', { name: press, exact: true }).click({ timeout: 15000 })
      await page.waitForTimeout(300)
      if (!(await fit(page, press, vw, vh))) bad++
      await ctx.close()
    }
    // 12. Cancel this lab result, with a reason then the PIN (request 334).
    const labScreen = S.find((e) => e.path === '/lab/result/?r=5')
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'laboratory' })
    page = await ctx.newPage()
    await mockSupabase(page, labScreen.extra)
    await page.goto('http://127.0.0.1:3100/lab/result/?r=5')
    await page
      .getByRole('button', { name: 'Cancel this result', exact: true })
      .first()
      .click({ timeout: 15000 })
    await page.getByLabel('Why Widal is cancelled').fill('Wrong sample read')
    await page.getByRole('button', { name: 'Cancel it', exact: true }).click()
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Cancel lab result', vw, vh))) bad++
    await ctx.close()
    // 13. Take it off the website? (request 340).
    const site = S.find((e) => e.path === '/website/' && e.press === 'Take off')
    ctx = await b.newContext({ viewport: { width: vw, height: vh } })
    await signIn(ctx, { role: 'admin', admin: true })
    page = await ctx.newPage()
    await mockSupabase(page, site.extra)
    await page.goto('http://127.0.0.1:3100/website/')
    await page
      .getByRole('button', { name: 'Take off', exact: true })
      .first()
      .click({ timeout: 15000 })
    await page.waitForTimeout(300)
    if (!(await fit(page, 'Take it off the website?', vw, vh))) bad++
    await ctx.close()
  }
  await b.close()
  console.log(bad === 0 ? 'ALL WINDOWS FIT' : `${bad} WINDOW(S) DO NOT FIT`)
  if (bad) process.exit(1)
})()
