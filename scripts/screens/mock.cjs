/*
 * scripts/screens/mock.cjs: a signed in person and a fake Supabase, for
 * screenshots and the overflow check.
 *
 * Why: every feature needed the same set up (a signed in account in the
 * browser, a fake database answering with made up rows). It was written
 * again for each feature until 2026-10-29. Now it lives here once.
 *
 * Use:
 *   const { signIn, mockSupabase, overflow, shoot } = require('./mock.cjs')
 *   await signIn(context, { role: 'nurse', roomId: 6 })
 *   const calls = await mockSupabase(page, { 'rest/v1/allergies': [...] })
 *
 * Never: put a real person's details here. Made up people only.
 */
const STAFF_ID = '00000000-0000-0000-0000-0000000000e1'

// ===== 1. Made up data that most screens need =====
const ROOMS = [
  [1, 'Front Desk', 'front_desk'],
  [2, 'Consultant Room 1', 'consultation'],
  [3, 'Consultant Room 2', 'consultation'],
  [5, "Matron's Office", 'matron'],
  [6, 'Nursing Station 1', 'nursing'],
  [8, 'Laboratory', 'laboratory'],
  [9, 'Pharmacy', 'pharmacy'],
  [10, 'Admin Office', 'office'],
].map(([id, name, kind]) => ({ id, name, kind, is_active: true }))

const PATIENT = {
  id: 1,
  patient_number: 'RMC-000001',
  full_name: 'Adaeze Okafor',
  date_of_birth: '1990-05-12',
  sex: 'female',
  category: 'individual',
  phone: '08035550126',
  email: null,
  address: '12 Adeola Street',
  town: 'Surulere',
  lga: 'Surulere',
  state: 'Lagos',
  country: 'Nigeria',
  next_of_kin_name: 'Ngozi Okoro',
  next_of_kin_relationship: 'Sister',
  next_of_kin_phone: '08035550111',
  created_at: new Date().toISOString(),
  last_seen: null,
  open_visit: null,
  today: [],
}

// The log of the patient's name, date of birth and sex (request 373), as the
// database answers it: the Front Desk and admin access only.
const detailsLog = (edits = 1) => ({
  registered_at: '2027-01-03T09:42:00Z',
  registered_by: 'Chioma Eze',
  registered_with: { full_name: 'Adaeze Obi', date_of_birth: '1990-05-12', sex: 'female' },
  edits: [
    {
      edit_no: 1,
      was: { full_name: 'Adaeze Obi' },
      became: { full_name: 'Adaeze Okafor' },
      edited_at: '2027-01-05T10:15:00Z',
      edited_by: 'Ngozi Eze',
    },
    {
      edit_no: 2,
      was: { date_of_birth: '1990-05-12', sex: 'male' },
      became: { date_of_birth: '1991-05-12', sex: 'female' },
      edited_at: '2027-01-09T14:05:00Z',
      edited_by: 'Chioma Eze',
    },
  ].slice(0, edits),
})

