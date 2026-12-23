/*
 * The boxes of one test, to fill in.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change a normal range.
 */
'use client'

import { Fragment, useState } from 'react'
import styles from '../../_parts/lab.module.css'
import resultStyles from '../../_parts/results.module.css'
import { type LabTest } from '@/lib/lab/catalogue'
import { markOf } from '@/lib/lab/ranges'
import SearchSelect from '@/components/options/SearchSelect'
import { choiceKey } from '@/lib/lab/addedChoices'

// ===== 3. The boxes for one test on the lab menu =====
// A pick list for a box with choices; a number box with its unit and usual
// range; a short line of text for anything else.
export function ResultBoxes({
  test,
  at,
  values,
  sent,
  added,
  onChange,
  onAdd,
}: {
  test: LabTest
  at: number
  values: Record<string, string>
  // Boxes sent before: shown with their value, not open (request 309c).
  sent: Record<string, string>
  added: Record<string, string[]>
  onChange: (box: string, value: string) => void
  onAdd: (box: string, words: string) => void
}) {
  // Picks where "Other" was chosen with nothing typed: they show a box to
  // type in, until "Back to the list" (request 202: "we always include Other").
  const [typing, setTyping] = useState<string[]>([])

  return (
    <div className={resultStyles.fields}>
      {/* The test's fixed note, such as the Widal significant titre value. */}
      {test.note ? (
        <div className={resultStyles.testNote}>
          <b>{test.note.heading}</b>
          <span>{test.note.text}</span>
        </div>
      ) : null}
      {test.fields.map((field, place) => {
        const id = `box-${at}-${place}`
        const value = values[field.name] ?? ''
        const typed = typing.includes(field.name)
        const sentValue = sent[field.name]
        if (sentValue) {
          // Sent before: the value, marked Sent, nothing to type.
          return (
            <Fragment key={field.name}>
              {field.heading ? <b className={resultStyles.fieldsHeading}>{field.heading}</b> : null}
              <div className={resultStyles.field}>
                <span className={resultStyles.sentLabel}>{field.name}</span>
                <div className={resultStyles.sentValue}>
                  <span>
                    {sentValue}
                    {field.unit && !field.choices ? ` ${field.unit}` : ''}
                  </span>
                  <small>Sent</small>
                </div>
              </div>
            </Fragment>
          )
        }
        return (
          <Fragment key={field.name}>
            {field.heading ? <b className={resultStyles.fieldsHeading}>{field.heading}</b> : null}
            <div className={resultStyles.field}>
              <label htmlFor={id}>{field.name}</label>
              {field.choices && !typed ? (
                <SearchSelect
                  id={id}
                  value={value}
                  options={[
                    ...field.choices,
                    ...(added[choiceKey(test.name, field.name)] ?? []).filter(
                      (word) => !field.choices?.includes(word),
                    ),
                  ].map((choice) => ({ value: choice, label: choice }))}
                  onChange={(next) => onChange(field.name, next)}
                  onOther={(words) => {
                    // Typed words are kept for this box, for everybody.
                    if (words) onAdd(field.name, words)
                    else setTyping([...typing, field.name])
                  }}
                />
              ) : (
                <div className={styles.unit}>
                  <input
                    id={id}
                    className={styles.input}
                    inputMode={field.unit && !field.choices ? 'decimal' : undefined}
                    maxLength={200}
                    value={value}
                    autoFocus={typed}
                    onChange={(event) => onChange(field.name, event.target.value)}
                    onBlur={() => {
                      // Words typed after Other are kept for this box.
                      if (typed && value.trim()) onAdd(field.name, value.trim())
                    }}
                  />
                  {field.unit && !field.choices ? <span>{field.unit}</span> : null}
                </div>
              )}
              {typed ? (
                <button
                  type="button"
                  className={resultStyles.linkButton}
                  onClick={() => setTyping(typing.filter((name) => name !== field.name))}
                >
                  Back to the list
                </button>
              ) : null}
              {field.range ? <small>Normal: {field.range}</small> : null}
              {/* Out of range as it is typed (request 219c, number 3), so a
                  slip of the finger shows at once. Ranges for men and women
                  are marked in the record, where the patient's sex is known. */}
              {field.range && markOf(`${field.name}: ${value} (normal ${field.range})`, null) ? (
                <small className={resultStyles.outOfRange}>
                  {markOf(`${field.name}: ${value} (normal ${field.range})`, null) === 'high'
                    ? '↑ Above the normal range'
                    : '↓ Below the normal range'}
                </small>
              ) : null}
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}
