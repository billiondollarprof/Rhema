/*
 * lib/record/births.ts: the due date, the birth, and the baby's vaccines
 * (requests 323, 324 and 325, 2026-12-15).
 *
 * Why: Anthony's design. At antenatal the nurse picks how far gone the
 * mother is (months, then weeks and days if she knows them), and the app
 * shows at once the days left and the probable birth date. From 30 days
 * before, the mother is on the nurses' Due for birth list. Her file shows
 * Baby born at any time, because a baby can come early (request 326). Baby born (a baby born alive only) makes the baby's
 * file. The baby's record then shows the vaccine visits, like the vital
 * signs reminder, and the mother gets a message before each one.
 *
 * Every write and read goes through a database function, which checks the
 * person may use the record and writes the activity log.
 *
 * Never: work out a due date differently from the database
 * (private.set_due_date): the screen shows what will be saved.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinRefusal, type PinResult } from '@/lib/pin/pin'

// ===== 1. The due date, worked out as the nurse picks =====
// The same sum as the database: 280 days from the start, less the time
// already gone (a month counts as 30.44 days).
export const DAY_MS = 24 * 60 * 60 * 1000

// How far gone, in days, or null when the database would refuse it
// (under 1 week or over 300 days).
export function daysGone(months: number, weeks: number, days: number): number | null {
  const total = months * 30.44 + weeks * 7 + days
  if (total < 7 || total > 300) return null
  return Math.round(months * 30.44) + weeks * 7 + days
}

// The probable birth date, as YYYY-MM-DD, from today (YYYY-MM-DD).
export function dueFromGone(
  today: string,
  months: number,
  weeks: number,
  days: number,
): string | null {
  const gone = daysGone(months, weeks, days)
  if (gone === null) return null
  const start = new Date(`${today}T00:00:00Z`)
  return new Date(start.getTime() + (280 - gone) * DAY_MS).toISOString().slice(0, 10)
}

// Days from today to a date (both YYYY-MM-DD). Negative once it has passed.
export function daysBetween(today: string, day: string): number {
  return Math.round(
    (new Date(`${day}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / DAY_MS,
  )
}

// "Due in 50 days", "Due tomorrow", "Due today", "3 days past the due date".
export function dueWords(daysLeft: number): string {
  if (daysLeft > 1) return `Due in ${daysLeft} days`
  if (daysLeft === 1) return 'Due tomorrow'
  if (daysLeft === 0) return 'Due today'
  if (daysLeft === -1) return '1 day past the due date'
  return `${-daysLeft} days past the due date`
}

// "3 Mar 2027", for a YYYY-MM-DD date.
export function dayWords(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

// ===== 2. The mother's pregnancy =====
export type Baby = {
  baby_id: number
  sex: 'female' | 'male'
  born_on: string
  born_time: string | null
  weight_kg: number | null
}
export type PregnancyNow = {
  id: number
  state: 'expecting' | 'delivered' | 'ended'
  due_on: string
  gone_months: number
  gone_weeks: number
  gone_days: number
  ended_on: string | null
  babies: Baby[]
}

// Her pregnancy now, or the last one; null when none was ever recorded,
// or when it could not be read.
export async function loadPregnancy(
  client: SupabaseClient,
  motherId: number,
): Promise<PregnancyNow | null> {
  const { data, error } = await client.rpc('pregnancy_state', { mother: motherId })
  if (error || !data) return null
  return data as PregnancyNow
}

const SAVE_FAILED = 'That did not save. Check the internet and try again.'

// Answers null when saved, or the words to show.
export async function saveDueDate(
  client: SupabaseClient,
  motherId: number,
  months: number,
  weeks: number,
  days: number,
): Promise<string | null> {
  const { error } = await client.rpc('set_due_date', {
    mother: motherId,
    months_gone: months,
    weeks_gone: weeks,
    days_gone: days,
  })
  if (!error) return null
  console.warn(`Due date for patient ${motherId} not saved: ${error.code}`)
  if (error.code === '42501') return 'Open the record again, then save.'
  if (error.code === '22023') return error.message
  return SAVE_FAILED
}

// With the person's PIN (request 334). Answers null, 'locked' or the words.
export async function endPregnancy(
  client: SupabaseClient,
  pregnancyId: number,
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('end_pregnancy', { pregnancy: pregnancyId, pin })
  const refused = pinRefusal(data)
  if (refused) return refused
  if (!error && (data === 'ended' || data === 'already')) return null
  if (error?.code === '42501') return 'Open the record again, then save.'
  return SAVE_FAILED
}

export type NewBaby = { sex: 'female' | 'male' | ''; weight: string }

// Baby born: answers the new files' ids, or the words to show.
export async function recordBirth(
  client: SupabaseClient,
  pregnancyId: number,
  bornOn: string,
  bornTime: string,
  babies: NewBaby[],
): Promise<{ babies: number[] } | string> {
  const { data, error } = await client.rpc('record_birth', {
    pregnancy: pregnancyId,
    born_on: bornOn,
    born_time: bornTime || null,
    babies: babies.map((baby) => ({ sex: baby.sex, weight_kg: baby.weight.trim() })),
  })
  if (!error && data) return data as { babies: number[] }
  if (error?.code === '23505') return 'This birth is already recorded.'
  if (error?.code === '42501') return 'Open the record again, then save.'
  if (error?.code === '22023') return error.message
  if (error?.code === '23514') return 'Check the weight: from 0.3 to 7 kg.'
  return SAVE_FAILED
}

// ===== 2b. Add name on a baby's file (request 335, 2026-12-16) =====
// "Add the baby's name. You are adding. You are not giving it." The family
// name comes filled in with the mother's surname; staff check it with her.

export type BabyNameStart = { mother_name: string; family_name: string }

// What the Add name window needs, or null when the file is not a baby born
// here waiting for a name (then the button does not show).
export async function loadBabyNameStart(
  client: SupabaseClient,
  babyId: number,
): Promise<BabyNameStart | null> {
  const { data, error } = await client.rpc('baby_name_start', { baby: babyId })
  // Only a real answer opens the button: it carries the family name.
  const start = data as BabyNameStart | null
  if (error || typeof start?.family_name !== 'string') return null
  return start
}

// Adds the name: answers null when saved, or the words to show.
export async function addBabyName(
  client: SupabaseClient,
  babyId: number,
  babyName: string,
  familyName: string,
): Promise<string | null> {
  const { data, error } = await client.rpc('add_baby_name', {
    baby: babyId,
    baby_name: babyName,
    family_name: familyName,
  })
  if (!error && data === 'named') return null
  if (!error && data === 'already_named') return 'This baby\'s name is already added. Refresh the page.'
  if (!error && data === 'not_a_baby') return 'Add name is only for a baby born here.'
  if (error?.code === '42501') return 'Open the record again, then save.'
  if (error?.code === '22023') return error.message + '.'
  return SAVE_FAILED
}

// ===== 3. Due for birth (nurses and the admin) =====
export type DueMother = {
  pregnancy_id: number
  mother_id: number
  full_name: string
  patient_number: string
  due_on: string
  days_left: number
  midwife_id: string | null
  midwife_name: string | null
}

// null when this person may not see the list, or it could not be read.
export async function loadBirthsDue(client: SupabaseClient): Promise<DueMother[] | null> {
  const { data, error } = await client.rpc('births_due')
  if (error) return null
  return (data as DueMother[] | null) ?? []
}

// ===== 4. The baby's vaccines =====
export type VaccineVisit = {
  visit_key: string
  title: string
  vaccines: string[]
  due_on: string
  vaccination_id: number | null
  given: string[] | null
  given_on: string | null
}

export async function loadVaccines(
  client: SupabaseClient,
  babyId: number,
): Promise<VaccineVisit[] | null> {
  const { data, error } = await client.rpc('vaccines_state', { baby: babyId })
  if (error) return null
  return (data as VaccineVisit[] | null) ?? []
}

export async function saveVaccines(
  client: SupabaseClient,
  babyId: number,
  visit: string,
  given: string[],
  givenOn: string,
): Promise<string | null> {
  const { error } = await client.rpc('record_vaccines', {
    baby: babyId,
    visit,
    given,
    given_on: givenOn,
  })
  if (!error) return null
  if (error.code === '23505') return 'This visit is already recorded.'
  if (error.code === '42501') return 'Open the record again, then save.'
  if (error.code === '22023') return error.message
  return SAVE_FAILED
}

export async function voidVaccines(
  client: SupabaseClient,
  vaccinationId: number,
  reason: string,
): Promise<string | null> {
  const { error } = await client.rpc('void_vaccines', { vaccination: vaccinationId, reason })
  if (!error) return null
  if (error.code === '42501') return 'Only the nurse who recorded it, or the admin, can remove it.'
  return SAVE_FAILED
}

// Which visit is next, and how it stands today: the first visit not
// given. 'due' from the day it is due, 'late' from 7 days after.
export function nextVisit(
  visits: VaccineVisit[],
  today: string,
): { visit: VaccineVisit; state: 'later' | 'due' | 'late' } | null {
  const next = visits.find((visit) => !visit.vaccination_id)
  if (!next) return null
  const left = daysBetween(today, next.due_on)
  return { visit: next, state: left > 0 ? 'later' : left >= -7 ? 'due' : 'late' }
}

// Vaccines are kept for children under 5 (catch-up included).
export function isYoungChild(dateOfBirth: string | null, today: string): boolean {
  if (!dateOfBirth) return false
  const days = daysBetween(dateOfBirth, today)
  return days >= 0 && days < 5 * 365 + 1
}

// ===== 5. The admin's vaccine lists =====
export type VisitList = { key: string; title: string; age_days: number; vaccines: string[] }

export async function loadVisitLists(client: SupabaseClient): Promise<VisitList[]> {
  const { data } = await client
    .from('vaccine_visits')
    .select('key, title, age_days, vaccines')
    .order('sort')
  return (data as VisitList[] | null) ?? []
}

export async function saveVisitList(
  client: SupabaseClient,
  visit: string,
  vaccines: string[],
): Promise<string | null> {
  const { error } = await client.rpc('set_vaccine_visit', { visit, given_list: vaccines })
  if (!error) return null
  if (error.code === '42501') return 'Only the admin changes the vaccine lists.'
  if (error.code === '22023') return error.message
  return SAVE_FAILED
}
