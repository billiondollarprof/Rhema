/*
 * app/patients/_parts/ChangedLines.tsx: "Name: Ada Obi → Ada Okafor", one line
 * for each detail that changed.
 *
 * Why: request 373 (2026-12-27): "only the lines that changed will show, how
 * it was before and how it is now." The edit window and the log show the same.
 *
 * Never: show a line that did not change.
 */
import styles from './log.module.css'
import type { ChangedLine } from '@/lib/patients/edits'

export default function ChangedLines({ lines }: { lines: ChangedLine[] }) {
  return (
    <dl className={styles.lines}>
      {lines.map((line) => (
        <div key={line.label}>
          <dt>{line.label}</dt>
          <dd>
            <s>
              <span className={styles.unseen}>It was </span>
              {line.was}
            </s>
            <span aria-hidden="true"> → </span>
            <b>
              <span className={styles.unseen}>It is now </span>
              {line.became}
            </b>
          </dd>
        </div>
      ))}
    </dl>
  )
}
