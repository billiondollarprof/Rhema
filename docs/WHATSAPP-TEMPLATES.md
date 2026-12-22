# WHATSAPP-TEMPLATES.md

The WhatsApp message templates to submit to Meta for RHEMA Medical Center,
ready to copy (request 337, 2026-12-16). The names must be exactly these,
because the app asks Meta for each template by its name
(`public.message_kinds`, columns `wa_template` and `wa_template_first`).

## The same for every template

- **Category:** Utility. These are reminders and check-ins, never adverts.
- **Language:** English (code `en`). Not "English (UK)" or "English (US)":
  the app sends `en`, and Meta matches the language exactly.
- **Header:** none.
- **Footer (Anthony, 2026-12-18):** `To stop these messages, tell our front
  desk.` on every template, the same words as the SMS ending.
- **Buttons (Anthony, 2026-12-18):** none for now. The 👍 and 👎 quick
  replies need the webhook to work, and the webhook stays off until a safe
  way is chosen (the app's one webhook address points at Amara). Add the
  buttons as a second version once the webhook is on.
- **Validity period:** left off, so Meta's 10 minutes applies. A message not
  delivered in that time is dropped and not charged. Decide a longer time
  later (Anthony asked about 1 hour).
- **Gaps:** `{{1}}` is the patient's first name. `{{2}}` is the day, written
  like "Thursday 17 December". Meta asks for a sample of each: use `Ada`
  and `Thursday 17 December`.
- **Each message has 2 templates.** The `_first` one is for a patient's
  very first message from the hospital and ends with the line "RHEMA
  Medical Center sends only reminders and check-ins. No adverts." The other
  is the same without that line.
- Birthday wishes go by SMS only, so they have no WhatsApp template.

So there are 16 templates: 8 messages, 2 each.

## The 16 templates

### 1. Antenatal visit, the day before

`rhema_antenatal_tomorrow`

> Dear {{1}}, your antenatal visit at RHEMA Medical Center is tomorrow, {{2}}. We look forward to seeing you.

`rhema_antenatal_tomorrow_first`

> Dear {{1}}, your antenatal visit at RHEMA Medical Center is tomorrow, {{2}}. We look forward to seeing you.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 2. Antenatal visit, the morning of the day

`rhema_antenatal_today`

> Good morning {{1}}, your antenatal visit at RHEMA Medical Center is today. We look forward to seeing you.

`rhema_antenatal_today_first`

> Good morning {{1}}, your antenatal visit at RHEMA Medical Center is today. We look forward to seeing you.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 3. Appointment, the day before

`rhema_appointment_tomorrow`

> Dear {{1}}, your appointment with the doctor at RHEMA Medical Center is tomorrow, {{2}}. We look forward to seeing you.

`rhema_appointment_tomorrow_first`

> Dear {{1}}, your appointment with the doctor at RHEMA Medical Center is tomorrow, {{2}}. We look forward to seeing you.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 4. Appointment, the morning of the day

`rhema_appointment_today`

> Good morning {{1}}, your appointment with the doctor at RHEMA Medical Center is today. We look forward to seeing you.

`rhema_appointment_today_first`

> Good morning {{1}}, your appointment with the doctor at RHEMA Medical Center is today. We look forward to seeing you.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 5. Check-up, 3 days after discharge

`rhema_check_in`

> Dear {{1}}, RHEMA Medical Center is checking on you after your discharge. Please take your medicines as prescribed. If anything worries you, call the hospital.

`rhema_check_in_first`

> Dear {{1}}, RHEMA Medical Center is checking on you after your discharge. Please take your medicines as prescribed. If anything worries you, call the hospital.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 6. Baby's vaccines, the day before

`{{1}}` here is the baby's name as it is on the file.

`rhema_vaccine_tomorrow`

> Hello, {{1}} is due for vaccines at RHEMA Medical Center tomorrow, {{2}}. Please bring the baby and the vaccine card.

`rhema_vaccine_tomorrow_first`

> Hello, {{1}} is due for vaccines at RHEMA Medical Center tomorrow, {{2}}. Please bring the baby and the vaccine card.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 7. Baby's vaccines, missed

`rhema_vaccine_missed`

> Hello, {{1}} has vaccines at RHEMA Medical Center that were due on {{2}}. Please bring the baby and the vaccine card soon.

`rhema_vaccine_missed_first`

> Hello, {{1}} has vaccines at RHEMA Medical Center that were due on {{2}}. Please bring the baby and the vaccine card soon.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

### 8. Lab results ready

`rhema_lab_ready`

> Dear {{1}}, your test results at RHEMA Medical Center are ready. Please come and see the doctor.

`rhema_lab_ready_first`

> Dear {{1}}, your test results at RHEMA Medical Center are ready. Please come and see the doctor.
>
> RHEMA Medical Center sends only reminders and check-ins. No adverts.

## Why the words are like this

- No diagnosis, no test name, no result and no drug name, ever.
- Close to the words of the SMS that goes when WhatsApp cannot deliver, so
  a patient reads the same thing either way.
- Meta refuses a template that starts or ends with a gap, so every
  template starts with a word ("Dear", "Good morning", "Hello").
