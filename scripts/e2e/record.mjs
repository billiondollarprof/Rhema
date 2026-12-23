/*
 * scripts/e2e/record.mjs: the medical record, as Nurse One.
 *
 * Why: split from scripts/e2e-signin.mjs, which had grown past 500 lines
 *      (request 363, 2026-12-23). That file runs the parts in order.
 * Never: point it at the hospital's testing or live project.
 */
import { shot, pickFrom, step } from './helpers.mjs'

export async function recordWalk(page) {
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
}
