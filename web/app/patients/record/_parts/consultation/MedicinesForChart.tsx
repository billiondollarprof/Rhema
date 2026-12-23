/*
 * The medicines written in a consultation, for the chart.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import styles from '../record.module.css'
import lineStyles from '../lines.module.css'
import chartStyles from '../chart.module.css'
import consultStyles from '../consultation/consultation.module.css'
import MedicinePicker from '@/components/medicines/MedicinePicker'
import OptionSelect from '@/components/options/OptionSelect'
import SearchSelect from '@/components/options/SearchSelect'
import { ROUTES } from '@/lib/record/signers'
import { type NewMedicine } from './shared'
import type { Dispatch, SetStateAction } from 'react'

export function MedicinesForChart({
  setMedicines,
  medicines,
  client,
  staffId,
}: {
  setMedicines: Dispatch<SetStateAction<NewMedicine[]>>
  medicines: NewMedicine[]
  client: SupabaseClient
  staffId: string
}) {
  return (
    <div className={consultStyles.medicinesCard}>
      <div className={consultStyles.medicinesHead}>
        <div className={chartStyles.chartIntro}>
          <b>Medicines for the chart</b>
          <p className={styles.muted}>
            Chosen once here, they go onto the medication chart for the nurses.
          </p>
        </div>
        <button
          type="button"
          className={lineStyles.small}
          onClick={() =>
            setMedicines([
              ...medicines,
              { name: '', strength: '', dose: '', route: '', howOften: '' },
            ])
          }
        >
          + Add a medicine
        </button>
      </div>
      {medicines.map((medicine, at) => (
        <div key={at} className={lineStyles.medicineLine}>
          <div className={lineStyles.fields}>
            <div className={`${lineStyles.field} ${lineStyles.fieldWide}`}>
              <label htmlFor={`consult-med-${at}`}>Medicine</label>
              <MedicinePicker
                client={client}
                staffId={staffId}
                id={`consult-med-${at}`}
                name={medicine.name}
                strength={medicine.strength}
                onChange={(name, strength) =>
                  setMedicines(medicines.map((m, i) => (i === at ? { ...m, name, strength } : m)))
                }
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor={`consult-dose-${at}`}>Dose</label>
              <OptionSelect
                client={client}
                staffId={staffId}
                list="dose"
                id={`consult-dose-${at}`}
                value={medicine.dose}
                onChange={(dose) =>
                  setMedicines(medicines.map((m, i) => (i === at ? { ...m, dose } : m)))
                }
                placeholder="Choose the dose"
                otherLabel="Type the dose"
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor={`consult-route-${at}`}>Route</label>
              <SearchSelect
                id={`consult-route-${at}`}
                value={medicine.route}
                placeholder="IV, IM, Oral…"
                options={ROUTES.map((route) => ({ value: route, label: route }))}
                onChange={(route) =>
                  setMedicines(medicines.map((m, i) => (i === at ? { ...m, route } : m)))
                }
                onOther={(route) =>
                  route && setMedicines(medicines.map((m, i) => (i === at ? { ...m, route } : m)))
                }
              />
            </div>
            <div className={lineStyles.field}>
              <label htmlFor={`consult-often-${at}`}>How often</label>
              <OptionSelect
                client={client}
                staffId={staffId}
                list="frequency"
                id={`consult-often-${at}`}
                value={medicine.howOften}
                onChange={(howOften) =>
                  setMedicines(medicines.map((m, i) => (i === at ? { ...m, howOften } : m)))
                }
                placeholder="Choose how often"
                otherLabel="Type how often"
              />
            </div>
          </div>
          <button
            type="button"
            className={lineStyles.small}
            onClick={() => setMedicines(medicines.filter((_, i) => i !== at))}
          >
            Remove this medicine
          </button>
        </div>
      ))}
    </div>
  )
}
