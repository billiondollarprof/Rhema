/*
 * scripts/screens/freshness.cjs: a new version goes live while the app is open.
 * Why: a reload must bring the new version and must never lose work. A first
 * version of the desk reload would have lost picked readings (found by the
 * second agent, 2026-12-23).
 * How: /version.json answers with a newer build; the clock is moved on; the
 * page carries a mark that only a reload removes.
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
async function open(browser, url, who = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await signIn(context, { role: 'nurse', roomId: 6, medical: true, ...who })
  const page = await context.newPage()
  await page.clock.install()
  await mockSupabase(page, {})
  await page.route('**/version.json', (route) => route.fulfill({ json: { build: 'newer' } }))
  await page.goto('http://127.0.0.1:3100' + url)
  await page.waitForTimeout(1500)
  await page.evaluate(() => (window.sameLoad = true))
  return { context, page, same: () => page.evaluate(() => window.sameLoad === true) }
}
const back = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

;(async () => {
  const browser = await chromium.launch()
  // 1. An open screen left alone for 12 minutes is never reloaded.
  {
    const { context, page, same } = await open(browser, '/patients/?p=1')
    await page.clock.runFor(12 * 60_000)
    await page.waitForTimeout(500)
    ok(await same(), 'a screen left alone 12 minutes: not reloaded')
    await context.close()
  }
  // 2. Coming back to the app: reloads, unless something was pressed.
  {
    const { context, page, same } = await open(browser, '/patients/?p=1')
    await back(page)
    await page.waitForTimeout(1500)
    ok(!(await same()), 'coming back, nothing touched: the new version')
    await context.close()
  }
  {
    const { context, page, same } = await open(browser, '/patients/?p=1')
    await page.locator('main button:visible').first().click()
    await page.keyboard.press('Escape')
    await back(page)
    await page.waitForTimeout(1500)
    ok(await same(), 'coming back after a pick: nothing lost')
    await context.close()
  }
  // 3. The lock screen reloads itself, and stays locked.
  {
    const { context, page, same } = await open(browser, '/lock/', { locked: true })
    ok(page.url().endsWith('/lock/'), 'on the lock screen')
    await page.clock.runFor(12 * 60_000)
    await page.waitForTimeout(1500)
    ok(!(await same()), 'the lock screen left alone: the new version')
    ok(page.url().endsWith('/lock/'), 'and still locked')
    await context.close()
  }
  // 4. The lock screen with the internet gone: it stays as it is.
  {
    const { context, page, same } = await open(browser, '/lock/', { locked: true })
    // The newer version is learned at 10 minutes. A key at 8 keeps the desk
    // from being "alone" then; the internet goes before it is.
    await page.clock.runFor(8 * 60_000)
    await page.keyboard.press('Shift')
    await page.clock.runFor(2 * 60_000 + 5000)
    await page.waitForTimeout(500)
    await page.unroute('**/version.json')
    await page.route('**/version.json', (route) => route.abort())
    await page.clock.runFor(6 * 60_000)
    await page.waitForTimeout(800)
    ok(await same(), 'the lock screen with no internet: not reloaded')
    await context.close()
  }
  await browser.close()
  console.log(bad ? bad + ' WRONG' : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
