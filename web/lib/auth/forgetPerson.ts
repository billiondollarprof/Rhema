/*
 * lib/auth/forgetPerson.ts: everything this device lets go of when one person
 * signs out of it.
 *
 * Why: in one place, so a new thing kept on the device is also wiped here
 *      (moved out of session.tsx, request 363, 2026-12-23).
 * Never: wipe the entries not sent yet. They stay and are sent when this
 *      person signs in here again.
 */
import { wipeRecordCopy } from '@/lib/offline/recordCopy'
import { wipeDrafts } from '@/lib/drafts/drafts'
import { wipeCopy } from '@/lib/offline/patientCopy'
import { forgetAll } from '@/lib/cache/memory'
import { clientFor, dropClient } from './clients'
import { endDeviceAlerts, forgetThisDevice } from '@/lib/attention/push'
import { listAccounts, removeAccount } from './device-accounts'

export async function forgetPerson(id: string) {
  // This person stops getting Call attention alerts on this device. A
  // slow network never holds up signing out: after 3 seconds it carries on.
  await Promise.race([
    forgetThisDevice(clientFor(id)),
    new Promise((done) => setTimeout(done, 3000)),
  ])
  try {
    await clientFor(id).auth.signOut({ scope: 'local' })
  } catch {
    // Offline or already gone: still forget them on this device.
  }
  dropClient(id)
  // The copy of recent patients and the records kept for no network go.
  // Entries not sent yet STAY on this device and are sent when this person
  // signs in here again (Anthony, 2026-11-17, request 224: "we just don't
  // want them to lose data").
  wipeCopy(id)
  void wipeRecordCopy(id)
  // Unsaved drafts go too (request 227j: "if they log out, it wipes").
  void wipeDrafts(id)
  // And what the screens kept in memory (request 145).
  forgetAll(id)
  removeAccount(id)
  // Nobody left on this device: its alerts end too (request 327c).
  if (listAccounts().length === 0) void endDeviceAlerts()
}
