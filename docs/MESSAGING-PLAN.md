# MESSAGING-PLAN.md

Messages to patients, requests 312, 315, 316 and 317: WhatsApp first, SMS
when WhatsApp cannot reach them. Written 2026-12-14 with Anthony's
decisions of that day. **Built on 2026-12-14** (migration
`20261214062417_messaging.sql`, `worker/src/messaging.ts`, the Automations
page and the patient file). Nothing is sent until he connects the number,
Meta approves the templates and the admin switches a message on.

---

## 1. The 6 messages (Anthony, 2026-12-14, requests 316 and 317)

| Message | When | How |
|---|---|---|
| Antenatal, the day before | Return set 7 or more days ahead | WhatsApp, then SMS |
| Antenatal, the morning of the day | Return set less than 7 days ahead | WhatsApp, then SMS |
| Appointment, the day before | "Comes back" set 7 or more days ahead | WhatsApp, then SMS |
| Appointment, the morning of the day | "Comes back" set less than 7 days ahead | WhatsApp, then SMS |
| Check-up after discharge | 3 days after discharge | WhatsApp, then SMS |
| Birthday wishes | On the birthday (29 Feb on 28 Feb) | SMS only |

- **Every return gets exactly one reminder**, never two (his words: "so
  that we don't send you 2 reminders"). The same rule for antenatal and
  every other appointment.
- The check-up is worded as utility (medicines, call if worried), so it
  stays on WhatsApp. Birthday wishes are marketing to Meta, so SMS only.
- No message carries a diagnosis, a test result or a drug name.
- Every message starts **switched off**. The admin switches each one on in
  Automations, after Meta approves its template.
- Appointment times are not stored, only the day. A time field is a
  question for Anthony.

## 2. How a message travels

1. Every 2 hours from 08:00 to 19:00 WAT, the Worker (the program that
   serves the site) asks the database who is due today. Each becomes one
   row in the queue. Live only; testing has no timer.
2. The Worker sends each row on WhatsApp, once.
3. Meta calls our webhook (an address Meta calls to tell us what happened
   to each message): sent, delivered, read, or failed.
4. **Failed: the SMS goes at once** (his decision, 316).
5. SMS failed too: the row says "not reached". Never tried again.

**No retries and no doubles:** one row per patient, message and day; a row
is claimed with a lock before sending; a status only moves forward; a
failed WhatsApp turns into an SMS once; Meta's and the SMS company's
message numbers are unique. If Meta's news arrives before our own save, it
is kept and applied when the save lands.

On testing, only the numbers in `MESSAGES_ONLY_TO` can ever be messaged.

## 3. Opting out

1. **The first message** to each patient adds "RHEMA Medical Center sends
   only reminders and check-ins. No adverts." (his design). So each
   WhatsApp message has 2 templates at Meta: with this line and without.
2. **Every WhatsApp message has 2 quick reply buttons:** 👍 and 👎.
3. **👎:** the system asks at once "Would you like to stop these
   messages?", with "Stop messages" and "Keep them".
4. **Stop messages:** no more messages to that phone, by WhatsApp or SMS.
5. **Every SMS ends "Reply STOP to stop these messages."** STOP by SMS does
   the same. This needs a two-way SMS number from the SMS company, which
   costs extra (to price when he chooses the company).
6. **The front desk and the admin** can stop or start messages on the
   patient's file (his yes, 317). Logged in the activity log.

## 4. The extra field

- **Doctor:** "Comes back" on the consultation note: In 1 week, In 2 weeks,
  In 1 month, In 3 months, or a date. Shows on the saved note.
- **Midwife:** nothing new. The antenatal visit already has "Return".

## 5. The Messages place in Automations (317)

- Admin only. A list of conversations (name, last words, "n new",
  Stopped), and the conversation itself: our messages, the 👍 👎 taps, and
  what the patient typed.
- The admin answers with a ready answer or their own words, on WhatsApp.
  WhatsApp allows a free answer only within 24 hours of the patient's last
  message; after that the screen says to call the patient.
- Each read and each answer goes in the activity log.

## 6. The cost (research 2026-12-14)

Meta's own page could not be opened from this session; these come from
rate-card sites that agree. WhatsApp Manager shows the real price.

| Message | WhatsApp category | Each |
|---|---|---|
| Reminders and check-up | Utility | about $0.0067 (about ₦9) on WhatsApp |
| Birthday wishes | Marketing | SMS only, about ₦5.40 to ₦6.50 |
| SMS when WhatsApp fails | | about ₦5.40 to ₦6.50 |

Meta charges only for a delivered message. SMS: Africa's Talking ₦5.40 (the
Worker is written for it), BulkSMSNigeria and Termii about ₦6.49 before
VAT. The transactional route, with a registered sender name "RHEMA".

