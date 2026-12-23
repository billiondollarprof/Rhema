/*
 * One drug of a prescription: its name, dose, how often, how long.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { MedicineLine } from '@/lib/medicines/medicines'
import type { SupabaseClient } from '@supabase/supabase-js'
import MedicinePicker from '@/components/medicines/MedicinePicker'
import OptionSelect from '@/components/options/OptionSelect'
import styles from '../orders.module.css'
import { amountWrong } from '@/lib/prices/prices'
import { countWrong } from '@/lib/forms/wrong'
import { type Draft } from './draft'
import type { Dispatch, SetStateAction } from 'react'

export function DrugBox({
  draft,
  index,
  drafts,
  setDrafts,
  client,
  staffId,
  fillPrice,
  change,
  counted,
  needsQuantity,
}: {
  draft: Draft
  index: number
  drafts: Draft[]
  setDrafts: Dispatch<SetStateAction<Draft[]>>
  client: SupabaseClient<any, 'public', 'public', any, any>
  staffId: string
  fillPrice: (drug: string, strength: string) => number | undefined
  change: (index: number, part: keyof Draft, value: string) => void
  counted: (draft: Draft) => MedicineLine | undefined
  needsQuantity: (draft: Draft) => boolean
}) {
  return (
    <div key={draft.key} className={styles.drug}>
      <div className={styles.drugTop}>
        <b>Drug {index + 1}</b>
        {drafts.length > 1 ? (
          <button
            className={`${styles.button} ${styles.small}`}
            onClick={() => setDrafts((all) => all.filter((_, at) => at !== index))}
          >
            Remove
          </button>
        ) : null}
      </div>
      <div className={styles.grid}>
        <div className={styles.wide}>
          <label className={styles.label} htmlFor={`drug-${index}`}>
            Drug and strength
          </label>
          <MedicinePicker
            client={client}
            staffId={staffId}
            id={`drug-${index}`}
            name={draft.drug}
            strength={draft.strength}
            onChange={(name, picked) =>
              setDrafts((all) =>
                all.map((one, at) => {
                  if (at !== index) return one
                  const next = { ...one, drug: name, strength: picked }
                  // This doctor's last price for it, if the box is empty (235).
                  const last = fillPrice(name, picked)
                  if (last && !(one.price ?? '').trim()) next.price = String(last)
                  return next
                }),
              )
            }
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`dose-${index}`}>
            Dose
          </label>
          <OptionSelect
            client={client}
            staffId={staffId}
            list="dose"
            id={`dose-${index}`}
            value={draft.dose}
            onChange={(value) => change(index, 'dose', value)}
            placeholder="Choose the dose"
            otherLabel="Type the dose"
          />
        </div>
        <div className={styles.wide}>
          <label className={styles.label} htmlFor={`often-${index}`}>
            How often
          </label>
          <OptionSelect
            client={client}
            staffId={staffId}
            list="frequency"
            id={`often-${index}`}
            value={draft.how_often}
            onChange={(value) => change(index, 'how_often', value)}
            placeholder="Choose how often"
            otherLabel="Type how often"
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`days-${index}`}>
            For how many days
          </label>
          <input
            id={`days-${index}`}
            className={styles.input}
            inputMode="numeric"
            placeholder="5"
            aria-invalid={countWrong(draft.days, 1, 365) ? 'true' : undefined}
            value={draft.days}
            onChange={(event) =>
              change(index, 'days', event.target.value.replace(/\D/g, '').slice(0, 3))
            }
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`quantity-${index}`}>
            Quantity
          </label>
          <input
            id={`quantity-${index}`}
            className={styles.input}
            placeholder={counted(draft)?.unit ? `e.g. 30 ${counted(draft)?.unit}s` : '30 tablets'}
            maxLength={60}
            value={draft.quantity}
            onChange={(event) => change(index, 'quantity', event.target.value)}
          />
          {needsQuantity(draft) ? (
            <small className={styles.error}>
              The Pharmacy counts this medicine: start with how many.
            </small>
          ) : null}
        </div>
        {/* The doctor's price (request 235): the Front Desk collects it. */}
        <div>
          <label className={styles.label} htmlFor={`price-${index}`}>
            Price ₦ (optional)
          </label>
          <input
            id={`price-${index}`}
            className={styles.input}
            inputMode="decimal"
            placeholder="e.g. 2,500"
            aria-invalid={amountWrong(draft.price) ? 'true' : undefined}
            value={draft.price ?? ''}
            onChange={(event) =>
              change(index, 'price', event.target.value.replace(/[^\d.,\s]/g, ''))
            }
          />
          {amountWrong(draft.price) ? (
            <small className={styles.error}>Not an amount. Type it in naira, like 2,500.</small>
          ) : null}
        </div>
        <div className={styles.wide}>
          <label className={styles.label} htmlFor={`note-${index}`}>
            Note for this drug (optional)
          </label>
          <input
            id={`note-${index}`}
            className={styles.input}
            placeholder="After food"
            maxLength={300}
            value={draft.note}
            onChange={(event) => change(index, 'note', event.target.value)}
          />
        </div>
      </div>
    </div>
  )
}
