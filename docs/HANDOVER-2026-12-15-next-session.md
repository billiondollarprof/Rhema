# Handover, 2026-12-15: for the next session

Read `CLAUDE.md`, then `CURRENT.md` ("ANTHONY'S OPEN REQUESTS"), then
`SESSIONS.md`, then this file. Anthony works in one long chat: do not
suggest a new chat. Talk to him in plain British English, with no em
dashes. Name the model tier on the first line. Give the answer first.

- Branch: `claude/front-desk-228`.
- Repository: `billiondollarprof/Rhema`. Pushes print a "moved" notice;
  ignore it.
- Testing database: `nfrvwvqmfxudaarfuwxg`.
- Live database: `ntfvckqczpmylskusgft`. Never read it without his yes.

---

## 1. Where things stand right now

- **Live (main = bffceb4, went live 2026-12-14 at 21:00):**
  - messaging (6 messages, all switched off);
  - "Comes back" on the consultation note;
  - Stop messages on the patient file;
  - Automations with the Messages inbox;
  - the messenger doors security fix;
  - the early human check (319);
  - the lab work (309): drafts, print, sending only what was not sent.
- **On testing, NOT live yet (testing = 88ee712):** births and vaccines,
  requests 323 to 326.
  - Database (testing) green on dc11247, with security warnings 0.
  - CI green and Deploy green (smoke test) on 88ee712.
  - It goes live at the 21:00 WAT go-live tonight (2026-12-15). See
    section 4.
- **Moved to `docs/DONE.md` today:** 312 and 315 to 322 (messaging,
  security fix, human check, server check, lab and immunisation answers).

- **Another session is already on testing** with request 327 ("run the
  tests, fix what they find, report"; 327a: Error reports email the day's
  faults to Anthony, commit eeb76cd). Read 327 in `CURRENT.md` before
  going live, because it goes live with the same 21:00 merge.

## 2. What this session built (requests 323 to 326)

Anthony's design, in his words, is in `docs/REQUESTS.md` (323 to 326).
The decisions are in `CURRENT.md`, "Decided". The full design is in
`docs/MESSAGING-PLAN.md` section 9.

### Database: `supabase/migrations/20261215013615_births_and_vaccines.sql`

The undo file and the tests sit beside it:
`supabase/rollbacks/...down.sql` and `supabase/tests/087_births_and_vaccines.sql`.
There are 9 tests, and every deliberate break was caught. His yes was
"your SQL bash is approved".

**Tables.** Each table has RLS, revoke all, and a `no_direct_use` policy.
All access goes through functions.
- `pregnancies`: gone_months, gone_weeks and gone_days; due_on; state
  (expecting, delivered or ended).
- `births`: baby born alive only.
- `vaccine_visits`: the schedule, seeded with the national programme. The
  admin can edit it.
- `vaccinations`: what was given, at which visit.

**Functions.** Each is a public SECURITY INVOKER wrapper that calls a
private SECURITY DEFINER function.
- `set_due_date`: due = today + 280 − round(months×30.44) − weeks×7 − days.
- `end_pregnancy`
- `record_birth`: makes a "Baby of <mother>" file for each baby.
- `record_vaccines`: a vaccine typed with Other joins that visit's list.
- `void_vaccines`
- `vaccines_state`
- `pregnancy_state`
- `births_due`: for nurses and the admin; mothers due within 30 days or
  overdue.
- `set_vaccine_visit`: admin only.
- `tell_result_ready`: lab only.

**Message kinds** (3 new ones, all switched off): `vaccine_tomorrow`,
`vaccine_missed`, `lab_ready`. `private.messages_due` now also produces
these 3.

### Screens (web)

- `web/lib/record/births.ts` holds the due date sum (the same as the SQL),
  the words, and the calls to the database. Its tests are in
  `births.test.ts` (8 tests).
- `web/app/patients/record/_parts/Births.tsx`:
  - `PregnancyCard`, at the top of an antenatal woman's record. It shows:
    - How far gone (months as a pick list, weeks 0 to 4 and days 0 to 6 as
      buttons);
    - "Due in N days · probable birth date", worked out as the nurse picks;
    - the countdown;
    - **Baby born at any time while she is expecting** (request 326);
    - Change how far gone;
    - Pregnancy ended another way (no reason asked).
    - After a birth, each baby with "Open record", and "New pregnancy".
  - `BabyBornWindow` (a FloatingWindow): Today, Yesterday or another day;
    the time; girl or boy; the weight (picked); twins with "Add another
    baby", up to 4.
  - `EndedWindow`.
  - `VaccinesSection`, on the record of a child under 5, under the vital
    signs:
    - a reminder banner: next visit, due now, or missed;
    - Record vaccines given, which ticks from the list, with Other;
    - Recorded by mistake, which takes a reason, with Other.
- `web/app/patients/record/page.tsx` wires in both parts.
- `web/components/work/BirthsDueCard.tsx` shows Due for birth on Home
  (`web/app/page.tsx`) for nurses and the admin.
- `web/lib/notifications/notifications.ts` adds the notice "mothers past
  the due date with no birth recorded" for nurses and the admin.
