/*
 * scripts/screens/payroles.cjs: who sees "Take payment" (request 353).
 * Why: Anthony, 2026-12-22: only the Front Desk and the Admin role take
 * payment. Signs in as each role, with admin access on, on a prescription
 * that awaits payment, and checks the button is there only for those two.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase } = require('./mock.cjs')
const SCREENS = require('./screens-list.cjs').SCREENS
const base = SCREENS.find(
  (s) => s.press === 'Take payment' && s.mustSee && s.mustSee[0] === "Doctor's price",
)
const cases = [
  { role: 'front_desk', admin: false, want: true },
  { role: 'admin', admin: true, want: true },
  { role: 'doctor', admin: true, medical: true, want: false },
  { role: 'nurse', admin: true, want: false },
  { role: 'pharmacy', admin: true, want: false },
  { role: 'laboratory', admin: true, want: false },
]
;(async () => {
  const browser = await chromium.launch()
  let bad = 0
  for (const c of cases) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await signIn(context, { role: c.role, admin: c.admin, medical: c.medical, roomId: base.roomId })
    const page = await context.newPage()
    await mockSupabase(page, base.extra)
    await page.goto('http://127.0.0.1:3100' + base.path)
    await page
      .getByText(base.waitFor)
      .first()
      .waitFor({ timeout: 6000 })
      .catch(() => {})
    await page.waitForTimeout(500)
    const n = await page.getByRole('button', { name: 'Take payment', exact: true }).count()
    const got = n > 0
    const ok = got === c.want
    if (!ok) bad++
    console.log(ok ? 'OK ' : 'BAD', c.role, 'admin=' + c.admin, 'Take payment shown:', got)
    await context.close()
  }
  await browser.close()
  process.exit(bad ? 1 : 0)
})()
