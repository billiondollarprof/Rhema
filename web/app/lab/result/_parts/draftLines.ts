/*
 * The tests being entered, as data, before they are saved.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import { LAB_SECTIONS, composeResult, findLabTest } from '@/lib/lab/catalogue'
import { type SelectOption } from '@/components/options/SearchSelect'
import { type ReadyFile } from '@/lib/lab/files'

// Every test on the lab menu, under its section, for a walk in result.
export const MENU_OPTIONS: SelectOption[] = LAB_SECTIONS.flatMap((section) =>
  section.tests.map((test) => ({
    value: test.name,
    label: test.name,
    group: section.name,
    also: test.also,
  })),
)

// file: a photo (already shrunk) or PDF chosen for this test, sent when
// Result ready is tapped.
// values: what was filled in each box of a test on the lab menu, by box name.
// sent: the boxes sent before, by box name, shown but not open (request 309c).
// later: with boxes still empty, true when the rest come later, false when
// they stay empty, null before the Lab has said.
export type Line = {
  test: string
  result: string
  values: Record<string, string>
  file?: ReadyFile
  sent?: Record<string, string>
  later?: boolean | null
}

// What a draft keeps of a line: the words and the choice. A file is not
// kept, and the boxes sent come from the database each time.
export type DraftLine = Pick<Line, 'test' | 'result' | 'values' | 'later'>

// The same test, whatever the capitals and spaces.
export const sameTest = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase()

// The words saved for one test: the boxes written out, then the comment.
export function resultText(line: Line): string {
  const menu = findLabTest(line.test)
  return menu ? composeResult(menu, line.values, line.result) : line.result.trim()
}
