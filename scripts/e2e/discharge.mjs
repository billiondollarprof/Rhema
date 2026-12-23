/*
 * scripts/e2e/discharge.mjs: discharge and the debts, with a doctor (requests 260,
 * 273 and 276).
 *
 * Why: split from scripts/e2e-signin.mjs, which had grown past 500 lines
 *      (request 363, 2026-12-23). That file runs the parts in order.
 * Never: point it at the hospital's testing or live project.
 */
import {
  shot,
  step,
  typeDigits,
  signInWithCode,
  choosePin,
  expectHome,
  openMenuItem,
  APP,
} from './helpers.mjs'

export async function dischargeWalk(browser, problems) {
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
}