## 7. Secrets (Cloudflare secrets on the Worker)

`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET` (checks Meta's
signature), `WHATSAPP_VERIFY_TOKEN` (the webhook check word),
`SMS_API_KEY`, `SMS_USERNAME`, `SMS_SENDER`, `SMS_CALLBACK_KEY`, and on
testing `MESSAGES_ONLY_TO`. The database calls reuse `PUSH_SECRET`, which
already matches `rhema_push_secret` in the database vault.

## 8. What Anthony does (later, from his screens)

1. Add the new number to the WhatsApp Business account and verify it.
2. Submit 10 templates: the 5 WhatsApp messages, each with and without the
   first-message line. Body gaps: {{1}} the name, and {{2}} the date for
   the two "day before" messages. Buttons: 2 quick replies, 👍 and 👎.
3. Point the number's webhook at `/api/whatsapp/webhook` (an override for
   this number only, because the account is shared with Amara).
4. Choose the SMS company and register the sender name.

## 9. Next: the 2 messages Anthony chose (request 319, plan written 2026-12-14)

Not started. Waiting for his answers to the questions below.

### 9a. Lab results ready

- **When:** the moment the whole request is complete (every test has its
  whole result). A part sent with the rest to come is only recorded, and
  the patient gets no message (Anthony, 2026-12-15, request 322).
- **Words:** "Dear {name}, your test results are ready. Please see the
  doctor at RHEMA Medical Center." Never the test name or the result.
- **How:** WhatsApp first, SMS at once if it fails, like the other 6.
- **Database:** one new kind (`lab_ready`), switched off, and the queue
  gets the row when the lab sends. Nothing new on the lab's screen.
- Today results never go to the front desk: they are saved in the
  patient's record, and the doctor who asked gets a phone alert.

### 9b. Child immunisation reminders (redesigned for request 321, 2026-12-15)

Anthony: "catch all children born in that hospital by being the first to
send a reminder even before the child ever takes any."

**The schedule** (national programme, from published summaries; to be
checked against the card the hospital's nurses use): at birth (BCG, oral
polio, hepatitis B), 6 weeks, 10 weeks, 14 weeks, 6 months (vitamin A),
9 months (measles, yellow fever), 15 months (second measles). The birth
doses are the first ones: hepatitis B is best in the first 24 hours.

**The design: 3 catch points, so no child is missed.**
1. **Before the birth.** The mother is already on file for antenatal,
   with her phone and her last period. Her due date is worked out (last
   period plus 280 days). About 2 weeks before it, one message: "When your
   baby is born, the first vaccines are given at birth, before you go home.
   RHEMA Medical Center will remind you of each one." The first reminder,
   before the child has any.
2. **At the birth.** A "Baby born" button on the mother's file: the date,
   boy or girl, the weight (picked). The baby's file is made in the
   mother's family at once, with her phone. The baby's file shows "Birth
   vaccines due" until the nurse ticks them, so no baby leaves without
   them, or the front desk sees it.
3. **Every vaccine after.** The nurse ticks each vaccine given (buttons,
   never typed). The next one is worked out, and the parent gets a
   reminder the day before. Not ticked a week after it was due: one
   "missed" reminder. A baby born elsewhere and registered later joins at
   step 3 from the date of birth.

**Database (for his yes, as SQL):** a births table (mother, baby, date,
weight); a vaccines table (baby, vaccine, given on, by whom); the
schedule as a pick list; new message kinds, all switched off at first.
**Data protection:** it stores each baby's vaccines, so it is his yes
under the Nigeria Data Protection Act.
