/*
 * The stock of one medicine: count, add, expiry and when it is low.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change a stock without saying what changed.
 */
'use client'

import { useState } from 'react'
import styles from '../../_parts/pharmacy.module.css'
import { moveStock, setStockSettings, type MedicineLine } from '@/lib/medicines/medicines'
import SearchSelect from '@/components/options/SearchSelect'
import type { SupabaseClient } from '@supabase/supabase-js'
import { quantityWrong } from '@/lib/forms/wrong'

// ===== Stock for one line (request 214, 2026-11-16) =====
// The unit it is sold in, the level that warns, and the count: add new stock,
// or correct the count (recount, expired, damaged). Every change is kept.
const UNITS = [
  'tablet',
  'capsule',
  'sachet',
  'bottle',
  'vial',
  'ampoule',
  'tube',
  'pack',
  'strip',
  'piece',
  'bag',
]

export function StockEditor({
  client,
  line,
  onDone,
}: {
  client: SupabaseClient
  line: MedicineLine
  onDone: () => Promise<void>
}) {
  const [unit, setUnit] = useState(line.unit ?? '')
  const [low, setLow] = useState(line.low_level !== null ? String(line.low_level) : '')
  const [added, setAdded] = useState('')
  // The new stock's expiry date (request 219c); optional.
  const [expires, setExpires] = useState('')
  const [count, setCount] = useState('')
  const [why, setWhy] = useState('correction')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const now = line.in_stock !== null ? Number(line.in_stock) : null

  async function act(job: () => Promise<string | null>) {
    setBusy(true)
    setProblem(null)
    const answer = await job()
    setBusy(false)
    if (answer) setProblem(answer)
    else await onDone()
  }

  return (
    <div className={styles.stockBox}>
      <b>
        Stock of {line.name} {line.strength ?? ''}:{' '}
        {now === null ? 'not counted yet' : `${now} ${line.unit ?? ''}`}
      </b>
      <div className={styles.stockGrid}>
        <div>
          <label htmlFor={`unit-${line.id}`}>Sold as</label>
          <SearchSelect
            id={`unit-${line.id}`}
            value={unit}
            placeholder="Choose the unit"
            options={UNITS.map((word) => ({ value: word, label: word }))}
            onChange={setUnit}
            onOther={(typed) => typed && setUnit(typed)}
          />
        </div>
        <div>
          <label htmlFor={`low-${line.id}`}>Warn me below</label>
          <input
            id={`low-${line.id}`}
            className={styles.input}
            inputMode="decimal"
            placeholder="e.g. 20"
            aria-invalid={quantityWrong(low) ? 'true' : undefined}
            value={low}
            onChange={(event) => setLow(event.target.value.replace(/[^\d.]/g, ''))}
          />
          {quantityWrong(low) ? (
            <small className={styles.error}>Type a number, like 20.</small>
          ) : null}
        </div>
      </div>
      <button
        className={`${styles.button} ${styles.small}`}
        disabled={busy}
        onClick={() =>
          act(() => setStockSettings(client, line.id, unit, low === '' ? null : Number(low)))
        }
      >
        Save unit and warning
      </button>

      <div className={styles.stockGrid}>
        <div>
          <label htmlFor={`add-${line.id}`}>New stock arrived</label>
          <input
            id={`add-${line.id}`}
            className={styles.input}
            inputMode="decimal"
            placeholder="e.g. 200"
            aria-invalid={quantityWrong(added, 0.01) ? 'true' : undefined}
            value={added}
            onChange={(event) => setAdded(event.target.value.replace(/[^\d.]/g, ''))}
          />
          {quantityWrong(added, 0.01) ? (
            <small className={styles.error}>Type how many arrived, like 200.</small>
          ) : null}
        </div>
        <div>
          <label htmlFor={`expires-${line.id}`}>Expiry date (optional)</label>
          <input
            id={`expires-${line.id}`}
            className={styles.input}
            type="date"
            value={expires}
            onChange={(event) => setExpires(event.target.value)}
          />
        </div>
        <button
          className={`${styles.button} ${styles.small}`}
          disabled={busy || !(Number(added) > 0)}
          onClick={() =>
            act(() => moveStock(client, line.id, Number(added), 'restock', null, expires || null))
          }
        >
          Add to stock
        </button>
      </div>

      <div className={styles.stockGrid}>
        <div>
          <label htmlFor={`count-${line.id}`}>Correct the count to</label>
          <input
            id={`count-${line.id}`}
            className={styles.input}
            inputMode="decimal"
            placeholder={now === null ? 'e.g. 150' : String(now)}
            aria-invalid={quantityWrong(count) ? 'true' : undefined}
            value={count}
            onChange={(event) => setCount(event.target.value.replace(/[^\d.]/g, ''))}
          />
          {quantityWrong(count) ? (
            <small className={styles.error}>Type a number, like 150.</small>
          ) : null}
        </div>
        <div>
          <label htmlFor={`why-${line.id}`}>Why</label>
          <select
            id={`why-${line.id}`}
            className={styles.input}
            value={why}
            onChange={(event) => setWhy(event.target.value)}
          >
            <option value="correction">Recount</option>
            <option value="expired">Expired</option>
            <option value="damaged">Damaged</option>
          </select>
        </div>
        <button
          className={`${styles.button} ${styles.small}`}
          disabled={busy || count === '' || Number(count) === (now ?? 0)}
          onClick={() =>
            act(() => moveStock(client, line.id, Number(count) - (now ?? 0), why, null))
          }
        >
          Correct the count
        </button>
      </div>
      {problem ? <p className={styles.error}>{problem}</p> : null}
    </div>
  )
}
