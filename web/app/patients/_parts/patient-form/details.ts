/*
 * The patient form as data: its empty shape, and tidying and checking what
 * was typed.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: call the database.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { DetailLock } from '@/lib/patients/lock'
import { type PaymentMode } from '@/lib/lab/lab'
import { cleanPhone, phoneLooksRight, type PatientDetails } from '@/lib/patients/patients'

// ===== 1. Empty form, and what the form holds while typing =====
export const EMPTY_DETAILS: PatientDetails = {
  full_name: '',
  date_of_birth: '',
  sex: 'female',
  category: 'individual',
  phone: null,
  email: null,
  address: null,
  town: null,
  lga: null,
  state: null,
  country: 'Nigeria',
  next_of_kin_name: null,
  next_of_kin_relationship: null,
  next_of_kin_phone: null,
  marital_status: null,
  religion: null,
  education_level: null,
  occupation: null,
  next_of_kin_occupation: null,
  next_of_kin_religion: null,
  next_of_kin_education_level: null,
  next_of_kin_age: null,
  family_id: null,
}

// The card fee typed at registration. Null when the fee was left empty.
export type CardFee = { amount: number; mode: PaymentMode } | null

export type FormProps = {
  initial: PatientDetails
  saveLabel: string
  busy: boolean
  problem: string | null
  // Register only: show the Payment section.
  withPayment?: boolean
  // Adding a family member (request 160): what the family already paid,
  // shown above the payment, which stays optional.
  familyPaid?: { key: string; label: string; amount: string; detail: string }[]
  // Edit patient (request 160, his answer 2026-11-09: "Yes if changed to
  // individual"): when this answers true for what is on the form, the
  // Payment section shows and the card fee must be paid before saving.
  feeRequiredIf?: (details: PatientDetails) => boolean
  // The card fee from the price list for a kind of patient (Individual,
  // Family, Antenatal), offered with a "Use it" button (2026-11-16). Never
  // filled in by itself: the fee is optional.
  cardFeeFor?: (category: string) => number | undefined
  // Adding a member to a family (request 165, 2026-11-09): the family's
  // card number. The category shows as that family, with Change category.
  // Changing it to Individual or Antenatal starts a fresh registration
  // (contact, address and next of kin cleared), still linked to the family.
  familyCard?: string | null
  onSave: (details: PatientDetails, fee: CardFee) => void
  // Register (request 228b, 2026-11-20): the category is chosen in a drop
  // down above the form, so the form does not ask it again.
  hideCategory?: boolean
  // A member added to a family that is already registered: the family's
  // card covers them, so no card fee is asked (Anthony, 2026-11-20: "The
  // card for the family covers everybody in that family").
  familyCovers?: boolean
  // For the drop downs (town, local government, State, relationship):
  // picked, not typed (Anthony, 2026-11-16). Without them, plain boxes.
  client?: SupabaseClient
  staffId?: string
  // Edit only (request 358): which details can still be corrected, and whose
  // numbers to show.
  lock?: DetailLock
  patientId?: number
}

// "7,500" and "7500.50" read as numbers; empty reads as nothing (null);
// anything else reads as NaN, which the check below refuses.
export function readFee(typed: string): number | null {
  const plain = typed.replace(/[,\s]/g, '')
  if (!plain) return null
  const value = Number(plain)
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN
}

// Text fields are kept as typed; empty ones are saved as nothing (null).
export function tidy(details: PatientDetails): PatientDetails {
  const blankToNull = (value: string | null) => (value && value.trim() ? value.trim() : null)
  return {
    ...details,
    full_name: details.full_name.trim().replace(/\s+/g, ' '),
    phone: details.phone ? cleanPhone(details.phone) || null : null,
    next_of_kin_phone: details.next_of_kin_phone
      ? cleanPhone(details.next_of_kin_phone) || null
      : null,
    email: blankToNull(details.email),
    address: blankToNull(details.address),
    town: blankToNull(details.town),
    lga: blankToNull(details.lga),
    state: blankToNull(details.state),
    country: blankToNull(details.country) ?? 'Nigeria',
    next_of_kin_name: blankToNull(details.next_of_kin_name),
    next_of_kin_relationship: blankToNull(details.next_of_kin_relationship),
    // The antenatal details: kept only for an antenatal patient (227g).
    ...(details.category === 'antenatal'
      ? {
          marital_status: blankToNull(details.marital_status ?? null),
          religion: blankToNull(details.religion ?? null),
          education_level: blankToNull(details.education_level ?? null),
          occupation: blankToNull(details.occupation ?? null),
          next_of_kin_occupation: blankToNull(details.next_of_kin_occupation ?? null),
          next_of_kin_religion: blankToNull(details.next_of_kin_religion ?? null),
          next_of_kin_education_level: blankToNull(details.next_of_kin_education_level ?? null),
          next_of_kin_age: details.next_of_kin_age ?? null,
        }
      : {
          marital_status: null,
          religion: null,
          education_level: null,
          occupation: null,
          next_of_kin_occupation: null,
          next_of_kin_religion: null,
          next_of_kin_education_level: null,
          next_of_kin_age: null,
        }),
  }
}

// ===== 1b. The antenatal card's answers: lib/patients (request 227g) =====

// What is wrong, field by field, in words. Empty when all is well.
export function check(details: PatientDetails): Record<string, string> {
  const wrong: Record<string, string> = {}
  if (details.full_name.length < 2) wrong.full_name = 'Type the patient’s full name.'
  if (!details.date_of_birth) wrong.date_of_birth = 'Choose the date of birth.'
  else if (new Date(details.date_of_birth) > new Date())
    wrong.date_of_birth = 'The date of birth cannot be in the future.'
  if (details.phone && !phoneLooksRight(details.phone))
    wrong.phone = 'Type 11 digits, like 0803 555 0126.'
  if (details.next_of_kin_phone && !phoneLooksRight(details.next_of_kin_phone))
    wrong.next_of_kin_phone = 'Type 11 digits, like 0803 555 0126.'
  if (details.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(details.email))
    wrong.email = 'This email does not look right.'
  return wrong
}
