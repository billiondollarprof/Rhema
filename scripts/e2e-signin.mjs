/*
 * scripts/e2e-signin.mjs: uses the real sign in, the way staff will.
 *
 * What it does: against a throwaway Supabase (started by CI) and the built
 * app, it walks through sign in as two made up nurses at one shared desk:
 *   (After Call attention: Nurse One requests a lab test, then the same
 *   test again: a warning, Cancel sends nothing, Send anyway sends it
 *   (request 251). The front desk is warned of the same test on two
 *   requests, takes each payment in naira, and the record shows it
 *   awaiting its test.)
 *   0. A stranger is refused. An invited person opens the invitation link,
 *      finds the email typed in, signs in, chooses a PIN and reaches Home
 *      (Admin, 2026-10-30).
 *   1. Nurse One signs in with an email code (read from the local mailbox
 *      that the throwaway Supabase sends to), finds the PIN will not go on
 *      until she ticks the agreement (request 156), ticks it, and chooses
 *      a PIN.
 *   2. She locks the screen, types a wrong PIN, then the right one.
 *   3. Nurse Two signs in on the same device and chooses her own PIN.
 *   4. At the lock screen, Nurse One taps her own name and unlocks with
 *      her own PIN, so the device now acts as her.
 *   5. Nurse One signs out; Nurse Two is still remembered.
 *   6. Five wrong PINs sign Nurse Two out of the device.
 *   7. A doctor discharges a patient who has paid (a wrong PIN first), then a
 *      patient who owes, on credit; the debt is on Outstanding balances, and
 *      Write off the debt clears it, after a refresh too (requests 260, 273,
 *      276). The fixtures are made in scripts/e2e-signin.sh.
 * Screenshots of each screen, at a phone width and a desktop width, go to
 * e2e-screens/ for a person to look at.
 *
 * Why: a control that writes nothing looks exactly like one that works.
 * This proves every sign in button really talks to Supabase.
 *
 * Never: point it at the hospital's testing or live project. It reads the
 * addresses from the environment, and CI only ever gives it local ones.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

// ===== 1. Settings from CI =====
const APP = process.env.APP_URL ?? 'http://127.0.0.1:3000'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
for (const address of [APP, MAILPIT]) {
  if (
    address.includes('supabase.co') ||
    address.includes('workers.dev') ||
    address.includes('rhemamedical.app')
  ) {
    throw new Error('Refusing: e2e only runs against local addresses')
  }
}
const SHOTS = 'e2e-screens'
mkdirSync(SHOTS, { recursive: true })

// ===== 2. Helpers =====
let shotNumber = 0
async function shot(page, name) {
  shotNumber += 1
  const file = `${SHOTS}/${String(shotNumber).padStart(2, '0')}-${name}`
  await page.screenshot({ path: `${file}-phone.png`, fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.screenshot({ path: `${file}-desktop.png`, fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
}

// Pick a line from the app's own drop down (SearchSelect, 2026-11-16): open
// the box by its label, then tap the line.
async function pickFrom(page, label, line) {
  await page.getByLabel(label, { exact: true }).click()
  await page.getByRole('option', { name: line, exact: true }).click()
}

function step(text) {
  console.log(`-- ${text}`)
}

// The newest sign in code sent to one email, from the local mailbox.
async function latestCode(email) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const search = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
    )
    const found = await search.json()
    const newest = found.messages?.[0]
    if (newest) {
      const message = await (await fetch(`${MAILPIT}/api/v1/message/${newest.ID}`)).json()
      const code = (message.Text || message.HTML || '').match(/\b(\d{6})\b/)
      if (code) return code[1]
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`No code arrived for ${email}`)
}

async function clearMailbox() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' })
}

// Wait until the PIN card has finished checking (its button says Unlock
// again, not Checking).
async function pinCheckDone(page) {
  await page.getByRole('button', { name: 'Unlock', exact: true }).waitFor()
}

// Type digits into the boxes, starting from the first one.
async function typeDigits(page, label, digits) {
  await page.getByLabel(`${label}, digit 1`).click()
  await page.keyboard.type(digits, { delay: 40 })
}

async function signInWithCode(page, email) {
  await clearMailbox()
  await page.getByLabel('Work email').fill(email)
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('Enter your code').waitFor()
  const code = await latestCode(email)
  await typeDigits(page, 'Email code', code)
}

// The agreement tick on the first PIN (request 156). It shows, disabled,
// while the app asks whether this person already agreed, then it is either
// ready to tick or gone (already agreed). Tick it when it is there.
async function tickAgreementIfAsked(page) {
  await page.waitForFunction(() => {
    const box = document.querySelector('input[type=checkbox]')
    return !box || !box.disabled
  })
  const box = page.getByRole('checkbox')
  if (await box.count()) await box.click()
}

async function choosePin(page, pin) {
  await page.getByText('Choose your PIN').waitFor()
  await tickAgreementIfAsked(page)
  await typeDigits(page, 'Choose your PIN', pin)
  await page.getByText('Type it again').waitFor()
  await typeDigits(page, 'Type your PIN again', pin)
}

async function expectHome(page, name) {
  await page.getByText(`, ${name}`).first().waitFor()
  await page.getByText(name, { exact: true }).first().waitFor()
}

// Lock screen and Sign out sit behind the menu button (request 117).
async function openMenuItem(page, words) {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('menuitem', { name: words }).click()
}

async function openLockCard(page) {
  await page.getByText('Tap anywhere to unlock').waitFor()
  await page.getByRole('button', { name: 'Unlock' }).first().click()
  await page.getByText('Enter your 4 digit PIN to continue').waitFor()
}

// ===== 3. The walk through =====
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const problems = []
page.on('pageerror', (error) => problems.push(error.message))
// Browser messages go to the CI log, so a failure can be read without the
// screenshots.
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') {
    console.log(`   browser ${message.type()}: ${message.text().slice(0, 300)}`)
  }
})

// The Front Desk's screen, opened part way through, so a failure can show it too.
let desk = null

try {
  step('A new device opens the app and lands on the email step')
  await page.goto(`${APP}/`)
  await page.getByText('Use the account your administrator created for you.').waitFor()
  await shot(page, 'sign-in-email')

  step('An email that is not staff gets a plain message, not a code')
  await page.getByLabel('Work email').fill('stranger@test.rhema')
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('We could not send a code to that email').waitFor()
  await shot(page, 'sign-in-unknown-email')

  step('An invited person opens the invitation link: the email is already typed in')
  await page.goto(`${APP}/sign-in/#email=${encodeURIComponent('invited1@test.rhema')}`)
  await page.getByText('Use the account your administrator created for you.').waitFor()
  const filled = await page.getByLabel('Work email').inputValue()
  if (filled !== 'invited1@test.rhema') throw new Error(`The link filled in "${filled}"`)
  await clearMailbox()
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('Enter your code').waitFor()
  await typeDigits(page, 'Email code', await latestCode('invited1@test.rhema'))

  step('The invitation becomes a staff account: PIN, then Home')
  await choosePin(page, '2580')
  await expectHome(page, 'Test Invited One')
  await shot(page, 'home-invited-one')
  await openMenuItem(page, 'Sign out')
  await page.getByText('Use the account your administrator created for you.').waitFor()

  step('A stranger is still refused after that')
  await page.getByLabel('Work email').fill('stranger@test.rhema')
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('We could not send a code to that email').waitFor()
  await page.goto(`${APP}/sign-in/`)

  step('Nurse One signs in with a real email code')
  await page.getByLabel('Work email').fill('nurse1@test.rhema')
  await clearMailbox()
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('Enter your code').waitFor()
  await shot(page, 'enter-code')
  const code = await latestCode('nurse1@test.rhema')
  await typeDigits(page, 'Email code', code)

  step('She chooses her PIN, twice')
  await page.getByText('Choose your PIN').waitFor()
  await shot(page, 'choose-pin')
  // Without the agreement tick the PIN does not go on (request 156).
  await page.waitForFunction(() => {
    const box = document.querySelector('input[type=checkbox]')
    return box && !box.disabled
  })
  await typeDigits(page, 'Choose your PIN', '4821')
  await page.getByText('Tick the box below to agree, then carry on.').waitFor()
  if (await page.getByText('Type it again').count()) {
    throw new Error('The PIN went on without the agreement tick')
  }
  // Ticking it carries on to the second PIN, and the agreement is saved in
  // the database before the PIN (agree_to_terms on the throwaway Supabase).
  await page.getByRole('checkbox').click()
  await page.getByText('Type it again').waitFor()
  await typeDigits(page, 'Type your PIN again', '4821')
  await expectHome(page, 'Test Nurse One')
  await shot(page, 'home-nurse-one')

  step("Home: her room's queue shows only the patient in her room")
  await page.getByText('Patient queue · Consultant Room 1').waitFor()
  await page.getByText('Made Up Patient A').waitFor()
  await page.getByText('Note: Please see him first').waitFor()
  if (await page.getByText('Made Up Patient B').count()) {
    throw new Error('A patient from another room showed in her queue')
  }

  step('She calls the patient in; a refresh keeps it')
  await page.getByRole('button', { name: 'Call in patient' }).click()
  await page.getByRole('button', { name: 'Finish visit' }).waitFor()
  await page.reload()
  await page.getByRole('button', { name: 'Finish visit' }).waitFor()
  await shot(page, 'home-in-consultation')

  step('She finishes the visit; the counts and the chart follow')
  await page.getByRole('button', { name: 'Finish visit' }).click()
  await page.getByText('No patients in your room right now.').waitFor()
  await page.reload()
  await page.getByText('No patients in your room right now.').waitFor()
  await page.getByText('Completed today').waitFor()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('b')].some(
      (b) => b.nextElementSibling?.textContent === 'Completed today' && b.textContent === '1',
    ),
  )
  await shot(page, 'home-after-visit')

  step('Patients: a nurse sees no Register buttons (only the Front Desk registers)')
  await page.getByRole('button', { name: 'Find patient' }).first().click()
  await page.getByRole('heading', { name: 'Find patient' }).waitFor()
  await page.getByText('Same name as another patient?').waitFor()
  const registerButtons =
    (await page.getByRole('link', { name: 'Register patient' }).count()) +
    (await page.getByRole('link', { name: 'Register from old file' }).count())
  if (registerButtons > 0) throw new Error('A nurse can see a Register button')

  step('The front desk signs in on a second screen and registers a new made up patient')
  desk = await browser.newPage({ viewport: { width: 1280, height: 1400 } })
  desk.on('pageerror', (error) => problems.push(`desk: ${error.message}`))
  await desk.goto(`${APP}/sign-in/`)
  await signInWithCode(desk, 'desk1@test.rhema')
  await choosePin(desk, '2468')
  await expectHome(desk, 'Test Desk One')
  // Request 129: her Call in earlier raised a green Call patient card here.
  // It is checked and closed now, so it is not over the register form.
  step('The front desk has the Call patient card from her Call in, and closes it')
  const patientCard = desk.getByRole('status').filter({ hasText: 'Call patient' })
  await patientCard.getByText(/ to Consultant Room 1$/).waitFor()
  await shot(desk, 'attention-card')
  await patientCard.getByRole('button', { name: 'Close' }).click()
  // The menu link, which does not redraw while Home loads.
  await desk.locator('nav a[href="/patients/"]').click()
  await desk.getByRole('heading', { name: 'Find patient' }).waitFor()
  await desk.getByRole('link', { name: 'Register patient' }).click()
  await desk.getByRole('heading', { name: 'Register patient' }).waitFor()
  // The category comes first, in a drop down (request 228b).
  await desk.getByLabel('Category').selectOption('individual')
  await desk.getByLabel('Full name').first().fill('Made Up Patient C')
  await desk.getByLabel('Date of birth').fill('1995-03-14')
  await desk.getByText('Age: ').waitFor()
  await desk.getByLabel('Phone / WhatsApp number').first().fill('0803 555 0199')
  await shot(desk, 'register-form')
  await desk.getByRole('button', { name: 'Save patient' }).click()
  await desk.getByText('Patient registered').waitFor()
  const number = await desk
    .locator('b', { hasText: /^RMC-\d{6}$/ })
    .first()
    .innerText()
  if (!/^RMC-\d{6}$/.test(number)) throw new Error('No RMC number after registering')
  await shot(desk, 'registered')

  step("The front desk sends the new patient to the nurse's room")
  await desk.getByRole('button', { name: 'Send to room' }).click()
  await desk.getByLabel('Room', { exact: true }).selectOption({ label: 'Consultant Room 1' })
  await desk.getByLabel('Note for the staff there (optional)').fill('New today')
  await desk.getByRole('button', { name: 'Send to room' }).last().click()
  await desk.getByText('Sent to Consultant Room 1').waitFor()

  step('The same name and date of birth again: warned, and she opens the existing one')
  await desk.getByRole('button', { name: 'Register another patient' }).click()
  await desk.getByLabel('Category').selectOption('individual')
  await desk.getByLabel('Full name').first().fill('made up patient c')
  await desk.getByLabel('Date of birth').fill('1995-03-14')
  await desk.getByRole('button', { name: 'Save patient' }).click()
  await desk.getByText('This patient may already be registered').waitFor()
  await shot(desk, 'duplicate-warning')
  await desk.getByRole('button', { name: 'Use this patient' }).click()
  await desk.getByRole('heading', { name: 'Made Up Patient C' }).waitFor()
  await desk.getByText(number).first().waitFor()

  step('Find shows her by number, with where she is now, and last seen')
  // She is still on the search screen.
  await page.getByLabel('Search by name, patient number or phone').fill(number)
  await page.getByRole('button', { name: /Made Up Patient C/ }).waitFor()
  // The exact status and room, not just "In hospital" (2026-11-02).
  await page
    .getByRole('button', { name: /Made Up Patient C/ })
    .getByText(/^Waiting · /)
    .waitFor()
  await shot(page, 'find-patient')

  step('Medical record: she opens it, and nobody has asked about allergies yet')
  await page.getByRole('button', { name: /Made Up Patient C/ }).click()
  await page.getByRole('link', { name: 'Medical record' }).click()
  await page.getByText('Allergies not recorded yet.').waitFor()

  step('She adds a severe allergy; the banner turns red')
  await page.getByRole('button', { name: '+ Add an allergy' }).click()
  // Picked from the lists (2026-11-12), not typed.
  await pickFrom(page, 'Allergic to', 'Penicillin')
  await pickFrom(page, 'Reaction', 'Rash')
  await page.getByLabel('Severe reaction').check()
  await page.getByRole('button', { name: 'Add allergy' }).click()
  await page.getByText('Allergic to: Penicillin (severe)').waitFor()

  step('She picks a medicine from the list, suspends it with a reason, and resumes it')
  // The chart's button opens the medicine list in place (requests 217c, 221a).
  await page.getByRole('button', { name: 'Add, suspend or stop a medicine' }).click()
  await page.getByRole('button', { name: '+ Add a medicine' }).click()
  // The medicine box opens with a tap (2026-11-16), then the search.
  await page.getByText('Choose the medicine', { exact: true }).click()
  await page.getByPlaceholder('Type the first letters').fill('Amlo')
  await page.getByRole('option', { name: 'Amlodipine' }).click()
  await page.getByRole('button', { name: '5 mg tablet', exact: true }).click()
  await pickFrom(page, 'Dose', '1 tablet')
  await pickFrom(page, 'How often', 'Once daily')
  await page.getByRole('button', { name: 'Add medicine' }).click()
  // It shows in Current medications and on the chart.
  await page.getByText('Amlodipine 5 mg tablet', { exact: true }).first().waitFor()
  await page.getByRole('button', { name: 'Suspend', exact: true }).click()
  await page.getByRole('button', { name: 'Suspend', exact: true }).last().click()
  await page.getByText('Give a short reason.').waitFor()
  await page.getByRole('button', { name: 'Side effects' }).click()
  await page.getByRole('button', { name: 'Suspend', exact: true }).last().click()
  await page.getByText(/Suspended by Test Nurse One, .*: Side effects/).waitFor()
  await page.getByRole('button', { name: 'Resume' }).click()
  await page.getByRole('button', { name: 'Doctor said to resume' }).click()
  await page.getByRole('button', { name: 'Resume' }).last().click()
  await page.getByText(/Active by Test Nurse One/).waitFor()

  // A medicine that is not in the list: typed once with Other, kept for her
  // as pending, and found again from its first letters.
  step('A medicine not in the list is added with Other, and is remembered for her')
  await page.getByRole('button', { name: '+ Add a medicine' }).click()
  await page.getByText('Choose the medicine', { exact: true }).click()
  await page.getByPlaceholder('Type the first letters').fill('Zorbex')
  // Other sits under the list as a button, always in view (request 221f).
  await page.getByRole('button', { name: /Other: add/ }).click()
  await page.getByLabel('Strength or size (optional)').fill('5 mg tablet')
  await page.getByRole('button', { name: 'Add and use' }).click()
  await page.getByText('Zorbex 5 mg tablet', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Change' }).click()
  await page.getByPlaceholder('Type the first letters').fill('Zor')
  await page
    .getByRole('option', { name: /Zorbex/ })
    .getByText('Yours, waiting for the Pharmacy')
    .waitFor()
  await page.getByRole('button', { name: 'Cancel' }).last().click()

  // The Other way for a dose: typed once, kept in her own list.
  step('A dose not in the list is added with Other, and is in her list after')
  // The doses' own list opens inside the chart (request 221a).
  await page.getByRole('button', { name: 'Correct or add a dose' }).click()
  await page.getByRole('button', { name: '+ Record a dose not on the list' }).click()
  await pickFrom(page, 'Dose', 'Other…')
  await page.getByPlaceholder('Type the dose').fill('7 ml')
  await page.getByRole('button', { name: 'Add and use' }).click()
  // Saved to her list, then the drop down is back with it chosen.
  await page.locator('button#given-dose').waitFor()
  await page.waitForFunction(() =>
    document.querySelector('button#given-dose')?.textContent?.includes('7 ml'),
  )
  await page.getByRole('button', { name: 'Cancel' }).last().click()

  step('She gives a dose; it shows with her name')
  // On the chart: Given, then Yes (request 221: one way to give a dose).
  await page.getByRole('button', { name: 'Given', exact: true }).first().click()
  await page.getByRole('button', { name: 'Yes, given' }).click()
  await page.getByText('Given by Test Nurse One').waitFor()

  step('A reading out of range is refused; a normal one saves')
  await page.getByRole('button', { name: '+ Take new readings' }).click()
  // Vital signs are picked from a list (2026-11-16); a value outside it is
  // typed with Other. The screen names the reading the database would
  // refuse before saving (request 248), and the database still checks it.
  await page.getByLabel('Temperature °C').click()
  await page.getByLabel('Type to find').fill('50')
  await page.getByRole('option', { name: 'Other: use "50"' }).click()
  await page.getByRole('button', { name: 'Save readings' }).click()
  await page.getByText('Temperature must be between 30 and 45.').waitFor()
  await page.getByLabel('Temperature °C').click()
  await page.getByLabel('Type to find').fill('36.8')
  await page.getByRole('option', { name: '36.8', exact: true }).click()
  await page.getByRole('button', { name: 'Save readings' }).click()
  await page.getByText('Taken by Test Nurse One').waitFor()

  // A vital sign with no box: typed once with Other, saved as a reading.
  step('She records an Other vital sign, and it shows')
  await page.getByRole('button', { name: '+ Take new readings' }).click()
  await page.getByRole('button', { name: '+ Other vital sign' }).click()
  await page.getByLabel('Name of the vital sign').fill('Blood sugar')
  await page.getByLabel('Unit (optional)').fill('mmol/L')
  await page.getByRole('button', { name: 'Add vital sign' }).click()
  await page.getByLabel('Blood sugar (mmol/L)').fill('5.4')
  await page.getByRole('button', { name: 'Save readings' }).click()
  await page.getByText('Blood sugar: 5.4 mmol/L').waitFor()

  step('She voids the dose with a reason; it stays, crossed out')
  const dose = page.locator('#record-doses')
  await dose.getByRole('button', { name: 'Void' }).click()
  await dose.getByRole('button', { name: 'Entered by mistake' }).click()
  await dose.getByRole('button', { name: 'Void' }).click()
  await dose.getByText('Voided by Test Nurse One: Entered by mistake').waitFor()

  step('A refresh shows everything still there')
  await page.reload()
  await page.getByText('Allergic to: Penicillin (severe)').waitFor()
  await page.getByRole('button', { name: 'Correct or add a dose' }).click()
  await page.getByText('Given by Test Nurse One').waitFor()
  await page.getByText('Voided by Test Nurse One: Entered by mistake').waitFor()
  await shot(page, 'medical-record')

  step('Call attention: the front desk is already signed in on a second screen')
  // Give the live line a moment to connect before the call goes.
  await desk.waitForTimeout(2000)

  step('Nurse One rings Front Desk in two taps; it says Sent')
  await page.getByRole('button', { name: 'Call attention' }).first().click()
  await page.getByRole('button', { name: /^Front Desk/ }).click()
  await page.getByText('Sent', { exact: true }).waitFor()

  step('The front desk screen gets the card live, without a refresh')
  await desk.getByText('Consultant Room 1 needs Front Desk').waitFor({ timeout: 15000 })
  const attentionCard = desk.getByRole('status').filter({ hasText: 'needs Front Desk' })
  await attentionCard.getByText(/Test Nurse One · \d\d:\d\d/).waitFor()

  step('A second tap at once sends nothing new')
  await page.waitForTimeout(3500)
  await page.getByRole('button', { name: /^Front Desk/ }).click()
  await page.getByText('Already sent').waitFor()
  await page.keyboard.press('Escape')

  step('The front desk closes the card with X, and both stay closed after a refresh')
  await attentionCard.getByRole('button', { name: 'Close' }).click()
  // A fresh load of Home (the desk is on the patient's screen by now).
  await desk.goto(`${APP}/`)
  await expectHome(desk, 'Test Desk One')
  await desk.waitForTimeout(1500)
  if (await desk.getByText('Consultant Room 1 needs Front Desk').count()) {
    throw new Error('A closed call came back after a refresh')
  }
  if (await desk.getByText('Call patient', { exact: true }).count()) {
    throw new Error('A closed Call patient card came back after a refresh')
  }

  step('Lab: Nurse One requests a malaria test from the record, for payment')
  await page.getByRole('link', { name: 'Request lab' }).first().click()
  await page.getByRole('heading', { name: 'Request lab test' }).waitFor()
  await page.getByRole('button', { name: 'Malaria Parasite (MP)' }).click()
  await page.getByRole('button', { name: 'Send request' }).click()
  await page
    .getByText('Sent to the Lab, and to the Front Desk for payment: Malaria Parasite (MP).')
    .waitFor()

  // Request 251: the same test again for the same patient warns first.
  step('Lab: the same test again shows a warning; Cancel sends nothing and keeps the form')
  // The database keeps an identical request inside 30 seconds as one (the
  // double tap guard), so the walk sends the second one after that.
  const firstSentAt = Date.now()
  const requestPage = page.url()
  await page.goto(requestPage)
  await page.getByRole('heading', { name: 'Request lab test' }).waitFor()
  await page.getByRole('button', { name: 'Malaria Parasite (MP)' }).click()
  await page.getByRole('button', { name: 'Send request' }).click()
  await page.getByText('Malaria Parasite (MP) was already requested for this patient at').waitFor()
  await shot(page, 'lab-same-warning')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Send request' }).waitFor()
  if (await page.getByText('Sent to the Lab').count()) {
    throw new Error('Cancel on the warning still sent the request')
  }

  step('Lab: Send anyway sends it')
  await page.waitForTimeout(Math.max(0, 31000 - (Date.now() - firstSentAt)))
  await page.getByRole('button', { name: 'Send request' }).click()
  await page.getByRole('button', { name: 'Send anyway' }).click()
  await page
    .getByText('Sent to the Lab, and to the Front Desk for payment: Malaria Parasite (MP).')
    .waitFor()

  step('Lab: the front desk is warned of the same test on two requests, and takes each')
  await desk.reload()
  await desk.getByText('Lab tests to pay for').waitFor()
  await desk.getByText('Asked by Test Nurse One').first().waitFor()
  await desk.getByRole('button', { name: 'Take payment' }).first().click()
  await desk.getByText('Check before taking payment twice.').waitFor()
  await shot(desk, 'lab-pay-warning')
  // Cancel first: no price form opens.
  await desk.getByRole('button', { name: 'Cancel', exact: true }).click()
  if (await desk.getByRole('button', { name: /^Record payment/ }).count()) {
    throw new Error('Cancel on the payment warning still opened the price form')
  }
  await desk.getByRole('button', { name: 'Take payment' }).first().click()
  await desk.getByRole('button', { name: 'Take payment anyway' }).click()
  // One price box per test; the app shows the total on the button.
  await desk.getByLabel('Malaria Parasite (MP)').fill('2,000')
  await desk.getByRole('button', { name: 'POS' }).click()
  await desk.getByRole('button', { name: 'Record payment · ₦2,000' }).click()
  // The second one: the first is paid now, and the warning says so.
  await desk.getByRole('button', { name: 'Take payment' }).first().click()
  await desk.getByText(/paid\). Check before taking payment twice\./).waitFor()
  await desk.getByRole('button', { name: 'Take payment anyway' }).click()
  await desk.getByLabel('Malaria Parasite (MP)').fill('2,000')
  await desk.getByRole('button', { name: 'POS' }).click()
  await desk.getByRole('button', { name: 'Record payment · ₦2,000' }).click()
  await desk.getByText('Nothing waiting for payment.').waitFor()
  await desk.reload()
  await desk.getByText('Nothing waiting for payment.').waitFor()
  await shot(desk, 'lab-paid')

  step('Lab: the record shows the test awaiting its result')
  await page.getByRole('link', { name: 'Open the record' }).click()
  await page.getByText('Awaiting test').first().waitFor()

  step('A family: its details first, then its first member, saved together')
  await desk.goto(new URL('/patients/register/', desk.url()).href)
  await desk.getByRole('heading', { name: 'Register patient' }).waitFor()
  await desk.getByLabel('Category').selectOption('family')
  await desk.getByLabel('Family name (surname)').fill('Madeupson')
  await desk.getByLabel('Address').first().fill('7 Made Up Close')
  await desk.getByRole('button', { name: 'Add family member' }).click()
  await desk.getByLabel('Full name').first().fill('Made Up Member D')
  await desk.getByLabel('Date of birth').fill('1990-06-01')
  await desk.getByRole('button', { name: 'Save family and member' }).click()
  await desk.getByText('Family registered').waitFor()
  await desk.getByText(/Madeupson family · FAM-\d{6}/).waitFor()
  await shot(desk, 'family-registered')

  step('The next member joins without a card fee')
  await desk.getByRole('button', { name: 'Add another family member' }).click()
  await desk.getByText('Adding to family').waitFor()
  await desk.getByText('The family card covers this member. No card fee.').waitFor()
  await desk.close()

  step('Home now shows the new patient waiting in her room')
  await page.getByRole('link', { name: 'Home' }).click()
  await page.getByText('Patient queue · Consultant Room 1').waitFor()
  const queue = page.locator('#queue')
  await queue.getByText('Made Up Patient C').waitFor()
  await queue.getByText('Note: New today').waitFor()
  await queue
    .getByText(/waiting \d+ min/)
    .first()
    .waitFor()

  step('A refresh keeps her signed in and unlocked')
  await page.reload()
  await expectHome(page, 'Test Nurse One')

  step('Lock screen, a wrong PIN, then the right PIN')
  await openMenuItem(page, 'Lock screen')
  await page.getByText('Tap anywhere to unlock').waitFor()
  await shot(page, 'locked-idle')
  await openLockCard(page)
  await shot(page, 'lock-card')
  await typeDigits(page, 'Your PIN', '0000')
  await page.getByText('That PIN is not right. Try again.').waitFor()
  await pinCheckDone(page)
  await shot(page, 'lock-wrong-pin')
  await typeDigits(page, 'Your PIN', '4821')
  await expectHome(page, 'Test Nurse One')

  step('A refresh while locked stays locked')
  await openMenuItem(page, 'Lock screen')
  await page.getByText('Tap anywhere to unlock').waitFor()
  await page.reload()
  await page.getByText('Tap anywhere to unlock').waitFor()

  step('Switching the lock off on the phone itself does not open the app (request 328)')
  // The attack found on 2026-12-15: edit the phone's storage to say
  // "unlocked". The database still knows the PIN was not typed, refuses
  // with 423, and the PIN screen comes back.
  await page.waitForTimeout(1000)
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('rhema-device-accounts') ?? '[]')
    for (const account of list) {
      account.locked = false
      account.lastActive = Date.now()
    }
    localStorage.setItem('rhema-device-accounts', JSON.stringify(list))
  })
  await page.reload()
  await page.getByText('Tap anywhere to unlock').waitFor({ timeout: 20000 })
  await shot(page, 'lock-after-storage-edit')

  step('Nurse Two signs in on the same device')
  await openLockCard(page)
  await page.getByRole('button', { name: 'Sign in as someone else' }).click()
  await page.getByText('Tap your name, then type your PIN.').waitFor()
  await shot(page, 'choose-account')
  await page.getByRole('button', { name: 'Sign in with a different account' }).click()
  await signInWithCode(page, 'nurse2@test.rhema')
  await choosePin(page, '1111')
  await expectHome(page, 'Test Nurse Two')

  step('Nurse One taps her own name at the lock screen and uses her own PIN')
  await openMenuItem(page, 'Lock screen')
  await openLockCard(page)
  await page.getByText('Not you? Tap your name.').waitFor()
  await shot(page, 'lock-shared-desk')
  await page.getByRole('button', { name: /Test Nurse One/ }).click()
  await page.getByText('Welcome back, Test Nurse One').waitFor()
  await typeDigits(page, 'Your PIN', '4821')
  await expectHome(page, 'Test Nurse One')

  step('Nurse One signs out; Nurse Two is still remembered')
  await openMenuItem(page, 'Sign out')
  await page.getByText('Tap your name, then type your PIN.').waitFor()
  await page.getByRole('button', { name: /Test Nurse Two/ }).waitFor()
  if (await page.getByRole('button', { name: /Test Nurse One/ }).count()) {
    throw new Error('Nurse One is still listed after signing out')
  }

  step('Forgot PIN? goes to Confirm it is you, and Back returns to the PIN')
  await page.getByRole('button', { name: /Test Nurse Two/ }).click()
  await openLockCard(page)
  await page.getByRole('button', { name: 'Forgot PIN?' }).click()
  await page.getByRole('heading', { name: 'Confirm it is you' }).waitFor()
  await shot(page, 'pin-forgot')
  await page.getByRole('button', { name: 'Back to the PIN' }).click()
  await openLockCard(page)
  await page.getByText('Welcome back, Test Nurse Two').waitFor()

  step('Five wrong PINs go straight to Confirm it is you (request 259)')
  for (let i = 0; i < 4; i++) {
    await typeDigits(page, 'Your PIN', '9999')
    await page.getByText('That PIN is not right. Try again.').waitFor()
    await pinCheckDone(page)
  }
  await typeDigits(page, 'Your PIN', '9999')
  await page.getByText('The PIN was wrong 5 times.').waitFor()
  await page.getByRole('heading', { name: 'Confirm it is you' }).waitFor()
  await shot(page, 'pin-locked-out')

  step('Another email is refused; her own email gets a code; she chooses a new PIN')
  await page.getByLabel('Work email').fill('someone@test.rhema')
  await page.getByRole('button', { name: 'Send me a code' }).click()
  await page.getByText('That is not the email Test Nurse Two was invited with.').waitFor()
  await signInWithCode(page, 'nurse2@test.rhema')
  await choosePin(page, '3690')
  await expectHome(page, 'Test Nurse Two')

  step('The new PIN unlocks, so the lock is cleared')
  await openMenuItem(page, 'Lock screen')
  await openLockCard(page)
  await typeDigits(page, 'Your PIN', '3690')
  await expectHome(page, 'Test Nurse Two')

  // ===== 4. Discharge and the debts, with a doctor (requests 260, 273, 276) =====
  step('A doctor signs in on a third screen')
  const doctor = await browser.newPage({ viewport: { width: 390, height: 844 } })
  doctor.on('pageerror', (error) => problems.push(`doctor: ${error.message}`))
  await doctor.goto(`${APP}/sign-in/`)
  await signInWithCode(doctor, 'doctor1@test.rhema')
  await choosePin(doctor, '4821')
  await expectHome(doctor, 'Test Doctor One')

  const PAID = process.env.PAID_ID
  const OWING = process.env.OWING_ID
  if (!PAID || !OWING) throw new Error('The two made up inpatients were not set up')

  step(
    'The doctor discharges the patient who has paid: Yes, the bill, a wrong PIN, then the right one',
  )
  await doctor.goto(`${APP}/patients/?p=${PAID}`)
  await doctor.getByText('Inpatient', { exact: true }).first().waitFor()
  await doctor.getByRole('button', { name: 'Discharge', exact: true }).click()
  await doctor.getByRole('heading', { name: 'Discharge this patient?' }).waitFor()
  await shot(doctor, 'discharge-ask')
  await doctor.getByRole('button', { name: 'Yes', exact: true }).click()
  await doctor.getByText('Nothing owed').waitFor()
  await shot(doctor, 'discharge-bill-paid')
  await doctor.getByRole('button', { name: 'Complete the discharge' }).click()
  await doctor.getByRole('heading', { name: 'Type your PIN' }).waitFor()
  await typeDigits(doctor, 'Your PIN', '0000')
  await doctor.getByText('That PIN is not right. Try again.').waitFor()
  await typeDigits(doctor, 'Your PIN', '4821')
  await doctor.getByText('Outpatient', { exact: true }).first().waitFor()

  step('A refresh keeps it saved: the patient is an outpatient now')
  await doctor.reload()
  await doctor.getByText('Outpatient', { exact: true }).first().waitFor()

  step('The patient who owes: only Discharge on credit is offered, then the PIN')
  await doctor.goto(`${APP}/patients/?p=${OWING}`)
  await doctor.getByText('Inpatient', { exact: true }).first().waitFor()
  await doctor.getByRole('button', { name: 'Discharge', exact: true }).click()
  await doctor.getByRole('button', { name: 'Yes', exact: true }).click()
  await doctor.getByText('Still owed').waitFor()
  if ((await doctor.getByRole('button', { name: 'Complete the discharge' }).count()) > 0) {
    throw new Error('Complete the discharge was offered to a patient who owes')
  }
  await shot(doctor, 'discharge-bill-owing')
  await doctor.getByRole('button', { name: 'Discharge on credit' }).click()
  await typeDigits(doctor, 'Your PIN', '4821')
  await doctor.getByText('Outpatient', { exact: true }).first().waitFor()

  step('Outstanding balances lists the debt; one tap shows it; Write off the debt clears it')
  await openMenuItem(doctor, 'Outstanding balances')
  await doctor.getByRole('heading', { name: 'Outstanding balances' }).waitFor()
  await doctor.getByText('Made Up Owing Inpatient').first().waitFor()
  await shot(doctor, 'debts-list')
  await doctor.getByRole('button', { name: /Made Up Owing Inpatient/ }).click()
  await doctor.getByText('What was paid').waitFor()
  await shot(doctor, 'debt-detail')
  await doctor.getByRole('button', { name: 'Write off the debt' }).click()
  await typeDigits(doctor, 'Your PIN', '4821')
  await doctor.getByText('Made Up Owing Inpatient').first().waitFor({ state: 'detached' })

  step('The written off name stays off the list after a refresh')
  await doctor.reload()
  await doctor.getByRole('heading', { name: 'Outstanding balances' }).waitFor()
  await doctor.waitForTimeout(1500)
  if ((await doctor.getByText('Made Up Owing Inpatient').count()) > 0) {
    throw new Error('A written off debt came back on the list')
  }

  if (problems.length) throw new Error(`Page errors: ${problems.join(' | ')}`)
  console.log('E2E SIGN IN PASSED')
} catch (error) {
  await page.screenshot({ path: `${SHOTS}/zz-failure.png`, fullPage: true }).catch(() => {})
  console.error('E2E SIGN IN FAILED:', error.message)
  if (desk) {
    await desk.screenshot({ path: `${SHOTS}/zz-failure-desk.png`, fullPage: true }).catch(() => {})
    const deskScreen = await desk.innerText('body').catch(() => '')
    console.error('On the Front Desk screen at the time:\n' + deskScreen.slice(0, 1500))
  }
  const onScreen = await page.innerText('body').catch(() => '')
  console.error('On screen at the time:\n' + onScreen.slice(0, 1500))
  process.exitCode = 1
} finally {
  await browser.close()
}
