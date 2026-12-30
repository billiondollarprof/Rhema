# SESSIONS.md

Log of each work session. Newest at the top. Keep entries short.

---

- 2026-12-30, about 22:40: GO-LIVE of the sign in pictures (main 0cf8ef9), his
  word: "take some things to live". 69 of 69 check parts, CI and the deploy
  green, no database change, demos rebuilt. Same evening, amaraMED request 389
  on testing (a19b21c): selling with no internet, the PIN checked on the device,
  what is short; its SQL ran on testing. Everything of amaraMED stays on testing
  until he has tried it; its live side is not set up. Next: returns within 24
  hours, closing the day per seller, the POS machine.
- 2026-12-28, about 10:20: GO-LIVE of 371, 372 and 373 (main f96f669), his
  word. All 68 check parts green, 0 security warnings. The second agent found
  small ways round the 2 edits; closed first. Missed 21:00 the night before: a
  new table without a rule turned the security check red. Demos synced. Next:
  the amaraMED setup rework (357); he has not said yes to its SQL.
- 2026-12-23, late evening: request 365 built, database and screens, feature
  branch only. New check `scripts/screens/bills.cjs` signs in as each role and
  presses every rule. Found while building: Take payment calls the card fee
  "Card", so the lock on its price missed it (fixed, tested). Next: his yes to
  the SQL batch, then testing.
- 2026-12-23, 21:05: GO-LIVE of 364 (main d3127fd). 63 of 63 check parts and
  the policy check green, no database change. The second agent found our own
  payment could be called somebody else's on a weak network: fixed first, with
  a check (twoorders.cjs). Next: request 365 (bills locked for the Front Desk,
  newest first, banners, papers), said back to him, waiting for his yes. Then
  the amaraMED setup rework (357).
- 2026-12-23: GO-LIVE of 363 (main f420206), before 21:00 on his word. All
  checks green on every screen, 0 security warnings. The second agent read it
  twice: a reload of my own that would lose picked readings, and bills paid at
  another desk that vanished without a word, fixed first, with new checks
  (twodesks.cjs, freshness.cjs). Demos synced and a payment tried in both.
  Next: the amaraMED setup rework (357), setup code screen first.
- 2026-12-23: GO-LIVE of 353, 355, 356, 358 and website 360 (main 6d8124e),
  his word. All checks green, 0 security warnings. The second agent found
  that a second printed bill carried the first patient's, and that a changed
  discount or balance could be recorded wrongly: fixed first, with checks.
  Demos synced. Next: the amaraMED setup rework (357).
- 2026-12-23: two changes to how we work, his yes. Checking: what changed
  while working, everything once before the go-live (CLAUDE.md section 5,
  skill ship step 2a). CURRENT.md shortened from 11,256 words to about 2,700;
  the old one is docs/history/CURRENT-to-2026-12-23.md. No app code changed.
- 2026-12-22: live go-live of the 18 to 21 December work; request 353 (who
  takes payment) on testing; WhatsApp and SMS both arrived on testing.
  Request 357 (AmaraMed) agreed and step 1, setup by code, built in the
  stellaxafe-pharmacy repo. Nothing more goes live on Rhema until he says.
  Later: request 358 built (name, date of birth and phone lock after 1 hour;
  phone numbers are added, never changed), waiting for his yes on the SQL.
  359 (answer patients by hand on WhatsApp, send files) recorded for later.
  Then: his yes, 358 to testing. The doctor confirmed "Medicines given"; the
  printed bill now ends with paid and balance like the preview (355). Website:
  Facebook added, Instagram removed (360), on web-testing.
- 2026-12-15: request 327 tests. (a) Error reports email him daily
  (needs GitHub secret ERROR_REPORT_EMAIL). (b) Load test 500 staff with
  50,000 patients on a throwaway copy: held, nothing lost, but slower
  than our limit on a 4 processor test machine; 50 staff on the same
  machine under 0.05 s. Bulk imports must go 2,000 at a time. (c) Three
  agents attacked the Worker, app and database: no critical fault. Fixed
  on testing: safe secret checks, push only to real push services, error
  door, lock every tab, alerts end at sign out. SQL fix for voids,
  backdating and push addresses is on local branch void-guard-327c,
  tested and broken 8 ways (all caught), waiting for his yes. (d) Report
  in docs/REPORT-2026-12-15-load-and-attack.md and his Drive. Next: his
  yes on the SQL, his decisions, then the births handover checks and the
  21:00 go-live.

- 2026-12-15: births and vaccines (323 to 325). The SQL went on the
  testing database with his yes (0 warnings). Screens built: Pregnancy
  card with the due date worked out as the nurse picks, Baby born (alive
  only) and Pregnancy ended another way, Due for birth on Home, the
  overdue notice, Vaccines on a child's record, Admin Vaccines, the Lab's
  Tell the patient button, and the 3 messages' wording. Next: the 21:00
  go-live, then his check. 326: Baby born shows at any time. Handover:
  docs/HANDOVER-2026-12-15-next-session.md. Moved 312, 315 to 322 to DONE.

