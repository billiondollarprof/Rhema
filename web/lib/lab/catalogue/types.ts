/*
 * The shapes of the lab catalogue.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hold any code that runs.
 */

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
 */

// ===== 1. Shapes =====
// A box for one value. A number has a unit; a pick has choices; anything
// else is a short line of text. A heading starts a group of boxes, such as
// "Sensitivity" or "Urinalysis", on the screen and in the result.
export type LabField = {
  name: string
  unit?: string
  range?: string
  choices?: string[]
  heading?: string
}

export type LabTest = {
  name: string
  // Other names people search by, such as FBC or E/U/Cr, and old names.
  also?: string[]
  fields: LabField[]
  // A fixed note at the top of the test, on the screen and in the result,
  // such as the Widal "Significant titre value" (Anthony, 2026-11-16).
  note?: { heading: string; text: string }
}

export type LabSection = {
  name: string
  tests: LabTest[]
}
