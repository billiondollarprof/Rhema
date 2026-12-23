/*
 * components/work/useClosedWhilePaying.tsx: tells the desk when what it is
 * taking payment for was paid, cancelled or expired somewhere else
 * (requests 363 and 364). Used by the bills, laboratory and pharmacy cards.
 *
 * Why: the line leaves the list, and its payment form goes with it. Without a
 * word, the desk is left holding the patient's money.
 *
 * How: the card says when a payment form opens and closes (watch), and hands
 * over each fresh list (check). A line that left while its form was open gets
 * a sentence with the patient's name, on the card.
 *
 * Never: call this desk's own payment "already paid". The card stops watching
 * a line before it sends the payment.
 */
import { useCallback, useRef, useState } from 'react'
import styles from './work.module.css'
import { ALREADY_PAID, NOW_PAID } from '@/lib/payments/closed'

type Line = { id: number; patient?: { full_name: string } | null }

// why: a function that stays the same between draws (useCallback).
export function useClosedWhilePaying<T extends Line>(why: (line: T) => Promise<string | null>) {
  const [closed, setClosed] = useState<string[]>([])
  const paying = useRef(new Map<number, T>())

  const watch = useCallback((line: T, open: boolean) => {
    if (open) paying.current.set(line.id, line)
    else paying.current.delete(line.id)
  }, [])

  // Lines this desk tried to pay and got no clear answer for: the internet may
  // have gone after the payment was saved. If one turns out paid, it may be
  // this desk's own payment, so the words must not say it was somebody else's.
  const tried = useRef(new Set<number>())
  const unsure = useCallback((line: T) => {
    tried.current.add(line.id)
    paying.current.set(line.id, line)
  }, [])

  const say = useCallback((line: T, words: string) => {
    const right = words === ALREADY_PAID && tried.current.has(line.id) ? NOW_PAID : words
    setClosed((before) => [...before, `${line.patient?.full_name ?? 'Patient'}: ${right}`])
  }, [])

  // Answers true when something was said.
  const check = useCallback(
    async (stillThere: (line: T) => boolean) => {
      let said = false
      for (const line of [...paying.current.values()].filter((one) => !stillThere(one))) {
        // Taken off first, so two lists loading together say it once.
        paying.current.delete(line.id)
        const words = await why(line)
        if (words) {
          say(line, words)
          said = true
        }
        // The reason could not be read: ask again with the next list.
        else paying.current.set(line.id, line)
      }
      return said
    },
    [say, why],
  )
  const clear = useCallback(() => setClosed([]), [])

  return { closed, watch, unsure, say, check, clear }
}

export function ClosedLines({ lines }: { lines: string[] }) {
  return lines.map((words, at) => (
    <div key={at} className={styles.paidBar} role="alert">
      <span>{words}</span>
    </div>
  ))
}
