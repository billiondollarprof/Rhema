/*
 * register/_parts/useFamilyStart.ts: adding to a family, the form starts from
 * the first member's contact, address and next of kin (request 160), with
 * what the family has paid.
 *
 * Why: moved out of the page (request 363, 2026-12-23).
 * Never: fill in anything about the new member's own body or birth.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EMPTY_DETAILS } from '../../_parts/patient-form/details'
import { familyMembers, type PatientDetails } from '@/lib/patients/patients'
import { familyPayments, type Payment } from '@/lib/payments/payments'

export function useFamilyStart(
  client: SupabaseClient | null,
  familyId: number | null,
  // Changes when the form starts again, so the family is read again.
  formKey: number,
) {
  const [familyStart, setFamilyStart] = useState<{
    details: PatientDetails
    paid: Payment[]
  } | null>(null)
  useEffect(() => {
    if (!client || !familyId) return
    let current = true
    ;(async () => {
      const members = await familyMembers(client, familyId)
      const first = members[0] as unknown as Partial<PatientDetails> | undefined
      const paid = await familyPayments(
        client,
        members.map((member) => member.id),
      )
      if (!current) return
      const shared = (key: keyof PatientDetails) => (first?.[key] ?? EMPTY_DETAILS[key]) as never
      setFamilyStart({
        details: {
          ...EMPTY_DETAILS,
          category: 'family',
          family_id: familyId,
          phone: shared('phone'),
          email: shared('email'),
          address: shared('address'),
          town: shared('town'),
          lga: shared('lga'),
          state: shared('state'),
          country: shared('country'),
          next_of_kin_name: shared('next_of_kin_name'),
          next_of_kin_relationship: shared('next_of_kin_relationship'),
          next_of_kin_phone: shared('next_of_kin_phone'),
        },
        paid,
      })
    })()
    return () => {
      current = false
    }
  }, [client, familyId, formKey])
  return familyStart
}
