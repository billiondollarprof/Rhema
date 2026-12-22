# Handover, 19 December 2026

For the next agent. Read `CLAUDE.md`, then `CURRENT.md` ("ANTHONY'S OPEN
REQUESTS"), then this. The session before this one ran out of its weekly
limit in the middle of the first WhatsApp test.

## How Anthony is right now

He is tired of the WhatsApp test, which has failed three times because of
our code, not his setup. Do not ask him again for anything he has already
answered or added. He has added every key, `_TESTING` and `_LIVE`. Be
short. Fix what you can find in the code before asking him to press
anything.

## 0. START HERE: WhatsApp error 10 (19 December, 09:13)

The fourth try reached Meta for the first time. Meta answered
**error 10**, which means "the app does not have permission for this
action". Our code is now right up to Meta. What is left is a permission
in Meta.

**How sure is this?** Error 10 is always a permission problem. The exact
missing permission is not known yet. These three are the usual causes, in
this order:

1. The system user "Rhema Messaging" does not have the Rhema WhatsApp
   account itself (not only the phone number) with full control.
2. The token was made without the permission `whatsapp_business_messaging`.
3. The app chosen, "Test app", is not linked to the Rhema WhatsApp account.
   Meta's test apps often cannot send for a real number, so the real app
   may be needed.

Each fix ends the same way: make a new token, and Anthony saves it in
GitHub as `WHATSAPP_TOKEN_TESTING`. The testing deploy then puts it on
the Worker.

**Your first job: check his screenshots before he changes anything.** He
may already be part way through. Ask for:
1. Business settings, then System users, then Rhema Messaging, then
   Assigned assets.
2. WhatsApp accounts, then the Rhema account, then the list of people and
   apps connected to it.

Find the missing one from those screens. Give him one step at a time,
only from his screens (CLAUDE.md section 6), and record the steps in his
Drive file for Meta.

**After the new token:**
1. Push any small change to `testing`, or re-run the testing Deploy, so
   the new key goes onto the Worker.
2. He saves a new lab result for his own number.
3. He presses Send now. The line now shows Meta's own words after the
   error number (b-commit "WhatsApp: show Meta's own words"), so a
   second refusal says exactly what is wrong.

The template messages do not need the 24 hour window, so his own messages
to the number change nothing.

## 1. The first WhatsApp message (in progress, top priority)

What happens: a lab result is saved, `lab_ready` is queued, and on the
testing site the admin presses Menu > Automations > "Send waiting
messages now". That runs `runMessages` once (`worker/src/messaging.ts`
section 5). The line under the button names the reason a message failed
(testing only).

Three faults are already found and fixed, all on `testing` and deployed:

1. **Buttons** (39eec65): the app sent the 👍 👎 quick replies, but the
   templates were approved with none. Meta would refuse every one. Now
   only the body is sent (`templateBody`).
2. **The screen misread the reason** (eaa258f): "SMS not set up" in the
   reason made Automations say "Messages are not set up". The screen now
   reads only the start of the line (`SendNow.tsx`).
3. **The testing list never matched** (1ae2600, 6e18a85): the list in
   `MESSAGES_ONLY_TO_TESTING` was compared letter for letter with `234...`,
   so a list written `080...` or `+234 ...` never matched. That is why it
   said "testing: not on the allowed list". No message has ever reached
   WhatsApp yet. Now `samePhone()` matches a number however it is written.

**Next:** Anthony saves one new lab result for a patient with his number.
A failed message is closed for good, so each try needs a new one. He
presses Send now and sends the line. Then:
- `sent`: the first message worked. Check that it arrived, then move on.
- `not_reached (WhatsApp NNNNNN; SMS not set up)`: look up Meta's error
  code. The likely ones:
  - 131042: payment method. Meta's banner says "Missing valid payment
    method". Adding a card is his decision.
  - 132001: the template name or language does not exist. The app sends
    `en`.
  - 132000 or 132012: the parameters do not match the template (the
    number of gaps, or the date gap).
  - 131030: the number is not allowed on a test number.
- SMS is not set up on testing (no `SMS_*_TESTING` keys). He knows this,
  so do not ask about it.

Templates: all 16 were submitted and approved. The vaccine one is now
`rhema_vaccine_tomorrow_first_b`, because the first one was English
(IRL). The database already points to `_b`. The rules are in
`docs/WHATSAPP-TEMPLATES.md`.

## 2. CI red on testing (look before go-live)

CI on 6e18a85: the job `signin`, step "Sign in, used for real", timed out
at "She calls the patient in; a refresh keeps it". That change touched
only the Worker's messaging, and the same job passed on b59fd09. The log
also shows the image pulls being rate limited. Find the root cause before
the 21:00 go-live. Calling it a flake is not a cause, and nothing goes to
`main` with a red check.

## 3. Go-live not done yet

Last night's 21:00 go-live was put off for the message test. Everything
since the last go-live is on `testing`:
- the birthday email migration (20261218170520, already on the testing
  database, 0 security warnings);
- the birthday SMS fix;
- the vaccine `_b` template;
- testing sends at any hour;
- the three fixes above.

At 21:00 WAT use skill `ship` (testing to main, db-live, deploy, smoke,
merge back), then `sync-demos`, which is also still owed from earlier.

## 4. Waiting on Anthony's yes

- **Request 353, the lab screen** (details in `CURRENT.md`): a Laboratory
  person, even with the admin tick, sees "Take payment" in place of the
  lab list. The cause is `takesPayments()` in `web/lib/auth/roles.ts`.
  The proposal is that Laboratory never gets Take payment. Also proposed:
  a confirmation window on "Sample taken". It is his design, so ask once
  and do nothing before his yes.

## 5. Next to build (already agreed)

- **Request 352, the birthday email.** The database part is done
  (`birthday_emails`, a cap of 50 a day, antenatal mothers and babies born
  here first, the doors `messenger_birthday_emails_today`, `_claim` and
  `_done`). Still to build: the Worker sends through Resend in the timer
  run, and a card design for the email, with a bottom line telling them to
  tell the front desk to stop it. Screens at phone and desktop widths.
  Sonnet is enough.

## 6. Small items left

- Drive "11 - Platform setup steps", the Meta file: add a new version with
  yesterday's screens, then trash the old one. Also update
  `docs/DASHBOARD-SCREENS.md`. The screens to add:
  - the display name "Rhema Medical" is Pending;
  - the username and photo are set in the Phone Profile;
  - the path to Message templates in WhatsApp Manager;
  - the "Missing valid payment method" banner;
  - English (IRL) cannot be changed, so a template in the wrong language
    needs a new name;
  - Business verification is Approved.
- The template validity times (he set 1, 3 or 6 hours): check whether the
  app's send overrides them.
- The webhook for Rhema is not decided. The app's one webhook address
  points at Amara.
