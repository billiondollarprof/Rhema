/*
 * The rest of an old card, folded away: contact and next of kin.
 *
 * Why: lifted out of a page that had grown past 500 lines (request 363, 2026-12-23).
 *      It draws and tells the page; the page keeps the data and the saving.
 * Never: read or save anything by itself.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { StaffMember } from '@/lib/auth/session'
import OptionSelect from '@/components/options/OptionSelect'
import styles from '../../_parts/patients.module.css'
import fileStyles from '../../_parts/files.module.css'
import payStyles from '../../_parts/payments/payments.module.css'

export function MoreDetails({
  more,
  setMorePart,
  client,
  staff,
  tried,
  emailWrong,
  kinPhoneWrong,
}: {
  more: {
    email: string
    address: string
    town: string
    lga: string
    state: string
    kinName: string
    kinRelationship: string
    kinPhone: string
  }
  setMorePart: (
    key:
      'email' | 'address' | 'town' | 'lga' | 'state' | 'kinName' | 'kinRelationship' | 'kinPhone',
  ) => (value: string) => void
  client: SupabaseClient
  staff: StaffMember
  tried: boolean
  emailWrong: 'Check the email.' | null
  kinPhoneWrong: 'Type an 11 digit phone number, like 08031234567.' | null
}) {
  return (
    <details className={payStyles.more}>
      <summary>More details (optional): address, next of kin, email</summary>
      <div className={styles.field}>
        <label htmlFor="old-address">Address</label>
        <input
          id="old-address"
          className={styles.input}
          maxLength={200}
          value={more.address}
          onChange={(event) => setMorePart('address')(event.target.value)}
        />
      </div>
      <div className={fileStyles.fields2}>
        <div className={styles.field}>
          <label htmlFor="old-town">Town / City</label>
          <OptionSelect
            client={client}
            staffId={staff.id}
            list="town"
            id="old-town"
            value={more.town}
            onChange={setMorePart('town')}
            placeholder="Choose the town"
            otherLabel="Type the town"
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="old-lga">Local government (LGA)</label>
          <OptionSelect
            client={client}
            staffId={staff.id}
            list="lga"
            id="old-lga"
            value={more.lga}
            onChange={setMorePart('lga')}
            placeholder="Choose the LGA"
            otherLabel="Type the local government"
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="old-state">State</label>
          <OptionSelect
            client={client}
            staffId={staff.id}
            list="state"
            id="old-state"
            value={more.state}
            onChange={setMorePart('state')}
            placeholder="Choose the State"
            otherLabel="Type the State"
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="old-email">Email</label>
          <input
            id="old-email"
            className={styles.input}
            type="email"
            inputMode="email"
            value={more.email}
            aria-invalid={tried && emailWrong ? 'true' : undefined}
            onChange={(event) => setMorePart('email')(event.target.value)}
          />
          {tried && emailWrong ? <small className={styles.error}>{emailWrong}</small> : null}
        </div>
      </div>
      <span className={fileStyles.fieldTitle}>Next of kin</span>
      <div className={fileStyles.fields2}>
        <div className={styles.field}>
          <label htmlFor="old-kin-name">Full name</label>
          <input
            id="old-kin-name"
            className={styles.input}
            maxLength={120}
            value={more.kinName}
            onChange={(event) => setMorePart('kinName')(event.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="old-kin-relationship">Relationship</label>
          <OptionSelect
            client={client}
            staffId={staff.id}
            list="relationship"
            id="old-kin-relationship"
            value={more.kinRelationship}
            onChange={setMorePart('kinRelationship')}
            placeholder="Choose the relationship"
            otherLabel="Type the relationship"
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="old-kin-phone">Phone</label>
          <input
            id="old-kin-phone"
            className={styles.input}
            inputMode="tel"
            placeholder="08031234567"
            value={more.kinPhone}
            aria-invalid={tried && kinPhoneWrong ? 'true' : undefined}
            onChange={(event) => setMorePart('kinPhone')(event.target.value)}
          />
          {tried && kinPhoneWrong ? <small className={styles.error}>{kinPhoneWrong}</small> : null}
        </div>
      </div>
    </details>
  )
}
