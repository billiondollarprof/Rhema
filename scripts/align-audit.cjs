/*
 * scripts/align-audit.cjs: everything lines up, measured on every screen.
 *
 * Why: Anthony, 2026-12-10: things of the same kind must line up, so he
 * never has to say "align this, shift that". Request 313, 2026-12-11: "I
 * also want you to always be checking what you have done... by yourself.
 * And that skill should be a skill that improves also in your repository,
 * so any other session can also take that up."
 *
 * What it does: opens every screen in scripts/screens/screens-list.cjs, as
 * the right made up person, at 320, 390, 768 and 1280 wide, in the light
 * and the dark look, presses what the screen says to press first, then
 * measures the rules in docs/rules/LAYOUT.md with scripts/align/alignRules.cjs.
 * Every fault is one plain line: which screen, which width and look, which
 * two things, and by how much.
 *
 * Run with the screens build up (scripts/screens/serve.sh). Skill: align.
 * Only some screens: ONLY=/admin/,/lab/ node scripts/align-audit.cjs
 *
 * Never: point it at the live site, or use real people's details. Never
 * mark a real fault data-align-skip to get green.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, pressFirst } = require('./screens/mock.cjs')
const { alignmentFaults } = require('./align/alignRules.cjs')
const list = require('./screens/screens-list.cjs')

// ===== 1. Which screens, widths and looks =====
const APP = process.env.APP_URL || 'http://127.0.0.1:3100'
const ALL = list.SCREENS || list
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null
const SCREENS = ONLY
  ? ALL.filter((screen) => ONLY.some((path) => screen.path.startsWith(path)))
  : ALL
const WIDTHS = [320, 390, 768, 1280]
const LOOKS = ['light', 'dark']

// ===== 2. Open one screen as its person, in one look, at one width =====
async function open(browser, screen, width, look) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await signIn(context, {
    role: screen.role ?? (screen.medical ? 'nurse' : 'front_desk'),
    medical: Boolean(screen.medical),
    admin: Boolean(screen.admin),
    ...(screen.roomId ? { roomId: screen.roomId } : {}),
  })
  await context.addInitScript((chosen) => {
    try {
      localStorage.setItem('rhema-theme', chosen)
    } catch {}
  }, look)
  const page = await context.newPage()
  await mockSupabase(page, screen.extra ?? {})
  await page.goto(APP + screen.path)
  await page.getByText(screen.waitFor).first().waitFor({ timeout: 10000 })
  await pressFirst(page, screen)
  // Let fades and slides finish before measuring.
  await page.waitForTimeout(600)
  return { context, page }
}

// ===== 3. Walk them all, and say every fault once =====
;(async () => {
  const browser = await chromium.launch()
  const faults = []
  let measured = 0
  for (const screen of SCREENS) {
    const who = screen.role ? ` (${screen.role})` : ''
    const label = `${screen.path}${who}${screen.press ? ` after "${screen.press}"` : ''}`
    // The same fault at every width and look is said once, with where.
    const seen = new Map()
    for (const look of LOOKS) {
      for (const width of WIDTHS) {
        let opened
        try {
          opened = await open(browser, screen, width, look)
        } catch {
          faults.push(
            `${label} at ${width} ${look}: did not load ("${screen.waitFor}" never showed)`,
          )
          continue
        }
        measured += 1
        for (const fault of await alignmentFaults(opened.page)) {
          const where = seen.get(fault) ?? []
          where.push(`${width} ${look}`)
          seen.set(fault, where)
        }
        await opened.context.close()
      }
    }
    for (const [fault, where] of seen) faults.push(`${label} at ${where.join(', ')}: ${fault}`)
  }
  await browser.close()

  if (faults.length) {
    console.log(`ALIGN AUDIT FAILED: ${faults.length} faults`)
    for (const fault of faults) console.log(`  ${fault}`)
    process.exit(1)
  }
  console.log(
    `Align audit passed: ${SCREENS.length} screens, ${measured} views (4 widths, light and dark): everything lines up.`,
  )
})()
