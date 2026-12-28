/*
 * scripts/screens/twoedits.cjs: the 2 edits of a patient's name, date of birth
 * and sex, by hand, from the first to the locked form.
 * Why: request 373. The window must say which edit it is, Cancel must save
 * nothing, and an address change must not use one up.
 * How: the Front Desk edits twice; the mock counts like the database does.
 * Needs scripts/screens/serve.sh running. Made up data only.
 * Never: be pointed at a real address.
 */
const { chromium } = require('playwright')
const { signIn, mockSupabase, PATIENT } = require('./mock.cjs')
const OUT = process.env.OUT
let bad = 0
const ok = (c, w) => {
  console.log((c ? 'ok    ' : 'WRONG ') + w)
  if (!c) bad++
}
const URL = 'http://127.0.0.1:3100'
const MAJOR = ['full_name', 'date_of_birth', 'sex']
;(async () => {
  const b = await chromium.launch()
  const open = async (person, who = {}, width = 390) => {
    const db = { person: { ...PATIENT, created_at: '2026-01-05T09:00:00Z', ...person }, edits: [] }
    const first = Object.fromEntries(MAJOR.map((k) => [k, db.person[k]]))
    const sent = []
    const c = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2 })
    await signIn(c, who)
    const p = await c.newPage()
    p.on('pageerror', (e) => ok(false, e.message))
    await mockSupabase(p, {
      'rest/v1/patients': (r) => {
        if (r.method() === 'PATCH') {
          const a = r.postDataJSON()
          sent.push(a)
          const keys = MAJOR.filter((k) => k in a && db.person[k] && a[k] !== db.person[k])
          const some = (from) => Object.fromEntries(keys.map((k) => [k, from[k]]))
          if (keys.length)
            db.edits.push({
              edit_no: db.edits.length + 1,
              was: some(db.person),
              became: some(a),
              edited_at: '2027-01-05T10:15:00Z',
              edited_by: 'Ngozi Eze',
            })
          Object.assign(db.person, a)
          return []
        }
        return (r.headers().accept || '').includes('object') ? db.person : [db.person]
      },
      'rpc/patient_details_log': () => ({
        registered_at: '2026-01-05T09:00:00Z',
        registered_by: 'Chioma Eze',
        registered_with: first,
        edits: db.edits,
      }),
      ...(who.extra ?? {}),
    })
    return { p, db, sent, c }
  }
  const edit = async (p) => {
    await p.goto(`${URL}/patients/edit/?p=1`)
    await p.getByRole('button', { name: 'Save changes' }).waitFor()
  }
  const press = (p, name) => p.getByRole('button', { name, exact: true }).click()
  const words = async (p) => (await p.locator('[role=dialog]').innerText()).replace(/\s+/g, ' ')
  const shot = (p, name) => OUT && p.screenshot({ path: `${OUT}/${name}.png` })

  // ===== 1. The address alone: no window, and the name is not sent =====
  let { p, db, sent, c } = await open()
  await edit(p)
  ok(
    await p.getByText('You can edit the name, date of birth and sex 2 times.').isVisible(),
    'says 2 times',
  )
  await p.getByLabel('Address').fill('9 Made Up Close')
  await press(p, 'Save changes')
  await p.waitForURL('**/patients/?p=1')
  ok(
    sent.length === 1 && !MAJOR.some((k) => k in sent[0]) && db.edits.length === 0,
    'an address change uses no edit',
  )

  // ===== 2. Edit 1 of 2, cancelled, then saved =====
  await edit(p)
  await p.locator('#field-full_name').fill('Adaeze Nwosu')
  await press(p, 'Save changes')
  await p.getByRole('dialog', { name: 'Edit 1 of 2' }).waitFor()
  await shot(p, 'edit1')
  const one = await words(p)
  ok(
    one.includes('Adaeze Okafor → Adaeze Nwosu') ||
      (one.includes('Adaeze Okafor') && one.includes('Adaeze Nwosu')),
    'shows how it was and how it will be',
  )
  ok(
    !one.includes('Date of birth') && !one.includes('last time'),
    'only the line that changed, no red line yet',
  )
  await press(p, 'Cancel')
  ok(
    sent.length === 1 && (await p.locator('#field-full_name').inputValue()) === 'Adaeze Nwosu',
    'Cancel saves nothing and keeps the form',
  )
  await press(p, 'Save changes')
  await press(p, 'Yes, change it')
  await p.getByText('Edit 1 of 2 by Ngozi Eze').waitFor()
  ok(
    sent.length === 2 && sent[1].full_name === 'Adaeze Nwosu' && !('sex' in sent[1]),
    'saved, and only the name is sent',
  )
  await p.reload()
  await p.getByText('Edit 1 of 2 by Ngozi Eze').waitFor()
  ok(await p.getByText('Registered by Chioma Eze').isVisible(), 'the log is there after a refresh')

  // ===== 3. Edit 2 of 2, with the red line =====
  await edit(p)
  ok(await p.getByText('sex 1 more time.').isVisible(), 'says 1 more time')
  await p.getByLabel('Date of birth').fill('1991-06-13')
  await press(p, 'Male')
  await press(p, 'Save changes')
  await p.getByRole('dialog', { name: 'Edit 2 of 2' }).waitFor()
  await shot(p, 'edit2')
  const red = p.getByText('This is the last time you can edit these details.')
  ok(
    (await red.evaluate((e) => getComputedStyle(e).color)) === 'rgb(211, 47, 47)',
    'the last time, in red',
  )
  const two = await words(p)
  ok(
    two.includes('12/05/1990') &&
      two.includes('13/06/1991') &&
      two.includes('Female') &&
      two.includes('Male'),
    'both lines show',
  )
  await press(p, 'Yes, change it')
  await p.getByText('Edit 2 of 2 by Ngozi Eze').waitFor()
  await p.getByText('Name and details log').scrollIntoViewIfNeeded()
  await shot(p, 'log')

  // ===== 4. Locked =====
  await edit(p)
  ok(
    (await p.locator('#field-full_name').count()) === 0 &&
      (await p.getByLabel('Date of birth').count()) === 0 &&
      (await p.getByRole('button', { name: 'Male', exact: true }).count()) === 0,
    'after two, the boxes are gone',
  )
  await shot(p, 'locked')
  await p.getByLabel('Address').fill('10 Made Up Close')
  await press(p, 'Save changes')
  await p.waitForURL('**/patients/?p=1')
  ok(
    !MAJOR.some((k) => k in sent.at(-1)) && db.person.address === '10 Made Up Close',
    'the address still saves',
  )
  await c.close()

  // ===== 5. An old file: filling in what was empty is not an edit =====
  ;({ p, db, sent, c } = await open({ date_of_birth: null, sex: null }))
  await edit(p)
  await p.getByLabel('Date of birth').fill('1970-01-01')
  await press(p, 'Male')
  await press(p, 'Save changes')
  await p.waitForURL('**/patients/?p=1')
  ok(
    sent[0].date_of_birth === '1970-01-01' && sent[0].sex === 'male' && db.edits.length === 0,
    'an old file is filled in with no window',
  )
  await c.close()

  // ===== 6. Two people at once =====
  ;({ p, db, sent, c } = await open())
  await edit(p)
  await p.locator('#field-full_name').fill('Adaeze Nwosu')
  db.person.full_name = 'Somebody Else'
  await press(p, 'Save changes')
  await p.getByText('Somebody else has just changed this patient').waitFor()
  ok(sent.length === 0, 'a form opened before another person’s change does not save over it')
  await c.close()

  // The same with an old file: the other person filled in the empty details.
  ;({ p, db, sent, c } = await open({ date_of_birth: null, sex: null }))
  await edit(p)
  await p.getByLabel('Date of birth').fill('1970-01-01')
  Object.assign(db.person, { date_of_birth: '1970-01-01', sex: 'male' })
  await press(p, 'Save changes')
  await p.getByText('Somebody else has just changed this patient').waitFor()
  ok(sent.length === 0, 'nor over what they filled in on an old file')
  await c.close()

  // ===== 7. A baby waiting for Add name =====
  ;({ p, c } = await open(
    { full_name: 'Baby of Ada Obi' },
    { extra: { 'rpc/baby_name_start': { mother_name: 'Ada Obi', family_name: 'Obi' } } },
  ))
  await edit(p)
  ok(
    (await p.locator('#field-full_name').count()) === 0 &&
      (await p.getByText('adds the baby’s name on the medical record.').isVisible()),
    'a baby is named with Add name',
  )
  await c.close()

  // ===== 8. Who sees the log =====
  for (const [role, admin, sees] of [
    ['front_desk', false, true],
    ['admin', true, true],
    ['doctor', true, true],
    ['doctor', false, false],
    ['nurse', false, false],
  ]) {
    ;({ p, c } = await open({}, { role, admin, medical: role !== 'front_desk' }))
    await p.goto(`${URL}/patients/?p=1`)
    await p.getByText('Next of kin').first().waitFor()
    await p.waitForTimeout(500)
    ok(
      (await p.getByText('Name and details log').isVisible()) === sees,
      `${role}${admin ? ' with admin access' : ''} ${sees ? 'sees' : 'does not see'} the log`,
    )
    await c.close()
  }
  await b.close()
  console.log(bad ? `${bad} WRONG` : 'ALL RIGHT')
  process.exit(bad ? 1 : 0)
})()
