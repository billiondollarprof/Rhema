/*
 * One medicine of the list: its strengths, its stock, and changing it.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { MedicineName } from '@/lib/medicines/medicines'
import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../../_parts/pharmacy.module.css'
import { addMedicine, stockWords, updateMedicine } from '@/lib/medicines/medicines'
import { StockEditor } from './StockEditor'
import type { Dispatch, SetStateAction } from 'react'

export function ListEntry({
  entry,
  editing,
  editName,
  setEditName,
  editStrength,
  setEditStrength,
  busy,
  run,
  client,
  setEditing,
  setStockFor,
  stockFor,
  reload,
  addingTo,
  tab,
  moreStrength,
  setMoreStrength,
  setAddingTo,
}: {
  entry: MedicineName
  editing: number | null
  editName: string
  setEditName: Dispatch<SetStateAction<string>>
  editStrength: string
  setEditStrength: Dispatch<SetStateAction<string>>
  busy: boolean
  run: (job: () => Promise<string | null>) => Promise<void>
  client: SupabaseClient
  setEditing: Dispatch<SetStateAction<number | null>>
  setStockFor: Dispatch<SetStateAction<number | null>>
  stockFor: number | null
  reload: () => Promise<void>
  addingTo: string | null
  tab: 'item' | 'medicine'
  moreStrength: string
  setMoreStrength: Dispatch<SetStateAction<string>>
  setAddingTo: Dispatch<SetStateAction<string | null>>
}) {
  return (
    <div key={entry.name} className={styles.listName}>
      <b>{entry.name}</b>
      {entry.strengths.map((line) =>
        editing === line.id ? (
          <div key={line.id} className={styles.lineRow}>
            <div className={styles.editRow}>
              <input
                className={styles.input}
                aria-label="Name"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
              />
              <input
                className={styles.input}
                aria-label="Strength"
                value={editStrength}
                onChange={(event) => setEditStrength(event.target.value)}
              />
            </div>
            <button
              className={`${styles.button} ${styles.primary} ${styles.small}`}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await updateMedicine(client, line.id, {
                    name: editName.trim(),
                    strength: editStrength.trim() || null,
                  })
                  if (!result) setEditing(null)
                  return result
                })
              }
            >
              Save
            </button>
            <button className={`${styles.button} ${styles.small}`} onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        ) : (
          <div key={line.id} className={styles.lineRow}>
            <span>{line.strength ?? 'No strength'}</span>
            {/* Stock (request 214): how many are left, or not counted. */}
            <span
              className={`${styles.tag} ${
                line.in_stock !== null && Number(line.in_stock) <= Number(line.low_level ?? 0)
                  ? styles.tagWarn
                  : ''
              }`}
            >
              {stockWords(line) ?? 'Stock not counted'}
            </span>
            {line.source === 'starter' ? (
              <span className={`${styles.tag} ${styles.tagWarn}`}>Starter</span>
            ) : null}
            {line.kind === 'item' ? <span className={styles.tag}>Supply</span> : null}
            <button
              className={`${styles.button} ${styles.small}`}
              disabled={busy}
              onClick={() => {
                setEditing(line.id)
                setEditName(line.name)
                setEditStrength(line.strength ?? '')
              }}
            >
              Edit
            </button>
            <button
              className={`${styles.button} ${styles.small}`}
              disabled={busy}
              onClick={() => run(() => updateMedicine(client, line.id, { is_active: false }))}
            >
              Switch off
            </button>
            <button
              className={`${styles.button} ${styles.small}`}
              disabled={busy}
              onClick={() => setStockFor(stockFor === line.id ? null : line.id)}
            >
              Stock
            </button>
            {stockFor === line.id ? (
              <StockEditor
                client={client}
                line={line}
                onDone={async () => {
                  setStockFor(null)
                  await reload()
                }}
              />
            ) : null}
          </div>
        ),
      )}
      {/* ----- Another strength or size for this name (request 231) ----- */}
      {addingTo === entry.name ? (
        <div className={styles.lineRow}>
          <input
            className={styles.input}
            aria-label={`New ${tab === 'medicine' ? 'strength' : 'size'} for ${entry.name}`}
            placeholder={tab === 'medicine' ? 'e.g. 800 mg tablet' : 'e.g. 3 ml'}
            maxLength={60}
            autoFocus
            value={moreStrength}
            onChange={(event) => setMoreStrength(event.target.value)}
          />
          <button
            className={`${styles.button} ${styles.primary} ${styles.small}`}
            disabled={busy || !moreStrength.trim()}
            onClick={() =>
              run(async () => {
                const result = await addMedicine(client, entry.name, moreStrength.trim(), tab)
                if (!result) {
                  setAddingTo(null)
                  setMoreStrength('')
                }
                return result
              })
            }
          >
            Save
          </button>
          <button
            className={`${styles.button} ${styles.small}`}
            onClick={() => {
              setAddingTo(null)
              setMoreStrength('')
            }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          className={`${styles.button} ${styles.small} ${styles.addMore}`}
          disabled={busy}
          onClick={() => {
            setAddingTo(entry.name)
            setMoreStrength('')
          }}
        >
          {tab === 'medicine' ? '+ Add another strength' : '+ Add another size'}
        </button>
      )}
    </div>
  )
}
