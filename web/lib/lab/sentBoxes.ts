/*
 * lib/lab/sentBoxes.ts: which boxes of a test on the lab menu were already
 * sent, read back from the result words saved before.
 *
 * Why: Anthony, 2026-12-09 (request 309c): a Full Blood Count sent with only
 * its PCV box must show PCV as sent and leave the other boxes open, so the
 * Lab fills only what is left. Each box is saved as one line,
 * "Name: value unit (normal range)" (composeResult in catalogue.ts), so the
 * line tells which box it was and what was in it.
 *
 * Never: guess. A line that does not start with a box's own name is not
 * that box.
 */
import type { LabTest } from './catalogue'

// ===== 1. The boxes already sent, by box name, with the value as typed =====
// texts: the words of every result sent for this test, not cancelled.
export function sentBoxes(test: LabTest, texts: string[]): Record<string, string> {
  const found: Record<string, string> = {}
  // Every line of every result sent, one by one.
  const lines = texts.flatMap((text) => text.split('\n'))
  for (const field of test.fields) {
    const start = `${field.name}: `
    const line = lines.find((one) => one.startsWith(start))
    if (!line) continue
    let value = line.slice(start.length)
    // Take off the range, then the unit, which composeResult added.
    if (field.range && value.endsWith(` (normal ${field.range})`)) {
      value = value.slice(0, -` (normal ${field.range})`.length)
    }
    if (field.unit && !field.choices && value.endsWith(` ${field.unit}`)) {
      value = value.slice(0, -` ${field.unit}`.length)
    }
    if (value.trim()) found[field.name] = value.trim()
  }
  return found
}

// ===== 2. The boxes still empty: not sent before and not filled now =====
export function boxesLeft(
  test: LabTest,
  sent: Record<string, string>,
  values: Record<string, string>,
): string[] {
  return test.fields
    .map((field) => field.name)
    .filter((name) => !sent[name] && !(values[name] ?? '').trim())
}
