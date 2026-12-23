/*
 * The allergies, in red, at the top of the record.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: hide an allergy.
 */
'use client'

import styles from './record.module.css'
import { type MedicalRecord } from '@/lib/record/record'

// ===== 1. The allergy banner =====
// Red: allergies on file. Green: asked, and none. Amber: nobody has asked yet.
export function AllergyBanner({ record }: { record: MedicalRecord }) {
  const allergies = record.allergies.filter((a) => !a.voided_at)
  if (allergies.length > 0) {
    return (
      <div className={`${styles.banner} ${styles.bannerRed}`} role="alert">
        Allergic to:{' '}
        {allergies.map((a) => `${a.allergen}${a.severe ? ' (severe)' : ''}`).join(', ')}
      </div>
    )
  }
  if (record.profile?.no_known_allergies) {
    return <div className={`${styles.banner} ${styles.bannerGreen}`}>No known allergies</div>
  }
  return (
    <div className={`${styles.banner} ${styles.bannerAmber}`}>
      Allergies not recorded yet. Remember to ask the patient about allergies.
    </div>
  )
}
