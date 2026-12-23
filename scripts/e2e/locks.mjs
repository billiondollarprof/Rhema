/*
 * scripts/e2e/locks.mjs: the lock screen, two people on one device, and a forgotten PIN.
 *
 * Why: split from scripts/e2e-signin.mjs, which had grown past 500 lines
 *      (request 363, 2026-12-23). That file runs the parts in order.
 * Never: point it at the hospital's testing or live project.
 */
import {
  shot,
  step,
  pinCheckDone,
  typeDigits,
  signInWithCode,
  choosePin,
  expectHome,
  openMenuItem,
  openLockCard,
} from './helpers.mjs'

export async function locksWalk(page) {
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
}
