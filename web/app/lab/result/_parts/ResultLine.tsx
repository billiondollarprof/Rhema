/*
 * One test being entered: its boxes, its file, or for later.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../../_parts/lab.module.css'
import resultStyles from '../../_parts/results.module.css'
import { type LabRequest } from '@/lib/lab/lab'
import { findLabTest, type LabTest } from '@/lib/lab/catalogue'
import SearchSelect from '@/components/options/SearchSelect'
import { addOption } from '@/lib/options/options'
import { type ReadyFile } from '@/lib/lab/files'
import { type Line, MENU_OPTIONS } from './draftLines'
import { ResultBoxes } from './ResultBoxes'
import { AttachFile } from './AttachFile'

export function ResultLine({
  index,
  request,
  line,
  change,
  client,
  added,
  setValue,
  addChoice,
  setFile,
  asking,
  left,
  setLater,
}: {
  index: number
  request: LabRequest | null | undefined
  line: Line
  change: (index: number, part: 'result' | 'test', value: string) => void
  client: SupabaseClient
  added: Record<string, string[]>
  setValue: (index: number, box: string, value: string) => void
  addChoice: (index: number, test: string, box: string, words: string) => Promise<void>
  setFile: (index: number, file: ReadyFile | undefined) => void
  asking: (line: Line) => boolean
  left: (line: Line) => string[]
  setLater: (index: number, later: boolean) => void
}) {
  return (
    <div key={index} className={styles.result}>
      {request ? (
        <b>{line.test}</b>
      ) : (
        <SearchSelect
          id={`test-${index}`}
          value={line.test}
          placeholder="Choose the test"
          options={MENU_OPTIONS}
          onChange={(name) => change(index, 'test', name)}
          onOther={(typed) => {
            change(index, 'test', typed)
            // A new test is saved for everybody (request 209a).
            if (client && typed.trim().length >= 2)
              void addOption(client, 'lab_test', typed.trim(), true)
          }}
        />
      )}
      {findLabTest(line.test) ? (
        <ResultBoxes
          test={findLabTest(line.test) as LabTest}
          at={index}
          values={line.values}
          sent={line.sent ?? {}}
          added={added}
          onChange={(box, value) => setValue(index, box, value)}
          onAdd={(box, words) => addChoice(index, line.test, box, words)}
        />
      ) : null}
      <textarea
        className={styles.input}
        aria-label={
          findLabTest(line.test)
            ? `Comment for ${line.test}`
            : `Result for ${line.test || 'this test'}`
        }
        placeholder={
          findLabTest(line.test)
            ? 'Comment (optional)'
            : line.file
              ? 'Result (optional with a file)'
              : 'Result'
        }
        maxLength={5000}
        value={line.result}
        onChange={(event) => change(index, 'result', event.target.value)}
      />
      <AttachFile
        label={line.test || 'this test'}
        file={line.file}
        onChange={(file) => setFile(index, file)}
      />
      {/* Boxes still empty: the rest later, or left empty
                        (request 309c). */}
      {asking(line) ? (
        <div className={resultStyles.later}>
          <span>
            {left(line).length === 1
              ? `1 box of ${line.test} is empty.`
              : `${left(line).length} boxes of ${line.test} are empty.`}
          </span>
          <div className={styles.chips}>
            <button
              type="button"
              className={styles.chip}
              aria-pressed={line.later === true}
              onClick={() => setLater(index, true)}
            >
              Send the rest later
            </button>
            <button
              type="button"
              className={styles.chip}
              aria-pressed={line.later === false}
              onClick={() => setLater(index, false)}
            >
              Leave them empty
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
