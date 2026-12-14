# MESSAGING-PLAN.md

The plan for request 312 and 315: messages to patients, WhatsApp first,
SMS when WhatsApp does not reach them. Written 2026-12-14. Nothing here is
built yet. It waits for Anthony's yes on the questions in section 7.

---

## 1. What it does

Every day the system finds the patients who are due a message, sends it
on WhatsApp, and watches whether WhatsApp delivered it. When WhatsApp
cannot reach the person, the same message goes by SMS.

The messages already chosen (docs/FUTURE-FEATURES.md, 2026-10-29):

1. Appointment reminder, the day before. Today the only return date the
   system keeps is the antenatal visit's "return on" date.
2. Birthday wishes.
3. Wellness check-in, 3 days after discharge.
4. Check-up reminder, 1 month after discharge. The first to drop to save
   money (his words, 2026-10-29).

No message carries a diagnosis, a test result or a drug name. The words
say "your appointment at RHEMA tomorrow", never what it is for.

## 2. The parts

1. **Meta WhatsApp Cloud API.** His existing WhatsApp Business account
   (the Amara one), the new number added to it, and our templates
   approved by Meta. A template is a message written in advance with gaps
   for the name and the date. Meta must approve each one.
2. **An SMS provider in Nigeria.** Chosen after the cost comparison. It
   needs a registered sender name ("RHEMA"), and the route that still
   reaches numbers on DND (Do Not Disturb, the network's block on
   promotional SMS).
3. **The Rhema Worker** (the program that already serves the site). It
   gets three new jobs:
   - a daily timer that puts the due messages in the queue and sends them;
   - a webhook (an address Meta calls to tell us what happened to each
     message) at `/hooks/whatsapp`, which checks Meta's signature first;
   - an hourly look at the queue for WhatsApp messages that were never
     delivered, which then go by SMS.
4. **The database.** A queue of messages and the patient's choice about
   messages (section 4).

The Worker already has a timer (the backup timer), so no new service is
needed for this part.

## 3. How a message travels

1. 08:00 WAT: the timer finds who is due and adds one row per message to
   the queue. The same patient cannot get the same message twice on one
   day: the database refuses the second row.
2. The Worker sends each row on WhatsApp and keeps Meta's message number.
3. Meta calls the webhook: sent, then delivered, then read, or failed.
   Each call updates the row.
4. **Failed:** a number that has no WhatsApp fails within seconds (Meta's
   error 131026, "message undeliverable"). The SMS goes at once. There is
   no need to wait the hour.
5. **Sent but not delivered after 1 hour** (his rule): the phone may be
   off, or out of data. The SMS goes, and the row says so.
6. Read or delivered: done.
7. SMS also failed: the row says "not reached". The admin sees a count.

Meta charges only for messages that are delivered, so a failed WhatsApp
costs nothing. Delivered but late: the patient may get both, which is
rare and harmless.

## 4. What the database needs

All new tables start with revoke all and RLS on (CLAUDE.md 10). Only the
Worker writes to them. The exact SQL is shown as one batch before it runs.

1. **Message kinds** (`message_kinds`): one row per kind of message. Its
   name, the WhatsApp template name, the SMS words, and on or off, so the
   hospital can switch a paid message off.
2. **The queue** (`message_queue`): one row per message. The patient's id
   (not the phone, which is read from the patient's file when sending),
   the kind, the day it is for, the channel used, the status, Meta's and
   the SMS provider's message numbers, the error code, and the times. No
   message text is stored.
3. **The patient's choice** (two new fields on the patient's file):
   whether the patient agreed to messages, and when. A patient who
   replies STOP, or tells the front desk, is switched off.
4. **The due list** (a database function): who has a birthday today, an
   antenatal return date tomorrow, or a discharge 3 days ago, and agreed
   to messages.
5. **The activity log:** each send is logged by the queue row's number,
   never the phone or the name.
6. **Admin's view:** counts by day: sent, delivered, by SMS, not reached.

## 5. Secrets

Kept as Cloudflare secrets on the Worker, never in the code or the chat:
the WhatsApp token, the app secret that checks Meta's signature, the
phone number id, the webhook check word, and the SMS key.

## 6. Patient data (Nigeria Data Protection Act 2023)

A phone number goes to Meta and to the SMS provider, both outside the
hospital. So the patient must agree first, the hospital's privacy notice
must say it, and STOP must work. The message words carry no health
detail. This needs Anthony's yes (CLAUDE.md 2).

## 7. Questions for Anthony

1. Which messages first: the antenatal reminder, birthday wishes and the
   3 day check-in?
2. The patient's agreement: asked at registration as Yes or No, and asked
   of old patients at their next visit?
3. Cost: compare the SMS providers and Meta's Nigeria rates, then he
   chooses.
