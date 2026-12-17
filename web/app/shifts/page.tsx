/*
 * app/shifts/page.tsx: Shifts, who extended their shift and the shift
 * patterns to approve (request 346).
 *
 * Why: Anthony, 2026-12-17: Home showed a red card for each extended
 * shift and blocked the screen. Home now has one line, and it opens this
 * page, where each person is listed with Decide (Allow, or End shift with
 * the admin's PIN) and each learned pattern with Approve or Change.
 *
 * Who: the admin (extended shifts) and the matron (patterns). Anybody else
 * is told so; the database refuses them anyway.
 *
 * Never: end a shift without the admin's PIN.
 */
'use client'

import styles from './shifts.module.css'
import AppShell from '@/components/shell/AppShell'
import Icon from '@/components/shell/Icon'
import ShiftWatchCard from '@/components/shifts/ShiftWatchCard'
import { useRightPage } from '@/lib/auth/routes'
import { useAuth } from '@/lib/auth/session'

export default function ShiftsPage() {
  const auth = useAuth()
  useRightPage(auth.status, '/shifts/')
  const { client, staff } = auth
  if (auth.status !== 'ready' || !client || !staff) return null
  const allowed = staff.can_admin || staff.role === 'matron'

  return (
    <AppShell>
      <div className={styles.page}>
        <div className={styles.head}>
          <span className={styles.headIcon}>
            <Icon name="clock" size={22} />
          </span>
          <div>
            <h2>Shifts</h2>
            <p className={styles.muted}>
              Who extended their shift, and the shift patterns to approve.
            </p>
          </div>
        </div>
        {allowed ? (
          <ShiftWatchCard
            client={client}
            staff={staff}
            emptyText="Nobody extended their shift, and no shift pattern waits for you."
          />
        ) : (
          <p className={styles.muted}>Only the admin and the matron open this page.</p>
        )}
      </div>
    </AppShell>
  )
}
