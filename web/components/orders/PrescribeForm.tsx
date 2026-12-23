/*
 * components/orders/PrescribeForm.tsx: the prescription form, one block per
 * drug, then send.
 *
 * Why: request 123 (2026-10-31): "It's a hospital, so the doctor
 * prescribes." Request 227d (Anthony, 2026-11-18): the same prescription
 * inside the consultation, "the same thing, but different routes... a bit
 * different road now that leads to the same place." So the Prescribe page
 * and the consultation both show this one form.
 *
 * How it goes:
 *   1. One block per drug: name and strength, dose, how often, how many
 *      days, quantity, a price (request 235: the doctor sets it, filled in
 *      from the standard price or their last price for that drug; request
 *      365: it cannot be left empty), a note. "Add another drug" adds
 *      a block. The total shows as prices are typed.
 *   2. Send to the Front Desk and the Pharmacy (the default), or to the
 *      Front Desk only: the Pharmacy gets it once it is paid (request 233).
 *   3. Sent: what happened; Front Desk only offers "Also send to Pharmacy".
 *   4. A drug already prescribed for this patient and not given yet: a
 *      warning first, with Send anyway or Cancel (request 251).
 *
 * Never: let anybody but a doctor send it. The database refuses it too.
 *
 * Its pieces are in prescribe/ (request 363, 2026-12-23).
 */
'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import SameWarning from '@/components/warnings/SameWarning'
import { sameDrugsOpen, sameDrugsWords, type Earlier } from '@/lib/orders/duplicates'
import styles from './orders.module.css'
import { knownMedicines } from '@/lib/medicines/medicines'
import type { PatientResult } from '@/lib/patients/patients'
import { prescribe, sendAlso, type PrescriptionItem } from '@/lib/pharmacy/pharmacy'
import { useDraft } from '@/lib/drafts/drafts'
import { naira } from '@/lib/lab/lab'
import {
  loadMyPrices,
  loadPrices,
  myPriceOf,
  priceKey,
  readAmount,
  type MyPrice,
  type Price,
} from '@/lib/prices/prices'
import MakeStandard, { type Candidate } from './MakeStandard'
import DraftBack from '@/components/drafts/DraftBack'
import { type Draft, EMPTY, type SendTo } from './prescribe/draft'
import { DrugBox } from './prescribe/DrugBox'

