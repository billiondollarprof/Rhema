/*
 * lib/bills/bills.ts: bills. A doctor or the matron bills a patient for a
 * procedure, an operation, the bed fee and the rest; the Front Desk takes
 * exactly that amount.
 *
 * Why: the director's voice note and Anthony, 2026-11-21 and 22 (request
 * 235, part 3). "let everyone see the bill" (2026-11-22). A bill never
 * expires.
 *
 * The database decides who may add, pay or void a bill, and adds up the
 * lines itself (supabase/migrations/20261122204301_bills.sql). These
 * functions only ask.
 *
 * The amounts on a bill belong to whoever made it (request 365, 2026-12-23,
 * instead of 239): the Front Desk takes what is left to pay, or part of it as
 * a deposit. Only its maker or an admin changes it, before it is paid.
 *
 * Never: let the Front Desk decide an amount. The database checks too.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinRefusal, type PinResult } from '../pin/pin'
import type { PaymentMode } from '@/lib/lab/lab'
import { ALREADY_PAID } from '@/lib/payments/closed'

// ===== 1. The kinds of line, and the name each starts with =====
// The hospital's Discharge / Billing Form (photo, 2026-11-23), with the bed
// as Regular, Private or VIP (request 240d). Medicines given and Laboratory
// tests are worked out from the stay. The first kinds (2026-11-22) stay for
// the bills already made.
export type BillKind =
  | 'professional_fee'
  | 'nursing_fee'
  | 'procedure_surgery'
  | 'anaesthetics'
  | 'oxygen'
  | 'phototherapy'
  | 'blood_transfusion'
  | 'delivery'
  | 'episiotomy_repair'
  | 'bed_regular'
  | 'bed_private'
  | 'bed_vip'
  | 'orals'
  | 'injectable'
  | 'infusion_cannulation'
  | 'consumables'
  | 'antibiotics'
  | 'take_home_drugs'
  | 'others'
  | 'medicines_given'
  | 'lab_tests'
  | 'procedure'
  | 'operation'
  | 'bed'
  | 'consultation'
  | 'dressing'
  | 'catheter'
  | 'other'

// What the doctor picks from, in the form's order. Others: type a name.
export const BILL_KINDS: { kind: BillKind; words: string }[] = [
  { kind: 'professional_fee', words: 'Professional Fee' },
  { kind: 'nursing_fee', words: 'Nursing Fee' },
  { kind: 'procedure_surgery', words: 'Procedures / Surgery' },
  { kind: 'anaesthetics', words: 'Anaesthetics' },
  { kind: 'oxygen', words: 'Oxygen' },
  { kind: 'phototherapy', words: 'Phototherapy' },
  { kind: 'blood_transfusion', words: 'Blood Transfusion' },
  { kind: 'delivery', words: 'Delivery' },
  { kind: 'episiotomy_repair', words: 'Episiotomy Tear and Repair' },
  { kind: 'bed_regular', words: 'Bed space: Regular' },
  { kind: 'bed_private', words: 'Bed space: Private' },
  { kind: 'bed_vip', words: 'Bed space: VIP' },
  { kind: 'orals', words: 'Orals' },
  { kind: 'injectable', words: 'Injectable' },
  { kind: 'infusion_cannulation', words: 'Infusion / Cannulation' },
  { kind: 'consumables', words: 'Consumables' },
  { kind: 'antibiotics', words: 'Antibiotics' },
  { kind: 'take_home_drugs', words: 'Take Home Drugs' },
  { kind: 'others', words: 'Others' },
]

// The lines worked out from the stay, and the first kinds, for their words.
const MORE_WORDS: Partial<Record<BillKind, string>> = {
  medicines_given: 'Medicines given',
  lab_tests: 'Laboratory tests',
  procedure: 'Procedure',
  operation: 'Operation',
  bed: 'Bed fee',
  consultation: 'Consultation',
  dressing: 'Dressing',
  catheter: 'Catheter',
  other: 'Other',
}

export function billKindWords(kind: BillKind): string {
  return BILL_KINDS.find((one) => one.kind === kind)?.words ?? MORE_WORDS[kind] ?? 'Others'
}

// ===== 2. Shapes =====
export type BillLine = { id: number; kind: BillKind; item: string; amount: number }
export type Bill = {
  id: number
  patient_id: number
  note: string | null
  status: 'awaiting_payment' | 'paid' | 'voided'
  created_at: string
  created_by: string
  // Taken off by its maker or an admin (requests 356, 365). 0 when none.
  discount: number
  // Deposits taken on this bill so far (request 365). A stay's deposits are
  // in the stay's balance instead.
  deposited: number
  // The stay it belongs to (an inpatient's bill), or null.
  admission_id: number | null
  patient: { full_name: string; patient_number: string } | null
  maker: { full_name: string } | null
  lines: BillLine[]
  // Each time it was changed, the newest first, with what it said before.
  edits: {
    id: number
    edited_at: string
    editor: { full_name: string } | null
    lines_before: { amount: number }[]
    discount_before: number
  }[]
}

const COLUMNS =
  'id, patient_id, note, status, created_at, created_by, admission_id, discount, deposited, ' +
  'patient:patients(full_name, patient_number), ' +
  'maker:staff!bills_created_by_fkey(full_name), ' +
  'lines:bill_lines(id, kind, item, amount), ' +
  'edits:bill_edits(id, edited_at, lines_before, discount_before, editor:staff!bill_edits_edited_by_fkey(full_name))'

// Numbers as numbers, the lines in their order, the newest change first.
function tidy(bill: Bill): Bill {
  return {
    ...bill,
    discount: Number(bill.discount ?? 0),
    deposited: Number(bill.deposited ?? 0),
    lines: [...bill.lines]
      .sort((a, b) => a.id - b.id)
      .map((line) => ({ ...line, amount: Number(line.amount) })),
    edits: [...(bill.edits ?? [])].sort((a, b) => b.id - a.id),
  }
}

// The total of a bill, for the eye only.
export function billTotal(bill: Pick<Bill, 'lines'>): number {
  return bill.lines.reduce((sum, line) => sum + line.amount, 0)
}

// What is left to pay: the lines less the discount (request 356).
export function billDue(bill: Pick<Bill, 'lines' | 'discount'>): number {
  return billTotal(bill) - Number(bill.discount ?? 0)
}

// The same, less the deposits taken on it (request 365).
export function billLeft(bill: Pick<Bill, 'lines' | 'discount' | 'deposited'>): number {
  return billDue(bill) - Number(bill.deposited ?? 0)
}

// The discount as a share of the total, one decimal: 11.1 for 5,000 of 45,000.
export function discountPercent(discount: number, total: number): number {
  if (!(total > 0) || !(discount > 0)) return 0
  return Math.round((discount / total) * 1000) / 10
}

// ===== 3. Read =====
// toPay: only bills not paid yet (the Front Desk's list). With a patient:
// that patient's only. Voided bills never show.
export async function listBills(
  client: SupabaseClient,
  { patientId, toPay = false }: { patientId?: number; toPay?: boolean },
): Promise<Bill[] | null> {
  let query = client.from('bills').select(COLUMNS).neq('status', 'voided')
  if (toPay) query = query.eq('status', 'awaiting_payment')
  if (patientId) query = query.eq('patient_id', patientId)
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error || !data) return null
  return (data as unknown as Bill[]).map(tidy)
}

// One bill, to change it. undefined: it could not be read.
export async function getBill(
  client: SupabaseClient,
  billId: number,
): Promise<Bill | null | undefined> {
  const { data, error } = await client.from('bills').select(COLUMNS).eq('id', billId).maybeSingle()
  if (error) return undefined
  return data ? tidy(data as unknown as Bill) : null
}

// ===== 4. Add, pay, void =====
// Each answers the words to show when it did not go, or null.
export async function addBill(
  client: SupabaseClient,
  patientId: number,
  lines: { kind: BillKind; item: string; amount: number }[],
  note: string,
  discount = 0,
): Promise<string | null> {
  const { data, error } = await client.rpc('add_bill', {
    patient: patientId,
    lines,
    bill_note: note.trim() || null,
    discount,
  })
  if (error?.code === '42501') return 'Only a doctor or the matron adds a bill.'
  if (data === 'discount_not_changed')
    return 'This bill was already sent, with its first discount. It can no longer change here.'
  // "already_sent": the same bill went a moment ago (a double tap).
  if (error || (data !== 'sent' && data !== 'already_sent')) {
    return 'The bill could not be sent. Check the internet and try again.'
  }
  return null
}

// Said when the amount on the screen is no longer the amount to pay.
export const AMOUNT_CHANGED =
  'The amount to pay changed. Tap Take payment again to see the new amount.'

// Paid at another desk a moment ago. Saying "Payment saved" here would let two
// desks each take the money (found 2026-12-23).
export { ALREADY_PAID }

export const CANCELLED = 'The doctor cancelled this bill.'

// Why a bill can no longer be paid, in words, or null when it still can (or
// when the internet is away).
export async function whyClosed(client: SupabaseClient, billId: number): Promise<string | null> {
  const { data } = await client.from('bills').select('status').eq('id', billId).maybeSingle()
  if (data?.status === 'paid') return ALREADY_PAID
  if (data?.status === 'voided') return CANCELLED
  return null
}

export async function payBill(
  client: SupabaseClient,
  billId: number,
  mode: PaymentMode,
  // What was left to pay when the form was opened. The database compares it
  // while it holds the bill, so a change at the same moment cannot slip past,
  // and writes the payment's lines from the bill itself.
  left: number,
): Promise<string | null> {
  const { data, error } = await client.rpc('pay_bill_if_same', {
    bill: billId,
    lines: [{ label: 'Bill', amount: left }],
    paid_by: mode,
    amount_due: left,
  })
  if (data === 'changed') return AMOUNT_CHANGED
  if (data === 'voided') return CANCELLED
  if (data === 'already_paid') return ALREADY_PAID
  if (error || data !== 'paid') {
    return 'The payment could not be saved. Check the internet and try again.'
  }
  return null
}

// With the person's PIN (request 334). Answers null, 'locked' or the words.
export async function voidBill(
  client: SupabaseClient,
  billId: number,
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('void_bill', { bill: billId, pin })
  const refused = pinRefusal(data)
  if (refused) return refused
  if (data === 'already_paid') return 'This bill is already paid, so it cannot be cancelled.'
  if (data === 'has_deposit')
    return 'A deposit is already paid, so this bill cannot be cancelled. Edit it instead.'
  if (error?.code === '42501') return 'Only the person who made a bill can cancel it.'
  if (error || data !== 'voided')
    return 'That could not be saved. Check the internet and try again.'
  return null
}

// Its maker or an admin takes an amount off a bill waiting for payment; 0
// clears it. With the person's PIN (372). Answers null when it saved, 'locked'
// or the words to show (356, 365).
export async function setDiscount(
  client: SupabaseClient,
  billId: number,
  amount: number,
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('set_bill_discount', { bill: billId, amount, pin })
  const refused = pinRefusal(data)
  if (refused) return refused
  if (error?.code === '42501') return 'Only an admin, or who made the bill, gives a discount.'
  if (error?.code === '22023') return 'The discount must be less than the total.'
  if (data === 'already_paid') return 'This bill is already paid, so its discount cannot change.'
  if (data === 'voided') return 'This bill was cancelled.'
  if (data === 'below_deposit') return BELOW_DEPOSIT
  if (error || data !== 'saved')
    return 'The discount could not be saved. Check the internet and try again.'
  return null
}

export const BELOW_DEPOSIT = 'The patient already paid more than that as a deposit.'

// ===== 4b. What is left, a deposit, and changing a bill (request 365) =====
// What the Front Desk may take now: the bill less its discount and deposits,
// or the stay's balance. Null when it could not be read.
export async function billToPay(client: SupabaseClient, billId: number): Promise<number | null> {
  const { data, error } = await client.rpc('bill_to_pay', { bill: billId })
  return error || data === null ? null : Number(data)
}

// Part of a bill is a deposit. Answers null when it is saved, or the words.
export async function takeDeposit(
  client: SupabaseClient,
  billId: number,
  amount: number,
  mode: PaymentMode,
): Promise<string | null> {
  const { data, error } = await client.rpc('take_bill_deposit', {
    bill: billId,
    amount,
    paid_by: mode,
  })
  if (data === 'taken') return null
  if (data === 'already_taken')
    return 'You took this same deposit a moment ago. It is saved once, not twice.'
  if (data === 'covers_it') return 'That pays all of it. Cancel, then tap Take payment.'
  if (data === 'already_paid') return ALREADY_PAID
  if (data === 'voided') return CANCELLED
  if (error?.code === '42501') return 'Only the Front Desk takes money.'
  return 'The deposit could not be saved. Check the internet and try again.'
}

// Its maker or an admin changes a bill not paid yet, with their PIN (372).
export async function editBill(
  client: SupabaseClient,
  // The bill as the form was opened with it. Changed since: not saved.
  bill: Bill,
  lines: { kind: BillKind; item: string; amount: number }[],
  note: string,
  discount: number,
  pin: string,
): Promise<PinResult> {
  const { data, error } = await client.rpc('edit_bill_if_same', {
    bill: bill.id,
    lines,
    bill_note: note.trim() || null,
    discount,
    discount_seen: bill.discount,
    changes_seen: bill.edits.length,
    pin,
  })
  const refused = pinRefusal(data)
  if (refused) return refused
  if (data === 'saved') return null
  if (data === 'changed')
    return 'Somebody else changed this bill. Go back to the patient and open it again.'
  if (data === 'later_bill')
    return 'A later bill counts the medicines given after this one, so that line stays here.'
  if (data === 'already_paid') return 'This bill is already paid, so it cannot be changed.'
  if (data === 'voided') return 'This bill was cancelled.'
  if (data === 'below_deposit') return BELOW_DEPOSIT
  if (error?.code === '42501') return 'Only an admin, or who made the bill, changes it.'
  if (error?.code === '22023') return 'Each line needs a name and an amount, like 5,000.'
  return 'The bill could not be saved. Check the internet and try again.'
}

// ===== 5. The stay's statement (request 240, 2026-11-23) =====
// Everything charged and paid since admission, and the balance. Medicine and
// test names are for the doctor and the Front Desk on screen; the receipt
// shows only the bill's lines.
export type Statement = {
  admitted: boolean
  admission_id?: number
  admitted_at?: string
  // dose_price and amount are null when neither the chart nor the drug's
  // standard has a price (request 247): the doctor types it.
  medicines?: {
    id?: number
    medicine: string
    doses: number
    dose_price: number | null
    amount: number | null
  }[]
  // unpriced: the names on it with no price (withUnpriced in orders.ts).
  prescriptions?: {
    id: number
    at: string
    paid: boolean
    drugs: string
    amount: number | null
    unpriced?: string[]
  }[]
  labs?: {
    id: number
    at: string
    paid: boolean
    tests: string
    amount: number | null
    unpriced?: string[]
  }[]
  bills?: { id: number; at: string; status: Bill['status']; total: number }[]
  billed?: number
  deposits?: number
  paid?: number
  balance?: number
}

// null: not allowed, or no network.
export async function loadStatement(
  client: SupabaseClient,
  patientId: number,
): Promise<Statement | null> {
  const { data, error } = await client.rpc('bill_statement', { patient: patientId })
  if (error || !data) return null
  return data as Statement
}

// The total of a list of amounts, ignoring the ones with no price.
export function sumOf(amounts: (number | null | undefined)[]): number {
  return amounts.reduce<number>((sum, amount) => sum + Number(amount ?? 0), 0)
}

// ===== 6. The bill a payment paid, for its receipt =====
export async function billForPayment(
  client: SupabaseClient,
  paymentId: number,
): Promise<Bill | null> {
  const { data } = await client
    .from('bills')
    .select(COLUMNS)
    .eq('payment_id', paymentId)
    .maybeSingle()
  if (!data) return null
  return tidy(data as unknown as Bill)
}

// The balance in words: what is owed, or that more was paid than billed.
export function balanceWords(balance: number, money: (amount: number) => string): string {
  if (balance >= 0) return money(balance)
  return `${money(0)} (${money(-balance)} more was paid)`
}
