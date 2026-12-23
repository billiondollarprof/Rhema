/*
 * The parts of the record, in the order each role needs them.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import { type SavedRecord } from '@/lib/offline/recordCopy'
import { AntenatalSection, ConsentSection } from './Antenatal'
import MediaConsentSection from './MediaConsent'
import { VaccinesSection } from './Births'
import { isYoungChild } from '@/lib/record/births'
import { hospitalDay } from '@/lib/time/zone'
import { serverNow } from '@/lib/time/serverTime'
import { AllergiesSection, ConditionsSection, ProfileSection } from './Background'
import FilesSection from './Files'
import LabSection from './Lab'
import PrescriptionsSection from './Prescriptions'
import MedicationChart from './Chart'
import ConsultationsSection from './Consultation'
import { NursingNotesSection, VitalsSection } from './Observations'
import { VisitsSection } from './Summary'
import styles from './record.module.css'
import type { PatientFile } from '@/lib/patients/patientFiles'
import { type PatientResult } from '@/lib/patients/patients'
import { type MedicalRecord } from '@/lib/record/record'
import { actsAsDoctor } from '@/lib/auth/roles'
import type { Dispatch, SetStateAction } from 'react'

export function RecordColumns({
  inConsultingRoom,
  props,
  patient,
  staff,
  client,
  saved,
  immunisation,
  setFiles,
}: {
  inConsultingRoom: boolean
  props: {
    client: SupabaseClient
    staffId: string
    patientId: number
    record: MedicalRecord
    reload: () => void
  }
  patient: PatientResult
  staff: StaffMember
  client: SupabaseClient
  saved: (SavedRecord & { savedAt: number }) | null
  immunisation: { on: boolean | null; change: () => Promise<void> }
  setFiles: Dispatch<SetStateAction<PatientFile[]>>
}) {
  return (
    <div className={styles.columns}>
      {/* Each role sees its own work first (request 217c): the
                  doctor the note, then lab; everybody else the chart,
                  vital signs and nursing notes. */}
      {inConsultingRoom ? (
        <div className={styles.column}>
          <ConsultationsSection
            {...props}
            patientName={patient.full_name}
            canWrite={inConsultingRoom}
            canPrescribe={actsAsDoctor(staff)}
            canRequestLab={staff.can_medical}
          />
          <LabSection
            client={client}
            patientId={props.patientId}
            sex={patient.sex}
            saved={saved?.lab}
          />
          <PrescriptionsSection client={client} patientId={props.patientId} />
          <MedicationChart {...props} />
          <VitalsSection {...props} />
          {/* A young child's vaccines, like the vital signs
                      (request 323). */}
          {immunisation.on === true &&
          isYoungChild(patient.date_of_birth, hospitalDay(serverNow())) &&
          !saved ? (
            <VaccinesSection client={client} patientId={props.patientId} />
          ) : null}
          <NursingNotesSection {...props} />
          <VisitsSection record={props.record} />
          <FilesSection
            client={client}
            staffId={staff.id}
            patientId={props.patientId}
            fromOldFile={patient.from_old_file}
            onLoaded={setFiles}
            saved={saved?.files}
          />
        </div>
      ) : (
        <div className={styles.column}>
          <MedicationChart {...props} />
          <VitalsSection {...props} />
          {/* A young child's vaccines, like the vital signs
                      (request 323). */}
          {immunisation.on === true &&
          isYoungChild(patient.date_of_birth, hospitalDay(serverNow())) &&
          !saved ? (
            <VaccinesSection client={client} patientId={props.patientId} />
          ) : null}
          <NursingNotesSection {...props} />
          <ConsultationsSection
            {...props}
            patientName={patient.full_name}
            canWrite={inConsultingRoom}
            canPrescribe={actsAsDoctor(staff)}
            canRequestLab={staff.can_medical}
          />
          <LabSection
            client={client}
            patientId={props.patientId}
            sex={patient.sex}
            saved={saved?.lab}
          />
          <PrescriptionsSection client={client} patientId={props.patientId} />
          <VisitsSection record={props.record} />
          <FilesSection
            client={client}
            staffId={staff.id}
            patientId={props.patientId}
            fromOldFile={patient.from_old_file}
            onLoaded={setFiles}
            saved={saved?.files}
          />
        </div>
      )}
      <div className={styles.column}>
        <AllergiesSection {...props} />
        <ProfileSection
          key={props.record.profile ? 'saved' : 'new'}
          {...props}
          female={patient.sex === 'female'}
        />
        <ConditionsSection {...props} />
        {/* The hospital's antenatal card (request 170), for antenatal
                    patients; the operation consent for every patient. */}
        {patient.category === 'antenatal' ? (
          <AntenatalSection
            client={client}
            staffId={staff.id}
            patientId={props.patientId}
            lmp={props.record.profile?.last_menstrual_period ?? null}
            vitals={props.record.vitals}
            doses={props.record.doses}
            profile={props.record.profile}
            allergies={props.record.allergies}
            reloadRecord={props.reload}
          />
        ) : null}
        <ConsentSection client={client} staffId={staff.id} patientId={props.patientId} />
        {/* Beside it, for antenatal patients: the consent to be filmed
                    for social media (request 340). */}
        {patient.category === 'antenatal' ? (
          <MediaConsentSection client={client} staffId={staff.id} patientId={props.patientId} />
        ) : null}
      </div>
    </div>
  )
}
