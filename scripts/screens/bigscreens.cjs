/*
 * scripts/screens/bigscreens.cjs: on a screen bigger than a laptop's, the app
 * grows with the screen (web/app/grow.css, request 369).
 *
 * Why: Anthony, 2026-12-26: "things are just in the middle, some of the text
 * are now looking small relative to the screen size." It checks that the page
 * fills the screen, that phones and laptops do not change, that the Refresh
 * button is on the screen, that a drop down opens under its box and leaves the
 * page where it was, that the Menu opens at its button, and that a printed
 * page is not grown.
 *
 * Usage: scripts/screens/serve.sh, then node scripts/screens/bigscreens.cjs
 * Never: point it at the live or testing site. It uses made up data.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
const APP = process.env.APP_URL || 'http://127.0.0.1:3100'

let bad = 0
const check = (right, words) => {
  if (!right) bad++
  console.log(`${right ? 'right' : 'WRONG'}: ${words}`)
}
const grow = (page) =>
  page.evaluate(() => Number(getComputedStyle(document.documentElement).zoom) || 1)

// ===== 1. Each size: how much it grows, and how much of the screen it fills =====
// [width, height, grows by at least, by at most, fills at least]
const SIZES = [
  [390, 844, 1, 1, 0.85],
  [1180, 820, 1, 1, 0.85],
  [1366, 768, 1, 1, 0.85],
  [1536, 730, 1.05, 1.05, 0.85],
  [1920, 950, 1.3, 1.35, 0.85],
  [1920, 1080, 1.35, 1.35, 0.85],
  [2560, 1440, 1.8, 1.8, 0.85],
  [3440, 1440, 2.1, 2.15, 0.7],
  [3840, 2160, 2.7, 2.7, 0.85],
]

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  await signIn(context, { role: 'front_desk', roomId: 1 })
  const page = await context.newPage()
  await mockSupabase(page, {
    'rest/v1/patients': (request) =>
      (request.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
  })
  await page.goto(`${APP}/`)
  await page.getByText('Register patient').first().waitFor()
  for (const [width, height, least, most, fills] of SIZES) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(250)
    const by = await grow(page)
    const used = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('main *')]
        .map((one) => one.getBoundingClientRect())
        .filter((box) => box.width && box.height)
      const left = Math.min(...boxes.map((box) => box.left))
      return (Math.max(...boxes.map((box) => box.right)) - left) / window.innerWidth
    })
    check(
      by >= least && by <= most && used >= fills && used <= 1,
      `${width} by ${height}: grows ${by} times, fills ${Math.round(used * 100)}%`,
    )
    if (width >= 760) {
      const box = await page.getByRole('button', { name: 'Refresh' }).first().boundingBox()
      check(box && box.y + box.height <= height, `${width} by ${height}: Refresh is on the screen`)
    }
  }

  // ===== 2. The Menu opens at its button =====
  await page.setViewportSize({ width: 2560, height: 1440 })
  const button = page.getByRole('button', { name: /menu/i }).first()
  const at = await button.boundingBox()
  await button.click()
  await page.waitForTimeout(400)
  const panel = await page
    .locator('[class*="menuPanel"], [role="menu"], [class*="panel"]')
    .first()
    .boundingBox()
  check(
    panel && Math.abs(panel.x + panel.width - (at.x + at.width)) <= 6 && panel.y >= at.y,
    `the Menu opens under its button (${panel && Math.round(panel.x + panel.width)} and ${Math.round(at.x + at.width)})`,
  )

  // ===== 3. A printed page is not grown =====
  await page.emulateMedia({ media: 'print' })
  check((await grow(page)) === 1, 'a printed page keeps its normal size')
  await context.close()

  // ===== 4. A drop down opens under its box, and the page stays where it was =====
  const desk = await browser.newContext({ viewport: { width: 1920, height: 950 } })
  await signIn(desk, { role: 'doctor', roomId: 2, medical: true })
  const bill = await desk.newPage()
  await mockSupabase(bill, {
    'rest/v1/patients': (request) =>
      (request.headers().accept || '').includes('object') ? PATIENT : [PATIENT],
  })
  await bill.goto(`${APP}/bills/add/?p=1`)
  const choose = bill.locator('#bill-kind-0')
  await choose.waitFor()
  await bill.waitForTimeout(600)
  const before = await choose.boundingBox()
  await choose.click()
  await bill.waitForTimeout(300)
  const list = await bill.getByRole('listbox').first().boundingBox()
  const open = await choose.boundingBox()
  check(
    list &&
      list.y >= open.y + open.height - 4 &&
      list.y - open.y < 220 &&
      Math.abs(list.x - open.x) < 30,
    'the list opens under its box',
  )
  await bill.mouse.click(5, 500)
  await bill.waitForTimeout(400)
  const after = await choose.boundingBox()
  check(
    Math.abs(after.y - before.y) <= 3,
    `closed, the box is back where it was (${Math.round(before.y)}, ${Math.round(after.y)})`,
  )
  // And one near the bottom, where opening it does move the page.
  for (let more = 0; more < 5; more++)
    await bill.getByRole('button', { name: '+ Add another line' }).click()
  const last = bill.locator('[id^="bill-kind-"]').last()
  await last.evaluate((one) => one.scrollIntoView({ block: 'end' }))
  await bill.waitForTimeout(300)
  const low = await last.boundingBox()
  await last.click()
  await bill.waitForTimeout(400)
  const moved = await last.boundingBox()
  await bill.mouse.click(5, 500)
  await bill.waitForTimeout(400)
  const back = await last.boundingBox()
  check(
    moved.y < low.y - 20 && Math.abs(back.y - low.y) <= 3,
    `near the bottom too (${Math.round(low.y)}, open ${Math.round(moved.y)}, ${Math.round(back.y)})`,
  )
  await desk.close()

  // ===== 5. A phone on its side: the whole menu shows, Refresh too (request 371) =====
  for (const [width, height] of [
    [844, 390],
    [780, 360],
  ]) {
    const side = await browser.newContext({ viewport: { width, height } })
    // The admin's menu is the longest.
    await signIn(side, { role: 'admin', admin: true })
    const home = await side.newPage()
    await mockSupabase(home, {})
    await home.goto(`${APP}/`)
    const refresh = home.getByRole('navigation').getByRole('button', { name: 'Refresh' })
    await refresh.waitFor()
    const button = await refresh.boundingBox()
    const items = await home.getByRole('navigation').getByRole('link').all()
    const last = await items.at(-1).boundingBox()
    check(
      button.y + button.height <= height && last.y + last.height <= button.y && last.height >= 44,
      `${width} x ${height}: the menu and Refresh are whole (ends at ${Math.round(button.y + button.height)})`,
    )
    await side.close()
  }
  await browser.close()
  console.log(bad ? `${bad} WRONG` : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