export default function PrescribeForm({
  client,
  staffId,
  patient,
  inConsultation = false,
  onClose,
}: {
  client: SupabaseClient
  staffId: string
  patient: Pick<PatientResult, 'id' | 'full_name'>
  // Inside the consultation: no "Back to the record" (the doctor is still
  // on it), and a way to close the form and write another.
  inConsultation?: boolean
  onClose?: () => void
}) {
  const [drafts, setDrafts] = useState<Draft[]>([{ ...EMPTY, key: 0 }])
  const [nextKey, setNextKey] = useState(1)
  const [note, setNote] = useState('')
  const [sendTo, setSendTo] = useState<SendTo>('both')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  // A drug already prescribed and not given yet (request 251): the warning
  // shows instead of the Send button until Send anyway or Cancel. It
  // belongs to the drugs it was found for; other drugs, no warning.
  const [same, setSame] = useState<{ earlier: Earlier[]; forDrugs: string } | null>(null)
  // "Send also to" the other place, after sending (request 130c).
  const [alsoBusy, setAlsoBusy] = useState(false)
  const [alsoSent, setAlsoSent] = useState(false)
  const [alsoProblem, setAlsoProblem] = useState<string | null>(null)

  // The unsaved prescription, kept 30 minutes on this device (227j).
  const draft = useDraft({
    staffId,
    name: `rx-${patient.id}`,
    value: { drafts, note, sendTo },
    isEmpty: (typed) => !typed.note.trim() && typed.drafts.every((one) => !one.drug.trim()),
    restore: (typed) => {
      setDrafts(typed.drafts)
      setNextKey(Math.max(0, ...typed.drafts.map((one) => one.key)) + 1)
      setNote(typed.note)
      // A draft from before 2026-11-20 may say 'pharmacy': now both.
      setSendTo(typed.sendTo === 'front_desk' ? 'front_desk' : 'both')
    },
  })

  // The standard price of each drug, else this doctor's last price, to fill
  // in (requests 235 and 236).
  const [mine, setMine] = useState<MyPrice[]>([])
  const [standard, setStandard] = useState<Price[]>([])
  useEffect(() => {
    let current = true
    void Promise.all([loadMyPrices(client), loadPrices(client)]).then(([own, list]) => {
      if (!current) return
      setMine(own)
      setStandard(list ?? [])
    })
    return () => {
      current = false
    }
  }, [client])
  const standardOf = (drug: string, strength: string) =>
    standard.find(
      (price) => price.kind === 'drug' && price.item.toLowerCase() === priceKey(drug, strength),
    )?.amount
  const fillPrice = (drug: string, strength: string) =>
    standardOf(drug, strength) ?? myPriceOf(mine, 'drug', priceKey(drug, strength))
  // After sending: the prices to offer as standard (request 236).
  const [toStandard, setToStandard] = useState<Candidate[]>([])

  // ===== 2. Changing one drug =====
  // A new drug or strength fills in this doctor's last price for it, when
  // the price box is still empty (it can be cleared and typed again).
  function change(index: number, part: keyof Draft, value: string) {
    setDrafts((all) =>
      all.map((draft, at) => {
        if (at !== index) return draft
        const next = { ...draft, [part]: value }
        if ((part === 'drug' || part === 'strength') && !(draft.price ?? '').trim()) {
          const last = fillPrice(next.drug, next.strength)
          if (last) next.price = String(last)
        }
        return next
      }),
    )
  }
  // The total of the prices typed, shown as they are typed (request 235).
  const total = drafts.reduce((sum, draft) => sum + (readAmount(draft.price ?? '') ?? 0), 0)

  // A medicine the Pharmacy counts needs a quantity (request 214); the others
  // do not.
  const counted = (draft: Draft) =>
    knownMedicines(staffId).find(
      (line) =>
        line.name.toLowerCase() === draft.drug.trim().toLowerCase() &&
        (line.strength ?? '').toLowerCase() === draft.strength.trim().toLowerCase() &&
        line.in_stock !== null,
    )
  const needsQuantity = (draft: Draft) => Boolean(counted(draft)) && !/^\s*\d/.test(draft.quantity)
  const ready = drafts.every((draft) => draft.drug.trim().length >= 2 && !needsQuantity(draft))

  // ===== 3. Send =====
  // The drugs on the form now, and one line naming them, so a warning found
  // for other drugs is not shown (request 251).
  const drugsNow = () =>
    drafts
      .filter((draft) => draft.drug.trim())
      .map((draft) => ({ drug: draft.drug.trim(), strength: draft.strength.trim() || null }))
  const drugsKey = () =>
    drugsNow()
      .map((one) => `${one.drug}/${one.strength ?? ''}`)
      .join('|')
  const warning = same && same.forDrugs === drugsKey() ? same.earlier : null

  // anyway: true after the person saw the warning and chose Send anyway.
  async function send(anyway = false) {
    // No price, no prescription (request 365): the Front Desk takes the
    // doctor's price and cannot type one. The database refuses it too.
    if (drafts.some((draft) => readAmount(draft.price ?? '') === null)) {
      setError('Each drug needs its price in naira, like 2,500.')
      return
    }
    setBusy(true)
    setError(null)
    // ===== 3a. Already prescribed and not given? Warn first (request 251) =====
    if (!anyway) {
      const earlier = await sameDrugsOpen(client, patient.id, drugsNow())
      if (earlier.length > 0) {
        setBusy(false)
        setSame({ earlier, forDrugs: drugsKey() })
        return
      }
    }
    setSame(null)
    const items: PrescriptionItem[] = drafts.map((draft) => ({
      drug: draft.drug.trim(),
      strength: draft.strength.trim() || null,
      dose: draft.dose.trim() || null,
      how_often: draft.how_often.trim() || null,
      days: Number(draft.days) > 0 ? Math.min(365, Math.round(Number(draft.days))) : null,
      quantity: draft.quantity.trim() || null,
      note: draft.note.trim() || null,
      price: readAmount(draft.price ?? ''),
    }))
    // Always to the Front Desk for payment; then to the Pharmacy too, if asked.
    const problem = await prescribe(client, patient.id, items, note, 'front_desk')
    if (problem) {
      setBusy(false)
      setError(problem)
      return
    }
    // Front Desk and Pharmacy at the same time (Anthony, 2026-11-09:
    // "pharmacy request too, simultaneously send to pharmacy and front desk
    // for payment"): the pharmacy sees it at once while the Front Desk
    // takes the payment.
    if (sendTo === 'both') {
      const also = await sendAlso(client, patient.id, staffId)
      if (also) setAlsoProblem(also)
      else setAlsoSent(true)
    }
    setBusy(false)
    // Prices that are new, or not the standard: offer them as standard (236).
    setToStandard(
      drafts.flatMap((one) => {
        const amount = readAmount(one.price ?? '')
        if (!amount || !one.drug.trim()) return []
        const now = standardOf(one.drug, one.strength)
        if (now === amount) return []
        const item = [one.drug.trim(), one.strength.trim()].filter(Boolean).join(' ')
        return [{ kind: 'drug' as const, item, amount, now }]
      }),
    )
    setSent(true)
    draft.clear()
  }

  // ===== 4. Sent =====
  if (sent)
    return (
      <div className={styles.card}>
        <p className={styles.good}>
          {sendTo === 'both' || alsoSent
            ? 'Sent to the Front Desk for payment and to the Pharmacy.'
            : 'Sent to the Front Desk for payment. The Pharmacy gets it once it is paid.'}
        </p>
        <p className={styles.muted}>
          Once dispensed, the drugs join {patient.full_name}&apos;s current medications.
        </p>
        {alsoProblem ? <p className={styles.error}>{alsoProblem}</p> : null}
        <MakeStandard client={client} candidates={toStandard} />
        <div className={styles.buttons}>
          {inConsultation ? (
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              onClick={onClose}
            >
              Done
            </button>
          ) : (
            <Link
              className={`${styles.button} ${styles.primary}`}
              href={`/patients/record/?p=${patient.id}`}
            >
              Back to the record
            </Link>
          )}
          {/* Front Desk only: the Pharmacy can still be sent it now. */}
          {!alsoSent ? (
            <button
              className={`${styles.button} ${styles.soft}`}
              disabled={alsoBusy}
              onClick={async () => {
                setAlsoBusy(true)
                setAlsoProblem(null)
                const problem = await sendAlso(client, patient.id, staffId)
                setAlsoBusy(false)
                if (problem) setAlsoProblem(problem)
                else setAlsoSent(true)
              }}
            >
              Also send to Pharmacy
            </button>
          ) : null}
        </div>
      </div>
    )

  // ===== 5. The form =====
  return (
    <>
      {draft.restoredAt ? (
        <DraftBack
          savedAt={draft.restoredAt}
          what="prescription"
          onContinue={draft.keep}
          onDiscard={() => {
            setDrafts([{ ...EMPTY, key: nextKey }])
            setNextKey(nextKey + 1)
            setNote('')
            draft.clear()
          }}
        />
      ) : null}
      {/* ----- One block per drug ----- */}
      {drafts.map((draft, index) => (
        <DrugBox
          key={draft.key}
          draft={draft}
          index={index}
          drafts={drafts}
          setDrafts={setDrafts}
          client={client}
          staffId={staffId}
          fillPrice={fillPrice}
          change={change}
          counted={counted}
          needsQuantity={needsQuantity}
        />
      ))}
      <button
        className={styles.button}
        onClick={() => {
          setDrafts((all) => [...all, { ...EMPTY, key: nextKey }])
          setNextKey(nextKey + 1)
        }}
        disabled={drafts.length >= 20}
      >
        Add another drug
      </button>
      {/* The total, worked out as prices are typed (request 235). */}
      {total > 0 ? (
        <p className={styles.total}>
          Total <b>{naira(total)}</b>
        </p>
      ) : null}

      {/* ----- A note, and where it goes ----- */}
      <div>
        <label className={styles.label} htmlFor="rx-note">
          Note for the pharmacy (optional)
        </label>
        <textarea
          id="rx-note"
          className={styles.input}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div>
        <span className={styles.label}>Send to</span>
        <div className={styles.segments} role="group" aria-label="Send to">
          <button aria-pressed={sendTo === 'both'} onClick={() => setSendTo('both')}>
            Front Desk and Pharmacy
          </button>
          <button aria-pressed={sendTo === 'front_desk'} onClick={() => setSendTo('front_desk')}>
            Front Desk only
          </button>
        </div>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      {warning ? (
        <SameWarning
          words={sameDrugsWords(warning)}
          goLabel="Send anyway"
          busy={busy}
          onGo={() => void send(true)}
          // Cancel keeps the form as it is.
          onCancel={() => setSame(null)}
        />
      ) : (
        <button
          className={`${styles.button} ${styles.primary}`}
          onClick={() => void send()}
          disabled={!ready || busy}
        >
          {busy ? 'Sending…' : 'Send prescription'}
        </button>
      )}
    </>
  )
}