- 2026-12-14: LIVE at the 21:00 go-live (bffceb4): messaging 316/317
  (6 messages, all switched off; Comes back on the note; Stop messages on
  the file; Automations with the Messages inbox), the security fix for
  the messenger doors (0 warnings on testing and live), and 319 (the
  human check downloads when the sign in page opens). 318 server check:
  healthy, no bug; the human check passing by itself is Cloudflare's
  design. Demos rebuilt (465d87b). Next: his answers on the plan for Lab
  results ready and Child immunisation (docs/MESSAGING-PLAN.md section 9),
  then WhatsApp setup with him.

- 2026-11-27: LIVE: 259 (PIN locked after 5 tries now goes to an email
  code and a new PIN; Forgot PIN? on the lock screen; a new PIN over an
  old one needs an email code from the last 15 minutes). Also the blue
  sign in buttons stay blue under the mouse. Closed 172 and 157a (admin
  sees every message, recorded as 261). Next: 260 discharge, then 261,
  then the outstanding balance list last.

- 2026-11-26 (late): tidied the open list on his word. 58 finished
  requests moved word for word to docs/DONE.md (121, 122, 129 to 131, 155,
  158 to 161, 163 to 165, 168 to 171, 173 to 190, 192, 193, 195,
  202, 204 to 216, 219, 220, 222, 224, 225, 244). 40 stay open: each has a
  part waiting on him, not started, LATER, or "open until he says done".