// ===== 2. A signed in person in the browser (unlocked unless locked: true) =====
async function signIn(
  context,
  {
    name = 'Chioma Eze',
    role = 'front_desk',
    roomId = 1,
    medical = false,
    locked = false,
    admin = false,
  } = {},
) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: STAFF_ID, exp, role: 'authenticated' })}.c2ln`
  const session = {
    access_token: jwt,
    refresh_token: 'r',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    user: {
      id: STAFF_ID,
      email: 'made-up@example.com',
      aud: 'authenticated',
      role: 'authenticated',
    },
  }
  await context.addInitScript(
    ([id, s, n, r, l]) => {
      localStorage.setItem(
        'rhema-device-accounts',
        JSON.stringify([
          {
            id,
            name: n,
            email: 'made-up@example.com',
            role: r,
            lastActive: Date.now(),
            locked: l,
          },
        ]),
      )
      localStorage.setItem('rhema-active-account', id)
      localStorage.setItem('rhema-auth-' + id, JSON.stringify(s))
    },
    [STAFF_ID, session, name, role, locked],
  )
  const room = ROOMS.find((r) => r.id === roomId) ?? null
  context.__staff = {
    id: STAFF_ID,
    full_name: name,
    role,
    can_admin: admin,
    can_medical: medical,
    can_lab: role === 'laboratory' || role === 'doctor' || role === 'admin',
    can_pharmacy: role === 'pharmacy' || role === 'doctor' || role === 'admin',
    can_announce: role === 'nurse' || role === 'admin',
    room_id: room?.id ?? null,
    room: room ? { name: room.name, kind: room.kind } : null,
  }
}

// ===== 3. The fake Supabase =====
// `extra` maps part of a URL to the rows to send back. Writes are answered
// with success and recorded, so a script can check what a button sent.
async function mockSupabase(page, extra = {}) {
  const writes = []
  const staff = page.context().__staff
  await page.route('http://fake-supabase.local/**', (route) => {
    const req = route.request()
    const url = req.url()
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const single = (req.headers().accept || '').includes('vnd.pgrst.object')
    for (const [part, rows] of Object.entries(extra)) {
      if (!url.includes(part)) continue
      const answer = typeof rows === 'function' ? rows(req) : rows
      // Asked for a list of patients (the offline copy does), the database
      // sends a list, even of one.
      const oneOfMany = url.includes('/rest/v1/patients') && !single && !Array.isArray(answer)
      return json(oneOfMany ? [answer] : answer)
    }
    // Request 354: Immunisation is switched on in the mock, unless a script says otherwise.
    if (url.includes('/rest/v1/feature_switches')) return json({ switched_on: true })
    if (url.includes('/rpc/i_have_a_pin')) return json(true)
    if (url.includes('/rpc/my_pin_state')) return json('set')
    if (req.method() !== 'GET') {
      writes.push(`${req.method()} ${url.split('/v1/')[1]} ${req.postData() || ''}`)
      // Database functions answer in their own shape; table writes answer 201.
      if (url.includes('/rpc/call_attention')) return json('sent')
      if (url.includes('/rpc/open_record')) return json(null)
      if (url.includes('/rpc/patient_details_log'))
        return json(staff?.role === 'front_desk' || staff?.can_admin ? detailsLog() : null)
      if (url.includes('/rpc/')) return json([])
      return json([], 201)
    }
    if (url.includes('/rest/v1/staff') && url.includes('room_id=not.is.null')) return json([])
    // One person (the signed in one), or the staff list on the Admin page.
    if (url.includes('/rest/v1/staff') && !url.includes('staff_')) {
      // The signed in person's own row is asked for by id; the Admin list is not.
      const own = url.includes('id=eq.')
      if (single || own)
        return json(single ? staff : [{ ...staff, email: 'made-up@example.com', is_active: true }])
      return json([
        { ...staff, email: 'made-up@example.com', is_active: true },
        ...(extra.__staffList ?? []),
      ])
    }
    if (url.includes('/rest/v1/rooms')) return json(ROOMS)
    if (url.includes('/rest/v1/patients')) return json(single ? PATIENT : [PATIENT])
    if (url.includes('/auth/v1/user')) return json({ id: STAFF_ID })
    return json(single ? null : [])
  })
  return writes
}

// ===== 4. The overflow check =====
// Measures every element's real right edge at four phone widths. A picture
// cannot see something cut off the right side; this can.
async function overflow(page, label, widths = [320, 360, 375, 390]) {
  const size = page.viewportSize()
  const problems = []
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 })
    await page.waitForTimeout(150)
    const worst = await page.evaluate(() =>
      Math.max(
        ...[...document.querySelectorAll('body *')].map((e) => e.getBoundingClientRect().right),
      ),
    )
    if (worst > width + 0.5) problems.push(`${label}: ${Math.round(worst)}px wide at ${width}px`)
  }
  await page.setViewportSize(size)
  return problems
}

// ===== 4b. The thorough layout check (Anthony, 2026-11-02: "I don't know
// how you missed that receipt... improve the skill... to do thorough job") =====
// At every width it looks for:
//   spill     anything past the right edge, or a page that scrolls sideways
//   clipped   text cut off inside its box (an intended "..." does not count)
//   cramped   a heading squeezed onto more than 2 lines
//   overlap   two pieces of text on top of each other (fixed bars excluded)
//   tiny      a button or link under 32 pixels high, too small for a finger
//   lost      a button that stays in place, such as Refresh, off the screen
const WIDTHS = [
  [320, 700, 'phone 320'],
  [360, 760, 'phone 360'],
  [390, 844, 'phone 390'],
  [820, 1180, 'tablet portrait'],
  [1180, 820, 'tablet landscape'],
  [1440, 900, 'desktop'],
  // The app grows with a big screen (web/app/grow.css, request 369).
  [1920, 1080, 'big desktop'],
  [2560, 1440, 'very big desktop'],
  [3440, 1440, 'extra wide desktop'],
]

async function layout(page, label, widths = WIDTHS) {
  const size = page.viewportSize()
  const problems = []
  for (const [width, height, name] of widths) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    const found = await page.evaluate(() => {
      const out = []
      const vw = window.innerWidth
      const fixed = (el) => {
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const pos = getComputedStyle(e).position
          if (pos === 'fixed' || pos === 'sticky') return true
        }
        return false
      }
      const shown = (el) => {
        const r = el.getBoundingClientRect()
        const st = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'
      }
      const name = (el) =>
        (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40)
      if (document.documentElement.scrollWidth > vw + 1)
        out.push(`spill: the page scrolls sideways (${document.documentElement.scrollWidth}px)`)
      for (const el of document.querySelectorAll('body *')) {
        if (!shown(el)) continue
        const r = el.getBoundingClientRect()
        if (r.right > vw + 1 && !fixed(el))
          out.push(`spill: "${name(el)}" ends at ${Math.round(r.right)}px`)
        const st = getComputedStyle(el)
        // A box 2 pixels wide or less, before the app grows with a big screen,
        // is text kept for screen readers only.
        if (
          r.width > 0 &&
          el.offsetWidth > 2 &&
          (st.overflowX === 'hidden' || st.overflow === 'hidden') &&
          st.textOverflow !== 'ellipsis' &&
          el.scrollWidth > el.clientWidth + 2 &&
          el.innerText &&
          el.innerText.trim() &&
          !['IMG', 'SVG', 'svg', 'CANVAS', 'VIDEO', 'IFRAME'].includes(el.tagName)
        )
          out.push(`clipped: "${name(el)}" is cut off`)
      }
      for (const h of document.querySelectorAll('h1, h2, h3')) {
        if (!shown(h)) continue
        const lh =
          parseFloat(getComputedStyle(h).lineHeight) ||
          parseFloat(getComputedStyle(h).fontSize) * 1.2
        const lines = Math.round(h.getBoundingClientRect().height / lh)
        if (lines > 2) out.push(`cramped: heading "${name(h)}" takes ${lines} lines`)
      }
      for (const el of document.querySelectorAll('button, a')) {
        if (!shown(el) || fixed(el)) continue
        const r = el.getBoundingClientRect()
        if (r.height < 32 && (el.innerText || '').trim())
          out.push(`tiny: "${name(el)}" is ${Math.round(r.height)}px high`)
      }
      for (const el of document.querySelectorAll(
        'nav button, nav a, header button, aside button',
      )) {
        if (!shown(el) || !fixed(el)) continue
        const r = el.getBoundingClientRect()
        if (r.bottom > window.innerHeight + 1 || r.right > vw + 1 || r.top < -1 || r.left < -1)
          out.push(`lost: "${name(el)}" is off the screen`)
      }
      // Text pieces: the smallest elements that hold text directly.
      const leaves = [...document.querySelectorAll('body *')].filter(
        // Only text a person can see: not inside a folded section.
        (el) =>
          shown(el) &&
          !fixed(el) &&
          (el.innerText || '').trim() &&
          !el.closest('details:not([open]) > :not(summary)') &&
          [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
      )
      const boxes = leaves.map((el) => [el, el.getBoundingClientRect()])
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, ra] = boxes[i]
          const [b, rb] = boxes[j]
          if (a.contains(b) || b.contains(a)) continue
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
          const hgt = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
          if (w > 4 && hgt > 4) out.push(`overlap: "${name(a)}" sits on "${name(b)}"`)
        }
      }
      return [...new Set(out)].slice(0, 12)
    })
    for (const problem of found) problems.push(`${label} at ${name}: ${problem}`)
  }
  await page.setViewportSize(size)
  return problems
}

// ===== 5. Screenshots at a phone width and a desktop width =====
async function shoot(page, folder, name) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${folder}/${name}-phone.png`, fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${folder}/${name}-desktop.png`, fullPage: true })
  await page.setViewportSize(size)
}

// ===== Before a check: what a screen's "press" opens =====
// press names, in this order: a button by its words; an option of a drop
// down (the category on Register, request 228b, 2026-11-20); or a folded
// record section by its heading (request 228a). Every check uses this, so
// a form that shows only after a choice is still checked.
async function pressFirst(page, screen) {
  if (!screen.press) return
  const button = page.getByRole('button', { name: screen.press, exact: true }).first()
  const dropDown = page.locator(`select:has(option:text-is("${screen.press}"))`).first()
  const fold = page.locator('summary', { hasText: screen.press }).first()
  // Look again until one of the three is there. One look can miss a button that
  // is on the page (2 in 950 openings, 2026-12-23), and that failed the check.
  const until = Date.now() + 10000
  while (Date.now() < until) {
    if (await button.count()) return button.click()
    if (await dropDown.count()) return dropDown.selectOption({ label: screen.press })
    if (await fold.count()) return fold.click()
    await page.waitForTimeout(100)
  }
  throw new Error(`"${screen.press}" is not on the page`)
}

// ===== Open a screen for a check: go there, wait for its words, press =====
// When it does not open, the reason is kept: what the page said, and which
// requests failed or got no answer. "Did not load" alone took an hour to
// explain (2026-12-23).
async function showScreen(page, screen, address) {
  const waiting = new Set()
  const notes = []
  const short = (request) => new URL(request.url()).pathname.slice(-60)
  page.on('request', (request) => waiting.add(request))
  page.on('requestfinished', (request) => waiting.delete(request))
  page.on('requestfailed', (request) => {
    waiting.delete(request)
    notes.push(`failed ${short(request)}: ${request.failure()?.errorText}`)
  })
  page.on('pageerror', (error) => notes.push(`page error: ${error.message.slice(0, 200)}`))
  let step = 'opening'
  try {
    await page.goto(address)
    step = `waiting for "${screen.waitFor}"`
    await page.getByText(screen.waitFor).first().waitFor({ timeout: 10000 })
    step = `pressing "${screen.press}"`
    await pressFirst(page, screen)
  } catch (error) {
    const words = await page
      .locator('body')
      .innerText({ timeout: 2000 })
      .catch(() => 'nothing')
    throw new Error(
      [
        `did not load, ${step}: ${error.message.split('\n')[0]}`,
        `the page said: ${words.replace(/\s+/g, ' ').slice(0, 300)}`,
        `no answer yet: ${[...waiting].map(short).join(', ') || 'none'}`,
        ...notes.slice(0, 8),
      ].join('\n      '),
    )
  }
}

module.exports = {
  showScreen,
  STAFF_ID,
  ROOMS,
  detailsLog,
  PATIENT,
  signIn,
  mockSupabase,
  overflow,
  layout,
  shoot,
  pressFirst,
}
