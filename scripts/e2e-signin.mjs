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
 *
 * Its pieces are in e2e/ (request 363, 2026-12-23).
 */
import { chromium } from 'playwright'
import {
  shot,
  step,
  latestCode,
  clearMailbox,
  typeDigits,
  signInWithCode,
  choosePin,
  expectHome,
  openMenuItem,
  APP,
  SHOTS,
} from './e2e/helpers.mjs'
import { recordWalk } from './e2e/record.mjs'
import { locksWalk } from './e2e/locks.mjs'
import { dischargeWalk } from './e2e/discharge.mjs'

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

  await recordWalk(page)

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
  // In a consulting room a nurse sets prices. This one goes without (368).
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
  // This one with a price.
  await page.getByRole('textbox', { name: 'Malaria Parasite (MP)' }).fill('2,000')
  await page.getByText('Total ₦2,000').waitFor()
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
  // One came with a price. For the other, that price is suggested (368).
  const lastUsed = desk.getByText('Last price used', { exact: true })
  await desk.getByRole('button', { name: 'Record payment · ₦2,000' }).waitFor()
  let suggested = await lastUsed.count()
  await desk.getByRole('button', { name: 'POS', exact: true }).click()
  await desk.getByRole('button', { name: 'Record payment · ₦2,000' }).click()
  // The second one: the first is paid now, and the warning says so.
  await desk.getByRole('button', { name: 'Take payment' }).first().click()
  await desk.getByText(/paid\). Check before taking payment twice\./).waitFor()
  await desk.getByRole('button', { name: 'Take payment anyway' }).click()
  await desk.getByRole('button', { name: 'POS', exact: true }).click()
  suggested += await lastUsed.count()
  if (suggested !== 1) throw new Error(`Last price used shows on ${suggested} of the 2 requests`)
  await desk.getByRole('button', { name: 'Record payment · ₦2,000' }).click()
  await desk.getByText('Nothing waiting for payment.').waitFor()
  await desk.reload()
  await desk.getByText('Nothing waiting for payment.').waitFor()
  await shot(desk, 'lab-paid')

  // Request 365: a part payment on a bill, and it is still there after a refresh.
  step('A bill: its amount cannot be typed over, and a deposit is taken on it')
  const owing = desk.locator('#bills [class*=entry]').filter({ hasText: 'Made Up Owing Inpatient' })
  await owing.first().getByRole('button', { name: 'Take deposit' }).click()
  await owing.first().getByLabel('Deposit', { exact: true }).fill('5,000')
  await owing.first().getByRole('button', { name: 'POS', exact: true }).click()
  await owing.first().getByRole('button', { name: 'Record deposit' }).click()
  await desk.locator('#bills').getByText('Payment saved.').waitFor()
  await desk.reload()
  await owing.first().getByRole('button', { name: 'Take payment' }).click()
  await owing
    // On admission: 80,000 less the 50,000 paid before and this 5,000.
    .getByRole('button', { name: 'Record payment · ₦25,000' })
    .first()
    .waitFor()
  if (await owing.locator('input').count()) {
    throw new Error("The Front Desk could type over a bill's amount")
  }
  await shot(desk, 'bill-deposit')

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

  await locksWalk(page)

  // ===== 4. Discharge and the debts, with a doctor (requests 260, 273, 276) =====
  await dischargeWalk(browser, problems)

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
