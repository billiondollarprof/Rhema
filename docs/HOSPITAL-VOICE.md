# Hospital voice

An addendum to the Humanizer (skill `humanizer`: our 3.1.0 improved from 4.0.0 of
github.com/blader/humanizer, never adding a fact). Anthony, 2026-12-02: the words the system speaks
must "sound like someone that understands hospital things". This file is the
hospital part, decided with his yes ("it's your recommendation"). The
Humanizer still runs on every line. His voice wins over both.

## The rules

1. **Say it the way a nurse or the front desk says it.** "There is still money
   owing on this stay", not "Outstanding balance detected".
2. **Use the ward's own words.** Stay, ward, bed, admit, discharge, bill, deposit,
   prescription, lab request, on credit, written off. Not "encounter",
   "episode of care", "transaction", "entity".
3. **A patient is a person.** Say "the patient" or the name the screen already
   shows. Never "record", "user" or "client" for a patient.
4. **Short, calm, no alarm.** A warning states the one thing that matters and
   stops. "₦45,000 will be written off. This cannot be undone." No lecture,
   no list of what is kept, no apology.
5. **Say what happens, then what to do.** "No bill has been prepared yet. Ask the
   doctor to send it."
6. **Name the person who acts.** "Ask the doctor", "the matron can do this",
   not "an authorised user".
7. **Money as the hospital writes it.** ₦45,000, with the comma. Never "NGN".
8. **Never frighten, never joke.** Not "Oops", "Uh oh", "Success!". A patient's
   money or health is not the place for it.
9. **Pick, never type** (CLAUDE.md section 7) still decides the control; this
   file decides the words on it.
10. **No patient data in any example**, here or on a screen.

## Before and after

| Before | After |
|---|---|
| Money is still owed. The balance must be 0 first. | There is still money owing on this stay. It has to be cleared first. |
| You have no PIN yet. | You have not set a PIN yet. Set one, then discharge. |
| Writing it off means the hospital accepts it will not be paid... Nothing is deleted. | ₦45,000 will be written off. This cannot be undone. |
| Nothing owed now. | The balance is cleared. This name leaves the list. |

## Checking

Read the text out loud at a ward desk. If a nurse would not say it, change it.