- `web/app/admin/_parts/VaccinesTab.tsx` is the new Admin tab "Vaccines".
  The admin tabs now wrap onto 2 rows on a phone.
- `web/app/lab/result/page.tsx` has "Tell the patient the results are
  ready" on the Saved screen once every result is in. The call is in
  `web/lib/lab/tell.ts`.
- `web/app/automations/_parts/data.ts` has the WHEN words for the 3 new
  messages.
- `worker/src/messaging.ts`: `vaccine_tomorrow` and `vaccine_missed` carry
  the date. There is a test in `messaging.test.ts`.
- **Screen checks.** The made-up data is in
  `scripts/screens/screens-list.cjs` (`BIRTH_SCREENS`). Three new windows
  are in `scripts/window-fit-audit.cjs` (7 Baby born, 8 Pregnancy ended,
  9 Remove vaccines).

### Checks already run, all green

- **Local database** (`scripts/local-db.sh`): all migrations, 087 with 9
  PASS, and the undo and redo of the newest migration.
- **Screen checks** on every screen:
  - overflow-audit;
  - align-audit;
  - contrast-audit;
  - visible-audit;
  - window-fit-audit;
  - clickthrough: "No button broke a page".
- **Used like a nurse and an admin** (Playwright, mock data). Every control
  sent the right call:
  - 7 months, 2 weeks and 3 days shows "Due in 50 days · 3 Feb 2027";
  - twins saved;
  - Cancel wrote nothing;
  - vaccines with Other tidied;
  - removing a vaccine needs a reason;
  - the admin list saved.
- **`npm run verify`**: EXIT 0. The 9 lint warnings were there before.
- **Testing:** CI and Deploy green on 88ee712; Database (testing) green
  with 0 warnings.

## 3. Checks still to do (next session, in this order)

1. **On the testing site, as a real person**, using skill `switch-role` to
   make his testing account a nurse:
   - open an antenatal mother's record;
   - pick how far gone, Save due date, then **refresh** and check that the
     countdown stayed;
   - press Baby born and record a girl;
   - check that the baby's file exists and opens;
   - on the baby's record, record the birth vaccines, refresh, and check
     they stayed;
   - check that Home shows Due for birth for a mother due within 30 days.
   - Then use admin: Admin, Vaccines; change a list, save, refresh.
   - Then use the lab: finish a request, then press Tell the patient. It
     should answer "switched off", because lab_ready is off. That is
     correct.
   - Use made-up patients only. Never real data.
2. **Read only SQL on testing** (allowed without asking): check the
   activity_log rows written by those actions. They should name the
   record, never the person or the diagnosis.
3. **The 21:00 WAT go-live (CLAUDE.md section 9, skill `ship`).**
   - Run CI, Deploy and Database (testing) on `testing` by hand, and wait
     for green.
   - Fast-forward `main` to `testing`.
   - Then check on main:
     - CI green;
     - Deploy with its smoke test on rhemamedical.app;
     - Database (live), which must apply
       `20261215013615_births_and_vaccines.sql` with **Security
       warnings: 0**.
   - Merge `main` back into `testing` if it differs.
   - Report it to Anthony in a few lines.
   - **A red check means stop and tell him.**
4. **After live:** run skill `sync-demos`. It copies the new migration
   into `stellaxafe-demos`, rebuilds MASCAP and the other demos from main,
   and pushes.
5. Once Anthony has checked it on live, move 323 to 326 to `docs/DONE.md`.

## 4. Waiting on Anthony (do not start without him)

- **His check of 323 to 326 on testing, then live.**
- **Older items waiting for his check:** 309 (lab), 310 (revoked staff),
  311 (shifts), 313 and 314. See `CURRENT.md`.
- **WhatsApp setup.** He does this with you, from his screens:
  - the number on Meta;
  - the templates (now 10 + 6 for the 3 new kinds: `rhema_<key>` and
    `rhema_<key>_first`);
  - then switching each message on in Automations.
  - Before giving any steps on a website, read `docs/DASHBOARD-SCREENS.md`.
- **SMS with Africa's Talking (Decided).** Once the shared short code
  exists, STOP matching must accept the keyword ("RHEMA STOP") and the SMS
  ending changes. That needs a separate yes.
- **Email of lab results to patients who ask.** Later, with its own yes.
  It changes what patient data is sent, so ask under the Data Protection
  Act.
- **Appointment time field:** the question is still open.
- **Demos:** the Deploy has ended red since 2026-12-06 at "Check the demo
  database answers", because Cloudflare shows the robot page to GitHub.
  The fix is a Cloudflare setting, and that is his decision.
- **He decided on 2026-12-14** not to work on the StellaXafe/nwobosi
  repository any more ("Just focus on Rema").

## 5. Useful commands

```
scripts/local-db.sh                       # every migration and test on a local Postgres
scripts/screens/serve.sh                  # screens build on :3100 with the fake Supabase
node scripts/overflow-audit.cjs           # then align, contrast, visible, window-fit audits
node scripts/screens/clickthrough.cjs
npm run verify
gh workflow run <name> -R billiondollarprof/Rhema --ref testing   # CI, Deploy, Database (testing)
```

Run the screen checks before `npm run verify`, because verify rebuilds
`web/out`, which is what the screens build serves.
