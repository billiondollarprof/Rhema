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
5. **Every SMS ends "To stop these messages, tell our front desk."**
   (Anthony, 2026-12-17: no two-way SMS number, so nothing extra to pay.)
   The front desk switches messages off on the patient's file (point 6).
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

## 7. Secrets (GitHub secrets, put on the Worker by the deploy)

Since 2026-12-16 (request 337) every key is a **GitHub secret**, one for
each site, and each deploy puts it on that site's Worker, as with the email
key. A key not added yet is named in the deploy log and skipped.

| GitHub secret (add `_TESTING` and `_LIVE`) | What it is |
|---|---|
| `WHATSAPP_TOKEN` | Meta's permanent access token for the app (a System User token) |
| `WHATSAPP_PHONE_ID` | The phone number ID (not the phone number) |
| `WHATSAPP_APP_SECRET` | The app secret, so the Worker can check a call really came from Meta |
| `WHATSAPP_VERIFY_TOKEN` | A check word we make up and also type into Meta's webhook form |
| `SMS_API_KEY`, `SMS_USERNAME`, `SMS_SENDER`, `SMS_CALLBACK_KEY` | The SMS company's, once he chooses it |
| `MESSAGES_ONLY_TO_TESTING` | Testing only: the phones testing may message, `234...`, commas between |

**Testing never gets a messaging key without `MESSAGES_ONLY_TO_TESTING`**,
so testing can never message a real patient in the testing data.

The database calls reuse `PUSH_SECRET`, which already matches
`rhema_push_secret` in the database vault. No new database key.

**The timer** is already built: the live Worker runs every 2 hours
(`wrangler.jsonc`, crons) and sends only from 08:00 to 19:59 WAT. Nothing
to set up. Testing has no timer: the admin presses **Send waiting messages
now** in Automations (testing only, request 337).

## 8. Once Meta approves the number (the 24 hour list)

Steps on Meta's screens come from his screenshots at the time
(`docs/DASHBOARD-SCREENS.md`), never from memory.

1. Submit the 16 templates in `docs/WHATSAPP-TEMPLATES.md` (Utility,
   English `en`, buttons 👍 👎).
2. Add the GitHub secrets above, `_LIVE` for the hospital's number.
3. Point the number's webhook at
   `https://rhemamedical.app/api/whatsapp/webhook`, with the check word,
   and subscribe to `messages` (an override for this number only if the
   account is shared).
4. Add a payment card in Meta, so templates can go (a free answer within
   24 hours of a patient's message needs no card).
5. Deploy (the next go-live puts the keys on), then in Automations the
   admin switches on each message whose template Meta approved.
6. SMS: choose the company and register the sender name "RHEMA".

**Testing before the card (his two ways, 2026-12-16):**

- **Free:** on Meta's test number, with the testing site's keys and his
  phone in `MESSAGES_ONLY_TO_TESTING`, and the webhook pointed at
  `https://testing.rhemamedical.app/api/whatsapp/webhook`: he sends a WhatsApp to the test
  number; it shows in Automations, Messages from patients on testing; he
  answers from there; it lands on his WhatsApp.
- **A real template:** he registers his own phone as a patient on testing,
  makes a message due (for example a lab test with results, then "Tell the
  patient the results are ready"), and presses Send waiting messages now.
  No date has to be faked. The template must be approved on the account
  the test number belongs to, and his phone added there as a test
  recipient.

## 9. Lab results ready, births and vaccines (requests 319 to 325)

Built 2026-12-15. The database went onto the testing database the same day
with his yes ("your SQL bash is approved") and 0 security warnings. The
screens were built the same day. The 3 new messages start switched off.

### 9a. Lab results ready

- **Only outpatients**, never a patient in the hospital (Anthony, request
  323).
- **Only when the whole request is complete.** A part sent with the rest
  to come is only recorded (request 322).
- **A test asked for on an earlier day:** the message goes by itself the
  day the results are complete.
- **Ready the same day:** the lab scientist's button, "Tell the patient the
  results are ready", on the Saved screen after the last result. The
  screen says plainly when no message goes (in the hospital, no phone,
  messages stopped, already told today, or switched off).
- **Words:** "Dear {name}, your test results are ready. Please come and see
  the doctor." Never the test name or the result.
- Results never go to the front desk. The front desk sees only the request
  and the payment.
- **Email of the result:** only to a patient who asks, later, with its own
  yes.

### 9b. Births and the baby's vaccines (requests 323, 324, 325)

**No message before the birth** (Anthony, 323).

1. **At antenatal.** The nurse picks how far gone the mother is: the
   months, then the weeks and days if she knows them. The app shows at
   once "Due in 50 days" and the probable birth date (280 days from the
   start), and counts down from then on. It sits at the top of her file.
2. **30 days before the due date.** She goes on the nurses' **Due for
   birth** list on Home, the nearest first, with the nurse who last saw
   her. Any nurse may deliver, so every nurse and the admin see it (no
   midwife role). Past the due date with no
   birth recorded, the nurses are told on Notifications.
3. **Baby born** shows on her file at any time, because a baby can come
   early (request 326). It is for a baby born alive only. The day (Today, Yesterday,
   or another day in the last 3 months), the time, girl or boy, and the
   weight (picked). Twins: Add another baby. Each baby gets a file, "Baby
   of <mother>", in her family, with her phone and address. Anything else
   is **Pregnancy ended another way**: no reason, and no record of the
   child.
4. **The baby's record** shows Vaccines under the vital signs: the next
   visit and whether it is due now or missed, like a reminder. The nurse
   ticks what was given from the visit's list; a vaccine not on the list is
   typed with Other and joins the list for everybody. A wrong one is
   removed with a reason and stays in the log.
5. **After discharge** the mother gets a message the day before each
   vaccine visit, once the first vaccine is recorded here, and one missed
   reminder 7 days after a visit not recorded.
6. **The admin** changes each visit's vaccines in Admin, Vaccines.

**The schedule** it starts with (national programme, from published
summaries; the nurses check it against their card): at birth (BCG, oral
polio 0, hepatitis B 0), 6, 10 and 14 weeks, 6 months (vitamin A), 9
months (measles, yellow fever, meningitis A), 15 months (second measles).

**Data protection:** his yes under the Nigeria Data Protection Act, given
up front with the design (request 323).

**Messages, switched off until he switches them on and Meta approves the
templates:** `vaccine_tomorrow`, `vaccine_missed`, `lab_ready`.
