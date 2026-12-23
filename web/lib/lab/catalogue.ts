/*
 * lib/lab/catalogue.ts: every lab test the Laboratory does, by section, with
 * the boxes the Laboratory fills in for each one.
 *
 * Why: Anthony, 2026-11-16. First (request 196a) a standard menu from
 * general knowledge, "later when I bring the list, check if anyone is
 * missing... rewrite it the way our list is." Then (request 202) he sent the
 * Laboratory's own past reports. This file now follows that list: the
 * Laboratory's tests, its own order of fields, its units (mg/dl for the
 * chemistry) and its normal ranges, and its own result words (for example
 * "Trophozoites of P. falciparum seen (+)" and "Non reactive for HIV 1 & 2").
 * Tests the reports did not show are kept further down each section, so a
 * test the Laboratory adds later is already there.
 *
 * How it is used:
 *   - Request lab: the Laboratory's most asked tests are one tap away
 *     (COMMON_LAB_TESTS); every other test is in one drop down with a search
 *     box. A test that is not here is typed with Other.
 *   - Enter results: a test found here shows its own boxes (a number with
 *     its unit and normal range, or a pick such as Negative or +, always with
 *     Other to type something else). What is filled in is written as plain
 *     lines of text, which is what the record already shows. A test not found
 *     here keeps the one free text box.
 *
 * Never: decide a diagnosis. It only writes what the Laboratory entered,
 * with the unit and the normal range beside it. Marking a value above or
 * below its range is done in lib/lab/ranges.ts (request 219c).
 * Never: put anything about a real patient in this file.
 *
 * Its pieces are in catalogue/ (request 363, 2026-12-23).
 */

// ===== 1. Shapes =====
// A box for one value. A number has a unit; a pick has choices; anything
// else is a short line of text. A heading starts a group of boxes, such as
// "Sensitivity" or "Urinalysis", on the screen and in the result.
import { type LabTest } from './catalogue/types'
import { LAB_SECTIONS } from './catalogue/sections'

// Kept reachable from here, so nobody who uses them had to change.
export { type LabField, type LabTest, type LabSection } from './catalogue/types'
export { LAB_SECTIONS } from './catalogue/sections'

// The Laboratory's most asked tests, most asked first, one tap away on
// Request lab (counted from its own reports, 2026-11-16).
export const COMMON_LAB_TESTS = [
  'Antenatal Screening (ANC)',
  'PCV',
  'Malaria Parasite (MP)',
  'Widal Test',
  'Full Blood Count (FBC)',
  'RVS (HIV 1 & 2)',
  'Pregnancy Test',
  'Blood Group',
  'Urine M/C/S',
  'Urinalysis',
  'H. pylori',
  'Genotype',
]

// ===== 4. Finding a test =====
// Every test in one list, in section order.
export const ALL_LAB_TESTS: LabTest[] = LAB_SECTIONS.flatMap((section) => section.tests)

// The words a test is found by: its name and its other names, in small letters.
function wordsOf(test: LabTest): string[] {
  return [test.name, ...(test.also ?? [])].map((word) => word.toLowerCase())
}

// The test with exactly this name or other name, or undefined.
export function findLabTest(name: string): LabTest | undefined {
  const wanted = name.trim().toLowerCase()
  if (!wanted) return undefined
  return ALL_LAB_TESTS.find((test) => wordsOf(test).includes(wanted))
}

// The tests whose name, or other name, starts with what was typed (Anthony,
// 2026-11-17, request 220d: only those that start with the letters). "fb"
// finds Full Blood Count by its other name FBC.
export function searchLabTests(typed: string, limit = 12): LabTest[] {
  const wanted = typed.trim().toLowerCase()
  if (!wanted) return []
  return ALL_LAB_TESTS.filter((test) =>
    wordsOf(test).some((word) => word.startsWith(wanted)),
  ).slice(0, limit)
}

// ===== 5. Writing the boxes as the result text =====
// One line per filled box: "HB: 12.5 g/dl (normal M 14 to 18, F 12 to 14)".
// A heading ("Sensitivity:") goes before its group when the group has a
// filled box. Then the comment, if there is one.
export function composeResult(
  test: LabTest,
  values: Record<string, string>,
  comment: string,
): string {
  const lines: string[] = []
  // The test's fixed note goes first, once something is filled in.
  const anyFilled = test.fields.some((field) => (values[field.name] ?? '').trim())
  if (test.note && anyFilled) lines.push(`${test.note.heading}: ${test.note.text}`)
  let heading: string | null = null
  let headingWritten = false
  for (const field of test.fields) {
    if (field.heading) {
      heading = field.heading
      headingWritten = false
    }
    const value = (values[field.name] ?? '').trim()
    if (!value) continue
    if (heading && !headingWritten) {
      lines.push(`${heading}:`)
      headingWritten = true
    }
    let line = `${field.name}: ${value}`
    if (field.unit && !field.choices) line += ` ${field.unit}`
    if (field.range) line += ` (normal ${field.range})`
    lines.push(line)
  }
  if (comment.trim()) lines.push(`Comment: ${comment.trim()}`)
  return lines.join('\n')
}