- 2026-11-26 (evening): LIVE: 253 (pre-eclampsia, eclampsia; lab results
  one test at a time with a file checked end to end), 254 (pick rule in
  CLAUDE.md; history a drop down that remembers, with his yes to the SQL;
  Duphaston), 255 (previous births picked), 256 (nothing typed twice, At a
  glance), 258 (In and Out pill; Save and add another for previous
  pregnancies). Open: 257 (bills for outpatients, his evening with the
  other agent), 250 (walk the other agents' parts). The antenatal card
  keeps its arrangement (Decided).

- 2026-11-26: 252 LIVE (his word: only what keeps the data trustworthy):
  the save that reopened the record by itself is undone; a save after 12
  hours says Not saved and the record shows Open the record again; wrong
  values named and red on every form. 251 LIVE: Request lab and Prescribe
  warn of the same test or drug not done yet (Send anyway or Cancel); the
  Front Desk is warned before paying the same twice. No SQL.

- 2026-11-26 (later): request 251, the duplicate warning, handed over to the
  other agent with a full spec (handover section 9). This branch stops here
  until Anthony asks again.

- 2026-11-26: 249 answered from live (read only, no names): History was
  right; a likely ₦8,000 double charge from a duplicate lab request found,
  not changed. 250 live consistency checks clean. Handover section 8.

- 2026-11-25 (evening): 248 follow up LIVE. A save after 12 hours opens
  the record again (logged) and saves; screens past 12 hours keep what they
  read and say so; offline entries too; vital signs name a wrong number.
  Live error log read with his yes. CI caught the sign-in walk-through
  waiting for the old words; updated, run locally, green.

- 2026-11-25: 247 LIVE (admitted on, chart prices that learn, unpriced
  doses on the bill, the Pharmacy's chart with Dispense and Returned). 0
  security warnings. Test renumbered 075 and History request 249 after the
  other agent's 074 and 248.

- 2026-11-25: request 248, the antenatal card checked end to end as a
  made up matron against a real local Supabase. Found and fixed: a record
  open over 12 hours showed "Saved" with nothing written (booking, profile)
  or "try again" (visit); foetal heart list below the database's 60; wrong
  numbers not named. LIVE. Asked him: reopen by itself, and reading live
  logs.

- 2026-11-24 (evening, pitch session): testing shows Jerou Hospital for a
  pitch (name under the letters on sign in, the letters fit the lock
  screen ring). 246 LIVE: the antenatal visit picks every number from a
  list, fills BP, pulse, respiration and weight from today's vital signs,
  takes drugs from the medicine list drop down with Other, and starts with
  the doses ticked Given since the last visit; 19 antenatal drugs added to
  the medicine list. Next: Rhema back on testing when he says.

- 2026-11-24 (evening): 240h LIVE, lab results one test at a time (0
  security warnings). Merged the other agent's antenatal work first; both
  of us had used number 246, mine is now 247 (the Pharmacy's chart). Next:
  247, waiting for his yes on a small SQL change.

- 2026-11-24 (afternoon): 245 LIVE (only ticked stay lines are settled;
  discharge with nothing owed settles the stay's bills). 0 security
  warnings. Merged the other agent's pitch commits first. Next: 240h.

- 2026-11-24: request 244, full check of this branch's work (19 to 24
  Nov): database (75 migrations, 371 PASS, undo and redo), verify, audit 0,
  75 screens at every width, click-through, every walk, CI and live health
  all green. Fixed on screen: the stay's lines on a bill could be removed or
  left out while the bill still settled them; paid-on-their-own items left
  out of the preview's paid. Handover: docs/HANDOVER-2026-11-24-front-desk-228.md.
  Moved 235, 236, 237, 239, 241 to DONE. Next in line: 240h (lab results one
  test at a time), then his answers on the three follow-ups.
  The live deploy failed once at its first step (Supabase's API gave 502);
  re-run once, green, smoke test passed on live.

- 2026-11-23 (night): 240/242 inpatient bill LIVE (admit, deposits, chart
  doses and dose price, Pharmacy dispense from the chart, the stay's bill
  with Preview and balance, the bill receipt). 0 security warnings. Three
  follow-ups to ask him (inpatient expiry, deposit covering a bill, editing
  doses). 243 (Other in blue) saved for later.

- 2026-11-23 (later): bill Other fault fixed and a back arrow on phones
  LIVE; 241 LIVE (anybody with medical access in a consulting room
  prescribes, prices and bills; 0 security warnings). Bill and inpatient
  batch shown, waiting for his yes.

- 2026-11-23: 239 LIVE: a set price is a suggestion; the Front Desk can
  change the doctor's price on drugs, tests and bills (0 security warnings).
  Next: 238, the lab sets a test price.

- 2026-11-22 (evening): 235 part 2 (doctor's prices), 237 (Completed as a
  reason), 236 standard prices and the clearer Other vital sign all LIVE.
  0 security warnings on each database change; click-through none broke.
  235 part 3, Add a bill, LIVE the same evening (0 security warnings;
  everyone sees bills, his choice). Next: 238, the lab sets a test price and
  the doctor approves; two questions open.

- 2026-11-22: request 235 part 1 LIVE: blood glucose first (Fasting or
  Random, mmol/L or mg/dL, shown in both), pain score, BMI worked out (also
  before saving on Take vitals; rounding fixed); sheet has Glucose and Pain
  columns. 0 security warnings. Next: part 2, the doctor's prices.

- 2026-11-21: request 234 LIVE: the style checker updated (typescript-eslint
  8.73.0, minimatch 11.0.9); npm audit 0 problems. Nothing the app uses moved.

- 2026-11-20 and 21: requests 230 to 233 LIVE, each with 0 security
  warnings. 230: full review (all checks; first load 871 KB before, 873 KB
  after); fixes: payment lists load alongside the expiry, families details
  only (no direct insert, date and author locked); a: app files kept a year;
  b: Messages and History load in the background (memory only); c: device
  record copy is own room, last 7 days, at most 50 (Privacy Policy updated);
  d: a new family waits on the device with no network (drafts unchanged, his
  choice). 231: Pharmacy list showed only 60 names (all there); every name
  now, Add another strength or size, read 1,000 rows at a time. 232: the
  Pharmacy and Lab give and test before payment. 233: Front Desk only, or
  Front Desk and Pharmacy or Lab; Drugs to give on the patient's page.
  Slip: a broken test file made mutate.sh call every break caught; CI on
  testing caught it; mutate.sh now refuses to run on failing tests.

- 2026-11-20 (afternoon): 228b LIVE: category drop down first on both
  registration screens; a family registered with its own name, phone and
  address, saved with its first member in one step; no card fee for later
  members; Edit family details; families found by name. 0 security warnings
  on testing and live. All screen checks now pick drop down options
  (mock.cjs pressFirst). 228 and 229 moved to docs/DONE.md. Nothing of
  228/229 left open.

- 2026-11-20 (morning): 229 own notes only, his yes. Slip: a stray "do $$
  begin" in test 059 broke the file; mutate.sh then called every break
  CAUGHT, and my grep hid its "tests fail on the restored file" line. CI on
  testing caught it (database job red); nothing reached live. Fixed the test,
  re-proved 4 breaks with real FAIL lines, and mutate.sh now refuses to run
  when the tests already fail.

- 2026-11-20: 228a LIVE: unpaid drugs and lab tests never given or tested
  expire after 72 hours (his change from 24), grey in the record, owed ones
  stay; 0 security warnings on testing and live. Recorded 229 (consultants
  sharing patients, matron as midwife), advice given. Next: 228b family file.

- 2026-11-19 (afternoon, new session): request 228 recorded and said back;
  his yes to all. 228c LIVE: Take vitals for the Front Desk (readings go into
  the record; Front Desk adds in its own name, reads back only its own,
  cannot void). 0 security warnings on testing and live. Next: 228a payments
  that expire after 24 hours, then 228b family file first.

- 2026-11-19: request 227 finished and LIVE: drafts with Continue or
  Discard, Correct for 15 minutes, antenatal details into the booking (the 8
  copied columns removed), consent signature upload, old file antenatal and
  family, the Pharmacy drug list, and two new checks (contrast in both
  looks; every button and section can be seen). Next: the security review.

- 2026-11-18: request 227 started. LIVE: install guide back button, stuck
  screens open in full, Prescription and Request lab inside the consultation,
  Waiting for payment for the Front Desk, readable in both looks (new
  contrast check). Next: drafts and Correct, then the rest of 227.

- 2026-11-17 (late): request 226b built and LIVE: monthly copy to the
  hospital's own Google Drive. The testing check refused a signed out door
  with the owner's rights, so a second migration made the admin's own page
  hand in the key. Waits on Anthony's Google app and secrets. Next:
  registration in one trip; then remind him of 223.

- 2026-11-17 (evening): request 225 LIVE: automatic sign and time, running
  sheets, tidy form buttons. Next: registration in one trip; then 223.

- 2026-11-17 (afternoon): request 224 LIVE. Records for no network, the
  ward's sheets, the full-page consultation, route and signed by. Fixed:
  no-network sign out, unsent entries wiped at sign out. Next: registration
  in one trip; then 223 (eye comfort research) when he asks.

- 2026-11-17 (morning): request 221 LIVE: the record page reworked so nothing
  scrolls away. Backup token saved as a Secret; first timer run due 07:17 UTC.

- 2026-11-17 (night): requests 219c and 220 LIVE. SQL went live before the
  screens that read it. Searches are starts-with only; note words are drop
  downs; medicines save without a note.

- 2026-11-17 (early): request 219. Backup timer LIVE on the hospital Worker
  (needs his token). Doctor's note save bug fixed and LIVE. All 6 flow
  additions built and tested; SQL waits for his yes, then SQL goes live
  before the screens.

- 2026-11-16 (late night): request 218. LIVE: the doctor's note with the
  director's four boxes, the medication chart, the summary, the plan banner,
  each role's work first, Visits by day (no SQL); Next.js 16.4.5; the backup
  proves nothing is lost. Found: GitHub starts scheduled backups hours late;
  a Worker timer is proposed. The whole-flow plan waits for his yes.

- 2026-11-16 (night): request 217a LIVE: Download our data (Admin, Data
  tab, PIN again, one ZIP of spreadsheets and files, logged). 217b review:
  every migration of the day on both databases; the emailed record now shows
  note titles. 217c: research done, restructure proposal waits for his yes.

- 2026-11-16 (evening): requests 202 to 216 LIVE. Lab menu from the
  Laboratory's own reports; lab prices with admin approval (72 hours); Other
  saved for everybody; payment kinds with pickers; First registered and the old
  file month; vital sign lists; send paid work to the Lab and Pharmacy;
  pharmacy stock; note titles; lab corrections; History (the Front Desk sees
  its own shift from its last email sign in, the admin everybody or one person,
  the Lab and Pharmacy counts, consultants their own work); three card fees.
  The 8 live test patients and their 2 files deleted with his yes. Backups
  every 2 hours. Open: Download our data (plan waits), page by page tidy,
  Google Drive import, pharmacy prices with approval (not asked).

- 2026-11-16 (later): request 196, first half LIVE. Antenatal visit table and
  client details (189) and the registration pick lists. Home has 4 big
  buttons; Announce sits in Messages. Search on pick lists longer than 12.
  Register from old file has a folded More details. About 400 more starter
  medicines with strengths and 42 more doses (migration 20261116060435, test
  039, six breaks caught). Lab menu of 103 tests with search, sections and
  result boxes (code only, no SQL). CI caught two clashes in the sign-in test
  from the new search box and the bigger list; both fixed. Next: 196d page
  review, 196g dark mode, 196f Google Drive import design.

- 2026-11-06: the 6 November day. Domain moved to the hospital's
  Cloudflare (accepted by email), zone Active. Resend on the hospital's
  own account, verified; SMTP and the branded sign-in code templates on
  testing and live (both tested). Supabase redirect list has the new
  addresses (check updated first, 13 tests). Email Routing set up; tests
  forwarded but land in Gmail spam (new domain), filter made, still
  spam, waiting 24 hours. Found and fixed my backup fault (151: the
  housekeeping steps failed 4 nights; backup itself fine). AWS watcher on
  main, waiting for his DeployRoleArn. Late: testing now answers on
  https://testing.rhemamedical.app (deploy checks it each time); merged
  to main. Then, on his word, live on https://rhemamedical.app (152a).
  Next, 7 Nov: admin@rhemamedical.app as the first admin on live.

- 2026-11-04 night: testing back to Rhema; the brand switch stays (one
  line in ops/pitch.json, skill pitch-client). Automations is in the menu
  on every build, live included, by his word. Layout check now covers 26
  screens.

- 2026-11-04 evening: chat and visit SQL live (his yes); the security
  check found 1 warning on testing (message_edits had no written rule),
  fixed with a small follow-up migration before live; 0 warnings live.
  150: the hospital's name and mark now come from lib/brand/brand.ts;
  testing shows LANA Medical Centre (he left MASCAP), letters LA, with
  Automations (coming soon) in the menu. Live stays Rhema (checked in the
  deploy log). New skill: pitch-client.

- 2026-11-04 afternoon: his answers recorded. 141 (card fee) live, 146
  visit history ran on testing. 140, 142, 144 and 147 built and tested
  locally (two migrations, 17 deliberate breaks all caught), waiting for
  his yes on the SQL before they go to testing.

- 2026-11-04 later: 138 (profile saves), 148 (notifications fold open),
  143 (instant messages) and 145 (screens keep their last data) live.
  Slip: once more a push ran after a failed verify, because the command
  used ";" after verify. Testing caught it (formatting only) and live was
  not touched. From now on every ship line is one && chain, verify first.
  Waiting on him: 146 visit history SQL, and the say backs for 140, 141,
  142, 144, 147.

- 2026-11-04: he began his own walk (137), as Front Desk. Testing top up
  ran (pharmacy, messages, a family, records, an announcement), checked on
  the local database first. The top up found a real fault (138): saving a
  Profile (blood group, genotype) fails on testing and live. Fix waits for
  his yes. Find patient on Register made a real button (139), live.

- 2026-11-03: 136 live (robots.txt Disallow and a no-index header on
  every answer; the live smoke test now checks both). Keys stay, order
  for the 6th recorded. Next: the AWS uptime watcher today, once his
  phone code arrives.

## Session 2: 2026-10-27, the foundation

- LICENSE written to his rule: the hospital owns this project, StellaXafe
  keeps its general foundation.
- README, `.gitignore`, the Next.js static app and the Worker, one
  `wrangler.jsonc`, `npm run verify`, CI and deploy workflows.
- First Python file, `checks/copy_check.py`, with line by line comments.
  Proved it fails on a planted em dash.
- vitest 3 had 2 critical advisories, moved to vitest 5: 0 vulnerabilities.
- `CLAUDE.md` stack and database sections changed from Neon to Supabase.

## Session 1: 2026-10-27, planning

Anthony started the project: client is RHEMA Medical Center, 8 week
build from the RHEMA demo and the proposal.

- Compared the RHEMA and Lana demos. RHEMA is the newer one (12 screens
  against 7, and it matches the proposal screenshots).
- Checked the free limits for Neon, Resend, Cloudflare R2, Workers,
  Durable Objects, Vercel and AWS, with sources, in `PLAN.md`.
- Found two things the design has to handle: Neon's 400 hours a month
  (so live alerts go through Durable Objects), and Next.js fitting the
  Cloudflare free plan's 3 MB limit (measured in CI from the first build).
- Found the proposal names Supabase in five places.
- Recommended a private repo, because the proposal gives the hospital
  full ownership of the code.
- Wrote `CLAUDE.md` (StellaXafe rules carried over, plus Rhema rules on
  patient data, Neon, CI, self checks and Python teaching), the signposts,
  `PLAN.md`, `CURRENT.md`.
- Google Drive was already connected; read his agent notes and job notes.

## Session 2, 2026-10-28 and 29

- Hospital accounts wired: Supabase (live in Paris, testing in Ireland),
  Cloudflare Workers (testing and live workers.dev addresses), GitHub
  secrets. One scoped github-ci key for both Supabase projects.
- Database, each change tested locally, then on a throwaway Supabase in
  CI, then testing, then live: foundation (rooms, staff, patients with
  RMC numbers, activity log), revoke of Supabase's rls_auto_enable, the
  matron role and the admin tick, the PIN, the queue and the chart count.
- Rule written: once testing passes, it goes live (CLAUDE.md), with a
  guard in db-live.yml that refuses anything testing has not taken.
- Sign in built from the demo: email code (link until Resend), first
  PIN, lock screen on the idle design, shared desk switching by name and
  PIN, 10 minute lock, 24 hour expiry, 5 wrong PINs sign out.
- Home screens built from the demo: quick actions, counts, chart, queue
  card per role, phone and desktop menus.
- A real sign in walk-through in CI (two made up nurses, real codes,
  the queue) on every push.
- Tools: First admin, Testing - switch my role, a daily knock to keep
  both databases awake, and the Supabase check (now also sign in
  settings, with accepted warnings written down).
- Live and testing both have the account "Dr. Evans" (admin) for
  rhemamedical7@gmail.com.

- 2026-10-29, later: medical record screens built (/patients/record/?p=ID)
  and the medical record migration went live. Testing and live both show
  0 security warnings. The sign in e2e now walks the record against the
  real database rules: allergy, medicine, suspend and resume with a
  reason, a dose, a refused reading, a void, and a refresh.

- 2026-10-29, later still: Call attention step 1 went live. A phone button
  in the top bar drops a list (groups ring at once; Consultant and Matron
  open their rooms; a small search). The card floats in and rings on the
  called room's screens, live. The double tap guard is 30 seconds, in the
  database, with a lock; this is now a rule in CLAUDE.md. CI caught a
  missing "revoke all" on the new table before live; fixed with his yes,
  and the local tests now give new tables Supabase's default rights so
  this cannot slip past again.

- 2026-10-29, rules and skills: CLAUDE.md rewritten as short rules with one
  page of "may do, must ask, never" (stories moved word for word to
  docs/RULES-HISTORY.md). Finished requests moved to docs/DONE.md (108
  requests: 40 open, 6 standing, 62 done). Four skills built and each run
  once: ship, screens (overflow-audit.cjs finally exists), new-migration
  (template with revoke all, local-db.sh, mutate.sh), switch-role.

- 2026-10-30: Call attention step 2 finished: his Android phone got the
  alert with the app closed and locked; live keys made by him. The
  security check now fails on a new warning (it only printed them
  before); pg_net moved out of public. Install and alerts onboarding live
  (install card, animated guide per device, must-do Allow card, loud ring
  step on Android, /install/ page). CI moved to newer action versions on
  Node.js 24, ubuntu-24.04 by name, and a 20 minute limit on every job.

- 2026-10-30, later: install and alerts cards paused until handover (109,
  the sign in link opens Safari, not the app). Sign in screen now has his
  5 hospital photos sliding behind the card under a blue wash (110). The
  lock page has its own idle screen, so it is unchanged.

- 2026-10-30, Admin (112) live: invitations, staff list with suspend,
  unsuspend and revoke behind the admin's PIN, rooms, activity log with
  signed in times. Option A: Supabase sign ups on, a trigger on
  auth.users refuses emails without a waiting invitation, and the
  security check now has a fifth check for that rule. The real sign in
  test in CI caught two faults before testing (link in an open tab, the
  stranger message on a bare 500). Next: 114, logo and red accents.

- 2026-10-30, logo fit (114 follow up): cleaner logo (pure whites, deep
  blacks, same letters), fills the lock screen ring, a thin divider in the
  top bar; checked at phone sharpness (3x) and the icons as iPhone,
  Android and desktop show them. Live after his "go live".

- 2026-10-30, Laboratory slice 1 live (115): payments table, lab requests
  and results, Front Desk payment in naira with Cash, POS or Transfer,
  Enter results and walk in results, the Lab results section in the
  record, an alert only to the person who asked. The real walk through
  found Request lab hidden in a folded section; it moved to the header.
  Backup choice: second Cloudflare account with a new Gmail (116). He made
  the R2 buckets rhema-files and rhema-files-testing (7 day delete rule).

- 2026-10-30, Laboratory slice 2 live (115 done): attach a photo or PDF
  per test; photos shrunk to 2000 px WebP in the phone; the Worker stores
  only for the Laboratory tick and serves only when the database lets the
  person read the result; testing and live have their own R2 buckets
  (wrangler env "testing"). He is making the backup account's R2 key.

- 2026-10-31: nightly backup live (94, 116 done). First run on live
  passed every step. Recorded 117 (menu button), 118 (storage charging),
  119 (back up lab files: needs a read only key), 120 (CI install stall).

- 2026-10-31: menu button live (117); backup now copies lab files, each
  locked (119), and fails loudly on a bad key; CI tool install has a 3
  minute limit and one retry (120). AWS account: his phone code is late.

- 2026-10-31: Pharmacy with drug payments live (123a). Price per drug and
  per lab test, total worked out by the app and the database. Testing and
  live both took the migration with 0 security warnings. Next: other
  payments with printable receipts.

- 2026-10-31: on the client's computer the site showed "Not secure": the
  address was typed without https://. Menu button now icon only, and the
  desktop top bar lines up with the page column (124).

- 2026-10-31: lock screen fixed for desktops (125): a click while loading is kept, and any key opens the PIN card.

- 2026-10-31: idle lock now 1 hour (126). Live CI database job stalled on the tool install before any test; one re-run passed.

- 2026-11-02: request 128 mapped with him (OCR and migration later;
  messages with ticks stay in this build). Step 1 live: files on the
  record, Register from old file, Download. Slip: one push to testing went
  out while my local verify was red (a formatting line), because the
  command joined steps with ";". Testing CI caught it; fixed in minutes,
  live never touched. Join ship steps with "&&" only.

- 2026-11-02: 128 adjustments and 130 live (two SQL batches, his yes):
  file preview and uploader delete, old file mark, raised old file button,
  lab picker fixed (the initials circle stretched on iPad), Send also,
  attachment chooser with zip, history and zip named after the patient,
  exact status tags on Find patient. Recorded 129 (call in alert).

- 2026-11-02: 129 live (Call patient card, chime, name on the phone
  alert; the CI walkthrough caught the Call attention guard counting the
  Call patient card, fixed before testing). 131 built: one shared double
  tap guard for registration and every record entry; waiting for his yes.

- 2026-11-02: 131 live (shared double tap guard). Recorded 132 (unread
  bubble on the menu button, with notifications). Next: family profile.

- 2026-11-02: family profile live (128 step 2). Next: poor network.

- 2026-11-02: poor network live (128 step 3). Slip caught before it
  mattered: a run where verify failed still reached the push line (the
  commit had not happened, so testing only got the old version again).
  The ship command now runs the push only after a successful commit.

- 2026-11-02 evening: 133 (full sentences) and receipts (123 part 2)
  live, on his standing yes for the rest of the day. Review pass, first
  round: every screen as every role (front desk, doctor, nurse, lab,
  pharmacy, admin) at 390 and 1280 wide, with made up data: no browser
  errors, no overflow at 320 and 375. Next: messages with ticks (needs his
  say-back yes), then 132.

- 2026-11-02 night: receipt fit checked at every size and tightened at
  320; the screens skill now runs a thorough layout check (phone, tablet
  portrait and landscape, desktop: spill, cut off, squeezed headings,
  overlapping text, small buttons) and a click-through of every button;
  they found and fixed 6 faults. Messages and announcements live (his
  evening yes, SQL shown in the chat before it ran). Next: notifications
  (132), the review pass, the 6 November handover.

- 2026-11-02 late: clickthrough is its own skill; notifications (132)
  live; review pass round two (Home for every role, 25 screens at 6 sizes,
  clean); one 6 November checklist written, with 12 items that were on no
  list before (the address in the deploy, push, sign in links, install
  pictures; staff reinstalling; keys; the project name; NDPA papers).

## 2026-12-06: five fixes to keep the system healthy (request 283)

Checked an outside review against the code. Built: the 10 screens missing
from the fetch-ahead list (now in `web/components/shell/screens.ts`, with a
test that fails when a new screen is missed); the dependency audit in
`npm run verify` (5 problems in build tools fixed, 0 left) and Dependabot onto
`testing`; `scripts/speed-check.cjs` (first tap 477 ms straight after opening,
62 ms once settled, on a slowed phone connection); `CURRENT.md` cut from 2,111
to about 380 lines with every line kept (`docs/REQUESTS.md`,
`docs/history/`); `docs/DEVELOPER-GUIDE.md` for a human developer, and the
README corrected. Skipped by his word: keeping old screen files on the phone.

2026-12-06 (later): request 284 security work. LIVE (main 31aef98): scripts
only by fingerprint, one policy per screen (Cloudflare refuses a _headers
line over 2000 characters, found on the first testing deploy), own Supabase
project only, HSTS includeSubDomains, the four debt helpers taken from
signed in staff (migration revoke_debt_helpers, his yes). Stranger test on
live clean. Demos synced (eb9005c). On testing only: the Turnstile robot
check (16146eb), waiting on his site key. Decided: main at most about twice
a day. New: 285 (debts page signed out), 286 (medicine list arrow menu),
287 (complete pharmacy, demo first): research done, say back sent, waiting
for his yes.

2026-12-11 (later, same chat): 313 built: skill `align`, the walk over every
screen at 4 widths in both looks, CLAUDE.md section 5 (every session checks
its own work by itself). First walk 136 faults: 84 misreadings fixed in the
measurer, Admin cards made one height (his "Make them same", f0c3800 on
testing). Left for his yes: typing boxes 42px beside pick buttons 45px, and
labels that wrap to two lines (CURRENT.md, 313). 314: StellaXafe got skill
`self-check` and four checks, on its testing (a82f9ab). The contrast check's
colour mixing was wrong in both; fixed in both. Drive file 10 log updated.

## 2026-12-15 to 16: request 327 finished, go-live, birth time fix

- 327 done: error report email working (Resend blocked Python's default
  name, error 1010; fixed, and the email is now short lines); load test and
  attack report in GitHub and Drive; 328 PIN lock on the server, 330 12
  hours, the void and time guard, the unlocked list rule.
- Maintenance notice put live early (333), then the go-live at 23:25 WAT,
  not 21:00: no reminder was scheduled. CI on main went red at 23:20: the
  birth time check wrapped past midnight. Fixed (336) and live by about
  06:00 on 16 December, all green. Demos synced; the demo database now
  leaves out the authenticator setting, which Neon refuses.
- Next: 335 (Add name on the baby's file, family made when the name is
  added, the family name line) and 334 (PIN on the 7 yes-only places),
  SQL batch to him first. WhatsApp: number still held by an old account,
  he tries again today. 331 workers.dev: the deploy smoke test uses it.

## 2026-12-16: 334 PIN, 335 Add name, 337 messaging ready, go-live

- 334 and 335 built, his yes on the SQL batch, on testing (0 warnings), live
  at the 21:00 go-live (e169d85), live database 0 warnings, demos synced.
- 337: the 16 WhatsApp templates in docs/WHATSAPP-TEMPLATES.md; every
  WhatsApp and SMS key is a GitHub secret the deploy puts on the Worker
  (`_TESTING` and `_LIVE`; testing gets none without
  MESSAGES_ONLY_TO_TESTING); Send waiting messages now on testing only; the
  24 hour list in MESSAGING-PLAN section 8. The live timer was already built.
- 338 done. A critical Vite notice turned the dependency check red; npm audit
  fix (lock file only) made it green before the go-live.
- The go-live push was blocked by the permission check until he allowed it.
- Waiting on him: 339 (live keys first, test on live with his own phone;
  whether Send waiting messages now goes on live too; clean up afterwards
  with his yes), 340 (Website section in the app: his list of the
  changeable parts, which posting platform). New number for WhatsApp still coming.

## 2026-12-17: 340 slice 1 built

- His yes on the plan and the SQL batch, the video consent included.
- Database: website_links, website_words, website_settings (admin only,
  the permission tick required, removed items kept), website_content for the
  website (anon, through its own door), media_consents on the record. Test
  094 passes; 6 deliberate breaks caught (one more was harmless: anon runs
  new functions by default).
- Worker: GET /api/website/content, CORS for the 2 website addresses only.
- App: Menu, Website (admin only); antenatal record: Consent to video for
  social media. All screen checks, window fit and verify green.
- Website repo: reads from the app (testing website from the testing app),
  the file only as a fallback; new "Life at the hospital" section.
- Not done: live (21:00), slice 2.

## 2026-12-18: go live by hand, WhatsApp keys, platform steps in Drive

- Nothing had gone live overnight because no 21:00 reminder existed (he asked
  on 17 Dec that nothing wake the session). Went live by hand: main = 9147d4d,
  CI, Deploy and Database (live) green, live database 0 security warnings.
  main merged back into testing. Demos still to sync.
- Walked him through the Meta screens: found the phone number ID, made the
  system user "Rhema Messaging", assigned the Rhema number (Messages) and the
  app (Test app), generated the token (permission
  whatsapp_business_messaging), and he put WHATSAPP_TOKEN_TESTING and
  WHATSAPP_PHONE_ID_TESTING into GitHub. Test app was enough once the page was
  refreshed.
- Found: the app's webhook is one address for all numbers and points at Amara,
  so Rhema's "Subscribe webhooks" is left off until a safe way is chosen.
- New: Drive folder "11 - Platform setup steps, checked from real screens"
  with one file per platform; rule 14 added to his Drive file 00 and to
  CLAUDE.md section 6 (request 351).
- Left: app secret, verify word and MESSAGES_ONLY_TO_TESTING secrets, 16
  templates, webhook, demos sync, move finished items to DONE.

## 2026-12-18 to 19: templates, birthday email database, first WhatsApp test

- WhatsApp: all 16 templates approved (vaccine first renamed `_b` after the
  English (IRL) slip). Logo given; display name "Rhema Medical" Pending.
- Request 352: birthday email database part on testing (cap 50 a day,
  antenatal and hospital births first); birthday SMS never on the day of
  birth; testing may send at any hour.
- First WhatsApp test failed three times, all our code: buttons the
  templates do not have, the screen misreading the reason, and the testing
  list never matching 080 or +234. All three fixed on testing. No message
  has reached WhatsApp yet; next try decides.
- CI red on 6e18a85 (sign in browser test), to find before go-live.
- Handover: `docs/HANDOVER-2026-12-19-next-session.md`.

## 2026-12-24: requests 365, 366 and 367 live

- Live before 21:00 on his word. 5 migrations, 0 security warnings on testing
  and live, 582 database tests, 64 parts of the full screen run.
- A second agent read it twice. The faults it found are listed in
  `docs/REQUESTS.md` (365 and 367).
- CI went red once at 00:01 Nigerian time: the database's date was 1 hour
  behind. It was a real fault (366), also on live.
- The deploy now waits for the database change (`scripts/wait-database.sh`).
- Later the same day: 368, also live. I had blocked orders with no price, which he
  never asked for: his rule was only for bills. The second agent found that a
  stay's bill summed only the priced part of an order; fixed before live.
- 2026-12-26: 369 (big screens) live at the 21:00 go-live. 370 (Paid in green on
  the bill screen) live on 2026-12-27 with his yes. The review found two wrong
  balances in a bill put back; fixed. The checks failed after midnight in Nigeria
  because their dates were in UTC; fixed. Screenshots at 10 sizes sent to him.
- Next: 357, the amaraMED setup rework. He has not said yes to its SQL.
