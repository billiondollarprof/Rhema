# MESSAGING-PLAN.md

The plan for requests 312, 315 and 316: messages to patients, WhatsApp
first, SMS when WhatsApp cannot reach them. Written 2026-12-14, with
Anthony's decisions of the same day. Nothing is built yet. The database
batch (section 5) waits for his yes.

---

## 1. The 4 messages that go first (Anthony, 2026-12-14)

1. **Antenatal reminder.** The day before the antenatal visit's "Return"
   date, which the midwife already sets on the visit.
2. **Appointment reminder.** The day before any other appointment. The
   doctor sets a new "Come back on" date on the consultation note (the one
   extra field, section 4).
3. **Birthday wishes.** On the birthday. A 29 February birthday gets its
   wishes on 28 February in other years.
4. **3 day check-in.** 3 days after discharge: how are you doing, call the
   hospital if anything, finish your medicine.

**Reminders only when the date is 7 or more calendar days away** from the
day it was set (his words: "especially when their appointment is like in 7
days time, because it's easy for somebody to just forget"). A patient told
to come back in 3 days does not get one.

No message carries a diagnosis, a test result or a drug name.

## 2. How a message travels

1. 08:00 WAT, the Worker's daily timer (the program that already serves
   the site runs it) asks the database who is due today. Each one becomes
   one row in the queue.
2. The Worker sends each row on WhatsApp, once.
3. Meta calls our webhook (an address Meta calls to tell us what happened
   to each message): sent, delivered, read, or failed.
4. **Failed: the SMS goes in seconds** (his decision). A number with no
   WhatsApp fails at once, so there is no waiting.
5. SMS failed too: the row says "not reached". It is never tried again.

**No retries and no doubles** (his words: "There's nothing like a retry.
Idempotency... and double this thing is checked for"):
- The database refuses a second row for the same patient, the same
  message and the same day.
- A row is "claimed" before sending, with a lock, so two timers running at
  once cannot both send it.
- A status only moves forward. Meta sometimes calls twice with the same
  news; the second call changes nothing.
- A failed WhatsApp turns into an SMS exactly once.
- Meta's and the SMS company's message numbers are unique in the
  database, so the same reply or status cannot be stored twice.

## 3. Opting out (Anthony, 2026-12-14)

No consent question at registration (his reason: the front desk cannot ask
every time, and may be registering an emergency).

1. **The first message** to each patient adds one line: "RHEMA Medical
   Center sends only reminders and check-ins. No adverts." (his design).
   So each of the 4 messages has 2 templates at Meta: with this line, for
   a patient's first message, and without it.
2. **Every message has 2 quick reply buttons** (buttons under the message
   that send a fixed answer when tapped, as on Amara): 👍 and 👎.
3. **👎:** the system answers at once, "Would you like to stop these
   messages?", with 2 buttons: "Stop messages" and "Keep them".
4. **Stop messages:** the patient gets no more messages, by WhatsApp or
   SMS, and a short "Done. You will get no more messages." The front desk
   sees "No messages" on the patient's file.
5. The SMS ends with "Reply STOP to stop these messages." STOP by SMS does
   the same.
6. Suggestion, for his yes: the front desk can also switch messages off
   for a patient who asks at the desk.

The answers to a 👎 are free: once the patient replies, WhatsApp gives 24
hours in which our replies cost nothing.

## 4. The one extra field

- **Doctor:** "Come back on" on the consultation note, under the
  Treatment plan. Pick, never type: quick buttons None, 1 week, 2 weeks,
  1 month, 3 months, and Other (a date). It also prints on the note, so
  the nurses and the front desk see it.
- **Midwife:** nothing new. The antenatal visit already has "Return".
- **Front desk:** nothing new. "No messages" shows on the file of a
  patient who stopped them (and, if he says yes, a switch to turn them
  off on request).

## 5. What the database needs (one batch, for his yes)

Every new table: revoke all first, RLS on (rules that decide who can see
which rows), then only the rights it needs. Only the Worker writes the
queue. Each line below is one statement.

1. `consultation_notes` gets `come_back_on` (a date, not before the note's
   own day). The doctor's "Come back on".
2. `patients` gets `messages_off_at` and `messages_off_by` (patient or
   staff). Empty means messages are on.
3. New table `message_kinds`: the 4 messages, each with its WhatsApp
   template name, its SMS words, and on or off. The admin can switch one
   off. Starts with the 4 rows.
4. New table `message_queue`: one row per message. The patient's id (never
   the phone or the words), the kind, the day, the status, the message
   numbers from Meta and the SMS company, the error code, and the times.
   One row per patient, kind and day, enforced by the database.
5. New table `message_replies`: each 👍, 👎, Stop or Keep, against its
   message. Meta's reply number is unique.
6. Function `messages_due(day)`: who is due that day, leaving out anyone
   who stopped messages or has no phone. The Worker only.
7. Function `message_claim(id)`: takes a waiting row for sending, with a
   lock. The Worker only.
8. Function `message_update(...)`: moves a row's status forward only, and
   turns a failed WhatsApp into an SMS once. The Worker only.
9. Function `messages_stop(patient)`: the front desk or the patient's
   reply switches messages off. Logged in the activity log.
10. Function `messages_summary(from, to)`: counts for the admin: sent,
    delivered, by SMS, not reached, stopped. No names.
11. Every send and every stop goes in the activity log, by the queue
    number, never the name or the phone.

## 6. The cost (research 2026-12-14)

Meta's own price page could not be opened from this session; these come
from several rate-card sites, which agree. WhatsApp Manager shows the real
price before sending, so we confirm there.

| Message | WhatsApp category | WhatsApp, each | SMS, each |
|---|---|---|---|
| Antenatal reminder | Utility | about $0.0067 (about ₦9) | about ₦5.40 to ₦6.50 |
| Appointment reminder | Utility | about $0.0067 (about ₦9) | about ₦5.40 to ₦6.50 |
| Birthday wishes | Marketing (Meta's rule) | about $0.0516 (about ₦72) | about ₦5.40 to ₦6.50 |
| 3 day check-in | Marketing, maybe Utility | up to $0.0516 (about ₦72) | about ₦5.40 to ₦6.50 |

(Naira at about ₦1,400 to $1.)

- Meta charges only for a delivered message, so a failed WhatsApp costs
  nothing, and that patient's SMS is the only cost.
- Meta decides the category, not us. A greeting is marketing. A template
  that mixes a reminder with anything promotional becomes marketing.
- SMS providers found: Africa's Talking lists ₦5.40 on its own price page;
  BulkSMSNigeria and Termii about ₦6.49 before VAT. The SMS must use the
  transactional route (the one that still reaches numbers on DND, the
  network's Do Not Disturb block), with a registered sender name "RHEMA".
- Birthday wishes cost about 12 times more on WhatsApp than by SMS.

## 7. Secrets

Cloudflare secrets on the Worker, never in the code or the chat: the
WhatsApp token, the app secret that checks Meta's signature, the phone
number id, the webhook check word, and the SMS key.

## 8. What Anthony does on Meta's side

Steps come from his screens (CLAUDE.md 6, docs/DASHBOARD-SCREENS.md):
add the new number to the WhatsApp Business account, verify it, then
submit the 8 templates we draft together (the 4 messages, each with and
without the first-message line).
