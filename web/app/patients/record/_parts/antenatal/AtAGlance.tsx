/*
 * The pregnancy at a glance: the last visit beside the ones before.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: change anything: it only shows.
 */
'use client'

import lineStyles from '../lines.module.css'
import { type Booking, type Pregnancy, type Visit } from '@/lib/record/antenatal'
import type { Allergy, Profile } from '@/lib/record/record'
import {
  LAB_NAMES,
  newestNumber,
  newestValue,
  shortBloodGroup,
  type LabLine,
} from '@/lib/record/fromLab'
import { dateWords } from './visitParts'

// ===== 3c. At a glance =====
// Gravida and para, blood group and genotype, the last HB, allergies, her
// medical history and the births before, in one small block. Each comes
// from where it was written: the profile, the lab, the allergies, the
// booking, the previous pregnancies. Nothing here is typed.
export function AtAGlance({
  profile,
  allergies,
  booking,
  pregnancies,
  lab,
  visits,
}: {
  profile: Profile | null
  allergies: Allergy[]
  booking: Booking | null
  pregnancies: Pregnancy[]
  lab: LabLine[]
  visits: Visit[]
}) {
  const births = pregnancies.filter((one) => !one.voided_at)
  const caesareans =
    births.filter((one) => (one.delivery_method ?? '').toLowerCase().startsWith('caesarean'))
      .length + (booking?.surgery_type === 'Caesarean section' && births.length === 0 ? 1 : 0)
  // The last HB: the lab's, or else the last visit's.
  const labHb = newestNumber(lab, LAB_NAMES.hb)
  const visitHb = visits.find((visit) => !visit.voided_at && visit.hb !== null)
  const hb = labHb
    ? `${labHb.value} g/dl (lab, ${dateWords(labHb.at)})`
    : visitHb
      ? `${visitHb.hb} g/dl (visit, ${dateWords(visitHb.visit_on)})`
      : 'Not done yet'
  const labGroup = newestValue(lab, LAB_NAMES.bloodGroup)
  const labGenotype = newestValue(lab, LAB_NAMES.genotype)
  const live = allergies.filter((one) => !one.voided_at)
  const facts: [string, string][] = [
    [
      'Gravida / para',
      profile?.gravida != null || profile?.para != null
        ? `G${profile?.gravida ?? '?'} P${profile?.para ?? '?'}`
        : 'Not recorded',
    ],
    [
      'Blood group',
      profile?.blood_group ?? (labGroup ? shortBloodGroup(labGroup.value) : 'Not recorded'),
    ],
    ['Genotype', profile?.genotype ?? labGenotype?.value ?? 'Not recorded'],
    ['Last HB', hb],
    [
      'Allergies',
      live.length
        ? live.map((one) => one.allergen).join(', ')
        : profile?.no_known_allergies
          ? 'None known'
          : 'Not asked yet',
    ],
    [
      'Medical history',
      !booking?.history_asked
        ? 'Not asked yet'
        : booking.history_yes.length
          ? booking.history_yes.join(', ')
          : 'Nil',
    ],
    [
      'Births before',
      births.length
        ? `${births.length}${caesareans ? `, ${caesareans} by caesarean section` : ''}`
        : 'None recorded',
    ],
  ]
  return (
    <>
      <b>At a glance</b>
      <dl className={lineStyles.readings} aria-label="At a glance">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
