/*
 * components/orders/bill/TodaySoFar.tsx: what a patient who is not admitted
 * already had today, each with its amount and whether it is paid.
 *
 * Why: request 370 (2026-12-26). The bill screen opened empty for them, so
 * the doctor could not see what was already paid.
 *
 * Never: put any of it on the new bill. What is not paid is already at the
 * Front Desk, and would be asked for twice.
 */
import styles from '../orders.module.css'
import PaidMark from './PaidMark'
import { naira } from '@/lib/lab/lab'
import type { TodayThing } from '@/lib/bills/today'

export default function TodaySoFar({ things }: { things: TodayThing[] }) {
  if (!things.length) return null
  const waiting = things.some((one) => one.left !== 0)
  return (
    <section className={styles.drug} aria-label="Today so far">
      <b>Today so far</b>
      <ul className={styles.paidList}>
        {things.map((one) => (
          <li key={`${one.kind}-${one.id}`}>
            <span>
              {one.words}
              {one.amount === null ? (
                <small className={styles.muted}>No price yet for {one.unpriced.join(', ')}</small>
              ) : (
                <PaidMark amount={Number(one.amount)} left={Number(one.left ?? one.amount)} />
              )}
            </span>
            <b>{one.amount === null ? '' : naira(Number(one.amount))}</b>
          </li>
        ))}
      </ul>
      {waiting ? (
        <p className={styles.muted}>
          What is not paid is already at the Front Desk. Do not add it again.
        </p>
      ) : null}
    </section>
  )
}
