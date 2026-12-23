/*
 * scripts/e2e/helpers.mjs: the settings and the small steps every part uses:
 * reading a code from the local mailbox, signing in, choosing a PIN.
 *
 * Why: split from scripts/e2e-signin.mjs, which had grown past 500 lines
 *      (request 363, 2026-12-23). That file runs the parts in order.
 * Never: point it at the hospital's testing or live project.
 */
import { mkdirSync } from 'node:fs'

// ===== 1. Settings from CI =====
export const APP = process.env.APP_URL ?? 'http://127.0.0.1:3000'
export const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
for (const address of [APP, MAILPIT]) {
  if (
    address.includes('supabase.co') ||
    address.includes('workers.dev') ||
    address.includes('rhemamedical.app')
  ) {
    throw new Error('Refusing: e2e only runs against local addresses')
  }
}
export const SHOTS = 'e2e-screens'
mkdirSync(SHOTS, { recursive: true })

// ===== 2. Helpers =====
let shotNumber = 0
export async function shot(page, name) {
  shotNumber += 1
  const file = `${SHOTS}/${String(shotNumber).padStart(2, '0')}-${name}`
  await page.screenshot({ path: `${file}-phone.png`, fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.screenshot({ path: `${file}-desktop.png`, fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
}

// Pick a line from the app's own drop down (SearchSelect, 2026-11-16): open
// the box by its label, then tap the line.
export async function pickFrom(page, label, line) {
  await page.getByLabel(label, { exact: true }).click()
  await page.getByRole('option', { name: line, exact: true }).click()
}

export function step(text) {
  console.log(`-- ${text}`)
}

// The newest sign in code sent to one email, from the local mailbox.
export async function latestCode(email) {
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

export async function clearMailbox() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' })
}

// Wait until the PIN card has finished checking (its button says Unlock
// again, not Checking).
export async function pinCheckDone(page) {
  await page.getByRole('button', { name: 'Unlock', exact: true }).waitFor()
}

// Type digits into the boxes, starting from the first one.
export async function typeDigits(page, label, digits) {
  await page.getByLabel(`${label}, digit 1`).click()
  await page.keyboard.type(digits, { delay: 40 })
}

export async function signInWithCode(page, email) {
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
export async function tickAgreementIfAsked(page) {
  await page.waitForFunction(() => {
    const box = document.querySelector('input[type=checkbox]')
    return !box || !box.disabled
  })
  const box = page.getByRole('checkbox')
  if (await box.count()) await box.click()
}

export async function choosePin(page, pin) {
  await page.getByText('Choose your PIN').waitFor()
  await tickAgreementIfAsked(page)
  await typeDigits(page, 'Choose your PIN', pin)
  await page.getByText('Type it again').waitFor()
  await typeDigits(page, 'Type your PIN again', pin)
}

export async function expectHome(page, name) {
  await page.getByText(`, ${name}`).first().waitFor()
  await page.getByText(name, { exact: true }).first().waitFor()
}

// Lock screen and Sign out sit behind the menu button (request 117).
export async function openMenuItem(page, words) {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('menuitem', { name: words }).click()
}

export async function openLockCard(page) {
  await page.getByText('Tap anywhere to unlock').waitFor()
  await page.getByRole('button', { name: 'Unlock' }).first().click()
  await page.getByText('Enter your 4 digit PIN to continue').waitFor()
}
