# CURRENT

Where the RHEMA Hospital Operations System stands. Read this first.
`SESSIONS.md` is the log behind it, and `PLAN.md` is the plan.

---

## ANTHONY'S OPEN REQUESTS

**Read this before anything else in this file, and add to it the moment he
asks for something.** A request moves to `docs/DONE.md` when it is live
and checked, not when it is planned. (Rule from `CLAUDE.md`, section 1.)

### Open (index)

**2026-12-11 21:30 WAT: GitHub runs again; the day went live.** Testing:
CI, deploy and testing database green (migrations lab_boxes_later and
shifts, 0 security warnings). Main b200da6: CI green, live database took
both migrations (0 warnings, 5 checks passed), live smoke test passed on
rhemamedical.app. Backup run by hand: green. Demos synced (5a519eb).
309, 310, 311 and the Admin cards are LIVE, waiting for his check on live.
NEW, not started: the demos' Deploy has ended red since 2026-12-06 at its
last step, "Check the demo database answers": Cloudflare shows the GitHub
machine its robot page ("Just a moment...", 403) on
mascap-app.stellaxafe.com/rest/v1. The demos are up; only that check is
blocked. A fix is a Cloudflare setting (let that check through), so it is
his decision.

One line per open request, newest first. "Notes say BUILT" means work was done
but he has not yet confirmed it live, so it is still open.
**The full text, in his words, is in `docs/REQUESTS.md`.** A new request
goes in both: one line here, his words and the notes there.


- 327. Tests, run and recorded: (a) the daily error reports by email to him; (b) a load test of 500 staff with 50,000 patients on a throwaway copy; (c) agents attacking a throwaway copy to find holes; plan and run a fix for each fault found; then a detailed report in GitHub and his Google Drive, to reuse for the multi-tenant system. After that, take over from the other session's handover note (2026-12-15)

- 326. Yes: Baby born shows at any time while she is expecting, because a baby can come early (asked: the button started 30 days before the due date) (2026-12-15)
  - Done on the branch 2026-12-15, with the births screens.
- 325. SQL batch APPROVED ("your SQL bash is approved"). As the nurse fills in how far gone, the app works out at once and shows "Due in 50 days" and the probable birth date, counting down; 30 days before the due date the mother goes to the top of the list; no separate midwife role (any nurse); Baby born is for a baby born alive and takes all the records; anything else is "Pregnancy ended another way", with no records of the child (2026-12-15)
  - 2026-12-15: the births SQL is on the testing database (dc11247; Database (testing) green, security warnings 0). Screens built on the branch: the Pregnancy card at the top of an antenatal mother's record (How far gone, months then weeks and days, "Due in N days" and the probable birth date as she picks; the countdown; Baby born from 30 days before; Change how far gone; Pregnancy ended another way); the Baby born window (Today, Yesterday or another day, time, girl or boy, weight picked, twins); Due for birth on Home for nurses and the admin; Notifications for a mother past her due date; Vaccines on a child's record under the vital signs (due now, missed, tick what was given, Other joins the list, Recorded by mistake); Admin, Vaccines (each visit's list); the Lab's "Tell the patient the results are ready"; the 3 new messages' wording in Automations; the Worker puts the date in the 2 vaccine messages. Goes live at the 21:00 go-live once green.
- 324. Changes to 323: at antenatal registration months gone, plus weeks and days when she knows them (at least months; months and weeks is better); the countdown from 4 weeks before is right; the Due for birth list for midwives, and as all nurses act as midwives, all nurses see it; one plain "Pregnancy ended another way" with no reason and no "not born alive"; email results only to patients who ask; the vaccine list pre-filled and changed by the admin, and the nurse adds a vaccine not on the list when giving it (2026-12-15)
  - SQL changed to match, 2026-12-15: months gone plus weeks and days; Due for birth for nurses and the admin (not doctors, not the front desk); no "not born alive", one "Pregnancy ended another way" with no reason; a vaccine typed with Other joins that visit's list. 9 tests pass; every deliberate break caught. Feature branch only; waiting for his permission to run it on testing.
- 323. Births and immunisation, his design: no message before the birth. Antenatal registration asks how many months gone, so the app tracks the due date; the mother's file shows a countdown; near the due date a "Baby born" button at the top; midwives get a "Due for birth" list and a notification when a birth is not recorded; Baby born records date, time, sex and the rest in a few taps and makes the baby's file; then the baby's record shows immunisation reminders (like vital signs) from the first vaccine; after discharge the mother gets a message before each vaccine. Lab results ready: only outpatients not in the hospital; next day automatic, same day by the lab scientist's button; email the result if an email was collected; front desk sees only requests and payment (as today, correct). Birthday stays SMS. Yes up front to the design and under the Data Protection Act; bring the SQL for his permission (2026-12-15)
  - SQL written and tested locally 2026-12-15: 20261215013615_births_and_vaccines.sql (pregnancies, births, vaccine_visits, vaccinations; due date, Baby born, vaccines, due for birth, Tell the patient; 3 message kinds switched off; messages_due with vaccines and lab ready). 9 tests pass; 18 deliberate breaks all caught. On the feature branch only; waiting for his permission to run it on testing. Screens and the Worker's date for vaccine_tomorrow come after his yes.
- 322. Lab results ready message: a result that is not complete does not go to the front desk, it is only recorded. Asked: did results ever go to the front desk, or only to the doctor who asked, and into the patient's record? (2026-12-15)
- 321. Immunisation: when does a child start immunisations after birth? Design it so the hospital catches every child born there by being the first to send a reminder, even before the child takes any (2026-12-15)
- 320. Yes: run all the database fixes needed, check everything is fine, fix everything. Asked: is everything about the lab done and live (drafts, sending only part of the results then the rest)? Explain message_early_news and the listing in plain words (he is learning SQL and Python). Then write the next plan and wait for him; he will set up WhatsApp so templates are not pasted by hand (2026-12-14)
  - 2026-12-14 ~22:00 WAT: his yes; the fix ran on testing (security warnings 0); CI, Deploy, Database (testing) green; main fast-forwarded to testing (bffceb4); live CI, Deploy (smoke test passed on rhemamedical.app) and Database (live: both messaging migrations applied, security warnings 0) green. LIVE: messaging (switched off until he connects WhatsApp and switches each on), Comes back, Stop messages, Automations inbox, and the early human check (319). Demos rebuilt from bffceb4 (demos 465d87b); the demo databases built on a throwaway PostgreSQL. Not in the demos: WhatsApp and SMS sending (needs the real Worker secrets and Meta).
  - Lab (309, drafts, print, send only what was not sent): LIVE since 2026-12-11, waiting for his check.
  - Next plan written: docs/MESSAGING-PLAN.md section 9 (Lab results ready; Child immunisation, 2 ways). Waiting for him.
- 319. Human check: start Cloudflare's download as soon as the sign in page opens, so people do not wait; this is our design from now on. Also: Lab results ready and Child immunisation reminders are important (many antenatal patients; it brings them back). What is a two-way number for SMS STOP? Use Africa's Talking. Push messaging to testing once npm run verify is green (2026-12-14)
  - 2026-12-14 ~10:10 WAT: pushed to testing (9f07e47). CI and Deploy green. Database (testing) RED: the migration went on, then the security check found 18 new warnings (the 7 Worker doors were SECURITY DEFINER callable by anon and signed in users; 4 messaging tables had RLS with no rule). Fix written: 20261214083918_messenger_doors_closed.sql (hidden schema messenger_door, public doors become SECURITY INVOKER for anon only, a refuse-all rule on the 4 tables); local tests pass, 7 of 7 breaks caught. On the feature branch only, waiting for his yes to run it on testing. Nothing goes live while testing is red.
- 318. Check the Rhema server for bugs: once the site said "server cannot be found" while other sites worked, then loaded later; and the human check at sign in shows its words, the Cloudflare box appears about 1 second later, spins, and goes away by itself without a tick box, then the code is sent. Is that a bug? (2026-12-14)
  - Checked 2026-12-14 09:25 WAT, read only: the live database is healthy (0 server errors in 24 hours, 0 database errors, traffic steady through the morning); 0 fault notes from staff phones on live or testing (Error reports run by hand, it had failed on 12 and 13 Dec from the GitHub billing); the last live deploy and smoke test (05:03 UTC) were green. "Server cannot be found" is the phone failing to look up the address (DNS), so most likely the network at that moment. The uptime watcher in AWS checks the site every 5 minutes and emails if it is down.
  - The human check behaves as Cloudflare designed: in Managed mode it passes most real people by itself, with a spin and no tick box. The 1 second wait is Cloudflare's script being fetched only after Send me a code. Offered: fetch it as soon as the sign in page opens, so the box shows at once. Waiting for his yes.
- 317. Messaging, final rules and BUILD NOW: antenatal always gets one reminder (the day before if the return was set 7 or more days ahead, else the morning of the day; never both), the same standard for every appointment; SMS ends "Reply STOP"; quick replies show in Automations; a Messages place in Automations to read patients' WhatsApp and SMS and reply; birthday by SMS if Meta calls it marketing, check-in worded as utility on WhatsApp; front desk and admin can stop messages for a patient; yes to the database batch; he adds and verifies the number later. Asked: which other automations are on that page and do we need them (2026-12-14)
  - BUILT 2026-12-14, on the branch, not yet on testing: the database (6 kinds, all switched off; queue; stops by phone; the patients' messages; 11 tests pass, 18 deliberate breaks caught), the Worker (timer, WhatsApp, SMS at once on failure, webhook, STOP, the answer from the inbox; 99 tests pass), and the screens ("Comes back" on the consultation note, Messages on the patient file with Stop and Start, Automations with the 6 messages and the Messages place). Plan: docs/MESSAGING-PLAN.md.
  - Waiting on him: the number on Meta, the 10 templates, the SMS company (a two-way number for STOP costs extra), and whether appointments need a time.
- 316. Messaging decisions: SMS at once when WhatsApp says failed (no 1 hour wait); built with no double sends; no consent form, the first message says it is never promotion and every message has quick replies (thumbs up, thumbs down, then "opt out or stay"), opt out any time; 4 messages first: antenatal reminder, birthday, 3 day check-in, appointment reminder the day before for any appointment 7 or more calendar days away; find where the doctor or midwife sets the return date; compare Meta and SMS prices properly. Also: run GitHub again (2026-12-14)
- 315. Finish up, then check live and hunt for any error so the platform is fine; then the messaging automation: list what the database needs, build the architecture; WhatsApp on his existing WABA (the Amara one) with the new number and new templates; SMS when a WhatsApp message is not delivered within about 1 hour (2026-12-13)
  - Live check 2026-12-14, read only: the live database has all 88 migrations; no database or server errors in 24 hours; 2 normal sign-in warnings (a refused code, too many tries); only the accepted password warning and 4 speed notes (two read rules on one table). FAULT: the Nightly backup and Keep databases awake have not run since 2026-12-12, because GitHub refuses every job until the billing is fixed. The site could not be opened from this session (its network blocks rhemamedical.app).
  - 2026-12-14 ~07:00 WAT: GitHub runs again. Testing green; Nightly backup and Keep databases awake green; main fast-forwarded to testing; CI and Deploy (smoke test) green on live. The box heights (c31b5f5) are live.
  - Plan rewritten with his 316 decisions and prices: docs/MESSAGING-PLAN.md. Waiting for his yes on its section 5 (the database batch).
- 313. Always test my own work by myself; the align skill from the Drive (file 10) into this repository, run every time, improving, so every session uses it (2026-12-11). HIS YES 2026-12-11: "go ahead with the plan"
  - Built and pushed to the feature branch: the align skill, the measurer, the walk over every screen (4 widths, light and dark), CLAUDE.md section 5. First whole walk: 136 faults; 84 were the measurer misreading, now fixed. 52 real faults wait for his yes, because he would see the change:
    1. Typing boxes are 42px tall and the pick buttons beside them 45px (Register, Edit, Old file, record). One fix in the shared style: make them one height. HIS ANSWER 2026-12-11: "Yes".
    2. A button label that wraps to two lines makes it taller than its neighbour: "Save consultation" at 320, the vitals boxes at 320, "Pick or type" at 320, "Choose the local government" at 1280. HIS ANSWER 2026-12-11: "Yes".
    3. On Admin at desktop width, cards side by side are different heights (Staff and "Tap a name", Invite and Invitations, Rooms and Add a room, Data, Prices). HIS ANSWER 2026-12-11: "Make them same".
- 314. After 313: put Rhema's testing skills and rules that StellaXafe needs into the StellaXafe repository, self-improving, so the StellaXafe session can use them to test its own work (2026-12-11)
  - Built 2026-12-11 on StellaXafe branch `claude/self-check-from-rhema`, merged into its `testing` (a82f9ab): skill `self-check`, one list of screens, visible, contrast, window fit and click through checks, the four align measurer fixes. Visible and window fit run in its `npm run flow`. Waiting there for his decision: its brand green as text in the light theme is 2.8 to 1 (written in its docs/state/OPEN.md). The contrast check's colour mixing fault was found there and fixed in Rhema too.
- 312. Messaging automation: WhatsApp first on his WhatsApp Business account (templates drafted together, a new number from them), then SMS; cost first (2026-12-11)
- 311. Shifts: ask the shift at sign in, 30 min warning, 1 hour red grace, End shift / Extend shift (PIN); admin sees extended shifts, confirms or ends them (admin PIN); learns each person's pattern (2026-12-11). Design agreed with changes (drop down; next shift asked at End shift, optional at Sign out; back early counts as extended); refined design agreed ("yes 311", 2026-12-11); SQL batch YES 2026-12-11; built and checked locally, LIVE 2026-12-11 21:30 WAT, waiting for his check
- 310. Revoked staff on their own list behind the menu, out of the admin staff list; re-invite from there; inviting a revoked email reminds and shows the old role and room (2026-12-11). HIS YES 2026-12-11: "you are correct". Built and checked locally (no database change), LIVE 2026-12-11 21:30 WAT, waiting for his check
- 309. Laboratory: (a) what is typed is kept as a draft when he leaves the screen; (b) print a patient's lab results to hand over; (c) send only the results not sent yet, showing what was sent before, with no reasons asked for the ones already sent (2026-12-09). Lab draft 24 hours (his words: "after 24 hours, it expires and disappears"). Built on the feature branch; SQL yes given; LIVE 2026-12-11 21:30 WAT (migration lab_boxes_later), waiting for his check
- 308. Website: Midwife OJ, midwife and matron, photo in the care team. Her agreement given; live 2026-12-09, headroom added the same day
- 307. Checks: every push goes to testing without the full checks; the full checks run before going live (2026-12-09). Waiting on which repositories
- 306. Pharmacy: preload every medicine (all of Rhema's list and more, up to about 1,000) and a supplies list; all "Not checked" until the pharmacy confirms (2026-12-08)
- 305. Pharmacy: find a medicine by search, scan (camera or plugged scanner, taught once) or voice (2 or 3 nearest, spoken stock in lines wait for a confirm). Yes given; built with the medicine list and Stock in (2026-12-08)
- 304. Pharmacy: a clinic with a pharmacy gets doctors who write prescriptions, sent to their own pharmacy by default or to one nearby; the pharmacist sends back what is not in stock with a reason. Design given by him, in the pharmacy PLAN part 4b; built after walk in sales (agreed 2026-12-08)
- 303. Check the pharmacy plan and start the pharmacy project immediately. Plan written: stellaxafe-pharmacy docs/PLAN.md; store keeper added as a fourth role; asked which way customer details go (2026-12-08)
- 297. Long term: pharmacies see each other's stock near them and send a prescription; hospitals' services near you with phone and WhatsApp; suppliers tick orders on the platform. Forum last, maybe never (2026-12-08)
- 295. Next 24 hours: the pharmacy demo, properly, at pharmacy.stellaxafe.com, recording everything like the real platform, with Rhema's security; paid services noted, not bought. Later labs.stellaxafe.com and medicals.stellaxafe.com (Rhema as a tenancy app); each its own marketing page (2026-12-07)
- 293. A demo for James Clinic and Maternity Services (a clinic, not a hospital) (2026-12-07) PAUSED: he will say when they call, about an hour before
- 290. (Wait: he will come back to the central key, 2026-12-07) One central way for agents to set up Cloudflare and Supabase themselves; he only puts secrets in, never seen in the chat (2026-12-06)
- 289. Everything recorded so a new client (the demo hospitals) is set up the same way, Turnstile included (2026-12-06)
- 287. A complete pharmacy, first as a demo for a pharmacy client: research the best pharmacy software, easy stock loading, orders to suppliers ticked off on arrival, sales watched, later POS or bank sales taking stock off by themselves (2026-12-06)
- 286. Medicine list: a right pointing arrow on each medicine that opens its own menu (strengths, edit, add), cleaner than the buttons under it (2026-12-06)
- 284. Cross-check everything done, find every security gap, list what is left from the review, then fix all (2026-12-06)
- 283. Five fixes to keep the system healthy (2026-12-06)
- 278. Floating windows for every confirmation and PIN; humanizer 4.0 (2026-12-02) (notes say DONE)
- 277. The demos follow the app, always (2026-12-02)
- 276. Outstanding balances: decided (2026-12-02) (notes say BUILT)
- 275. PLAN NEXT: messages and automation (2026-12-02)
- 274. The install pop-up: Install and Not now, side by side, in the Rhema app too (2026-12-02) (notes say BUILT)
- 273. Do 260 (discharge) now (2026-12-02) (notes say BUILT)
- 272. Central Google connector so no hospital repeats the Google setup (2026-12-01) (notes say DONE)
- 271. StellaXafe's own Google app, and its Privacy Policy and Terms on stellaxafe.com (2026-12-01) (notes say DONE)
- 270. Obule Hospital app demo (2026-12-01) (notes say LIVE)
- 269. Click-through check fails on the inpatient screens (notes say FIXED)
- 268. Admin Staff list: online or offline, last seen, and a history on a tap. (2026-11-30) (notes say LIVE)
- 267. MASCAP website: tray and button fixes; app still slow on his iPhone. (2026-11-28) (notes say DONE)
- 266. MASCAP demo app: faster first open, two install buttons, top of Home, no announcement, role drop down. (2026-11-28) (notes say LIVE)
- 265. Our footprint at the bottom of everything we design. (2026-11-27)
- 263. The humanizer is a rule in every repository. (2026-11-27)
- 262. MASCAP demo: the app and the website, by Saturday. (2026-11-27) (notes say BUILT)
- 261. The admin sees every message. (2026-11-27)
- 260. Discharge: ask, show the bill, then the PIN; who may discharge. (2026-11-27)
- 250. Go through every aspect of the platform: everything saves, everything is accurate, the system works. (2026-11-26) (notes say DONE)
- 249. History: the Front Desk's day shows wrong amounts. (2026-11-24)
- 247. The Pharmacy sees the medicine chart like the nurses, with Dispense in place of Given. (2026-11-24) (notes say BUILT)
- 245. Only what was selected, with an amount, is on the receipt. (2026-11-24) (notes say LIVE)
- 243. "Other" in every list always in blue. (2026-11-23)
- 242. Inpatients: deposits at the Front Desk during the stay. (2026-11-23) (notes say BUILT)
- 240. The director on bills, the medicine chart, the Pharmacy, lab results and a back button on phones. (2026-11-23) (notes say LIVE)
- 132. Unread count on the menu button. (2026-11-02)
- 128. Old patients, attachments, family profile, poor network; migration later. (2026-11-02)
- 127. Attachments on every patient record, auto fill from a scan, and a download choice. (2026-10-31)
- 123. Why are Pharmacy, payments, messages, notifications, announcements and printing not built? (2026-10-31)
- 118. Storage use and charging when one card pays for every client. (2026-10-31)
- 113. HANDOVER LIST: delete the test accounts once the hospital is up, but keep his own account as a master account (2026-10-30)
- 109. Pause the install and alerts cards until handover. (2026-10-30)
- 98. Weekly digest: email, plus a notification in the app and on the phone (2026-10-29)
- 93. Scans and other raw files.
- 92. Download all the hospital's data.
- 89. Same system for another hospital in 2 to 3 days.
- 88. Public version for employers.
- 87. Keep awake: Cloudflare and other platforms.
- 82. Email inside the app for the admin.
- 80. Hospital email addresses.
- 74. AWS account.
- 70. Cron jobs.
- 69. Unstable network.
- 68. Walk him through the AWS piece when it is time.
- 67. Docs an engineer can jump into.
- 66. Security against attackers, not only RLS.
- 63. Later, maybe:
- 62. Later, not now:
- 60. Lab statuses
- 59. The lab never sees the medical history.
- 58. No alert spam.
- 51. Patient status
- 50. Prescription flow
- 49. Nursing stations (two)
- 48. The hospital's note
- 44. RH logo stays a stand in (2026-10-30)
- 43. Later: replace "Server: Ready" with "Powered by StellaXafe Technologies Limited"
- 42. Idle screen seen live on his phone: "the animation is good, almost unnoticed though."
- 41. Quick revert for any change
- 38. Maintenance reminder every 3 months
- 37. Renewal reminder built into the app.
- 29. Later, possibly: bundle as a desktop app and a mobile app
- 27. Email address admin@ on the hospital domain.
- 26. Notifications on the installed app
- 22. REMIND HIM: "we are probably going to create a private repo that will not carry code but will carry credentials. That will be later, so you will remind me."
- 16. Find free open skills on GitHub, save copies in his own GitHub, and create our own skills, including ones learned from StellaXafe.
- 12. Use a little AWS, something free, to add a cloud stack.
- 9. PWA first; later maybe a very light desktop app, with a free place to download it from.
- 5. Is Cloudflare's free 10 GB per account or per project? If per account, move the domain to a new Cloudflare account for the hospital.


### Standing instructions

These never come off the list.

15. **Work as experts in DevOps, cloud and cybersecurity, using every free
    resource.** Standing instruction.
20. **"We are going to actually rush this thing. So we only have about 2
    weeks."** The 8 week timeline in `PLAN.md` 12 is replaced by 2 weeks.
28. **Agents get API tokens through GitHub secrets, never through the
    chat.** Some setup he does by hand so he learns the platforms.
34. **Aim: app built within about 10 days, test runs and small fixes after,
    then plug in email and install.** No need to wait for day 14.
73. **Show him the Cloudflare side as it is built.** "As you are doing it,
    you can still be directing me to go and be looking at the backend,
    where to go to see what you've done": for each Worker function, R2
    bucket and setting, say where in the Cloudflare dashboard to see it.
75. **Keep teaching the Python.** "Any new Python code you write, you help
    me so I can still know it... I really liked that one." Standing rule,
    already in CLAUDE.md; he asked for it to continue.

133. **Screen text in full sentences.** (2026-11-02) "Better make a
    complete sentence... The fact that I said you should not write too many
    texts doesn't mean you should write in a way that somebody will not
    understand... don't unnecessarily explain, don't unnecessarily add
    extra text." Standing rule: short, but always a whole sentence that
    says what happened and what to do. Fixed the same day: the sign out
    warning, the waiting pill, "Not saved yet", the file messages.

134. **Anticipate the steps a flow needs.** (2026-11-02) "There are
    certain things that I might not remember to include. That little steps
    or... some buttons that may be missing. You should know that, oh, we'll
    probably need this thing... for easy flow. Without clutter, without
    having too many buttons." Standing rule, in the screens skill (2c).

135. **A thorough screen check, and a click-through check.** (2026-11-02)
    "improve the skill that checks... A skill that clicks through buttons."
    Done the same day: the layout check now covers phone, tablet portrait,
    tablet landscape and desktop and catches cut off text, squeezed
    headings, overlapping text and small buttons; scripts/screens/
    clickthrough.cjs presses every button. They found and fixed: the
    record header running into its buttons at 320, the Register from old
    file title on 3 lines, the chart period buttons and Open RHEMA too
    small to tap, and Back on the receipt (now Back to patient).

### Decided
- **Births: Baby born is only for a baby born alive; anything else is "Pregnancy ended another way", no reason, no records of the child. No midwife role: any nurse. The due list starts 30 days before the due date; Baby born shows at any time while she is expecting (2026-12-15, request 326). The due date shows as days left and the probable date, worked out as the nurse types** (Anthony, 2026-12-15, requests 324 and 325).
- **Lab results ready message goes only when the whole request is complete** (Anthony, 2026-12-15, request 322: "A result that's not complete doesn't go to the front desk, it is only recorded"). A part sent with the rest to come sends no message to the patient.
- **SMS company: Africa's Talking** (Anthony, 2026-12-14, request 319).
  - To do when the two-way code is set up: with a shared short code the patient types the keyword first ("RHEMA STOP"). The STOP check in messenger_incoming reads only "STOP" or "UNSUBSCRIBE", and the SMS ends "Reply STOP". Both change with the code's keyword and number.
- **The human check downloads as soon as the sign in page opens** (Anthony, 2026-12-14: "So that's our method of design now, so people don't wait"). The same for any later page with a human check.
- **Next messages after the first 6: Lab results ready, then Child immunisation reminders** (Anthony, 2026-12-14: "especially child immunization reminder, it's important... it brings the patient back to the hospital"). Not started; on the list.
- 2026-12-14, messaging: SMS goes in seconds when WhatsApp reports failed, never after a wait. No consent form at registration: the first message says it is not promotion, and every message lets the patient opt out (quick reply buttons, as on Amara). The first 4 messages: antenatal reminder, birthday, 3 day check-in, appointment reminder.
- 2026-12-14: Rhema sessions work only on Rhema, never the StellaXafe (nwobosi) repo (his words: "I don't think you should work on that repo anymore. Just focus on Rema"). StellaXafe work stays on a branch and its testing; he takes it live himself. What this session left there: testing holds the self-checks and the darker green (b0362ff); branch claude/self-check-from-rhema holds 1 more commit (5557ac2, navy switch and darker amber), not on testing; main untouched. Recorded in that repo's docs/state/OPEN.md for its own session.

- 2026-12-11: go live once a day, by hand, to save GitHub minutes, and keep
  it that way after subscribing ("Even if we start subscribing, should be
  working this way"). Now a rule: CLAUDE.md section 9, step 10, and the
  Drive rules file. "we push to testing, then 21 o'clock... West African time...
  we run all this thing by hand... when we subscribe, it will automatically
  be running. So once a day, remind me... everything that we did for that
  day goes live." During the day: push to testing (the checks may not run).
  At 21:00 WAT: remind him; once he has made it possible, run the GitHub
  checks by hand, then the day's work goes live by CLAUDE.md section 9
  (all green first). Daily reminder set as a scheduled task. Drive rules
  file updated the same day (rule 10 made permanent, rule 13: a new
  version replaces the old one, which goes to the trash); the old copies
  are in the trash.

- 2026-12-11: shifts (311) are "learn and approve": the system learns each
  person's pattern from real sign-in and sign-out times, the admin or matron
  approves it with one tap; default 12 hours; Extend shift always works with
  the person's PIN.

- 2026-12-08: **pharmacy customer details are kept by default**; the pharmacy owner can switch it off (request 304).

- 2026-12-08: **the pharmacy has a store keeper**: roles are owner, pharmacist, sales and store keeper (request 303).

- 2026-12-06: **pushes to `main` at most about 2 times a day** now that the hospital uses the app live. Work collects on `testing` in between. He says go live; everything must be checked and green first.

- 2026-12-06: **Cloudflare Turnstile** (robot check on sign in): yes, he turns it on in Cloudflare himself. The app side must be built first, because once Supabase asks for the check, an app that does not send it cannot sign in.

- 2026-11-29: the stellaxafe-demos deploy shows one red check (Cloudflare's bot check blocks GitHub's computer). Leave it; it is explained in that repo's CLAUDE.md. Demos are not the real system: a real client gets its own Cloudflare account and Supabase project.

- 2026-11-27: demos never use Supabase. "Cloudflare should be able to handle everything, even if you want to do anything database... Cloudflare worker should have been enough for it... let's leave Supabase out of it." The MASCAP app demo runs on the Cloudflare Worker alone, with made up data.

- 2026-11-26: the profile picture for staff is cancelled (201). New patients keep name, date of birth and sex as compulsory (199). Test prices learn from use as built (238); a hospital price list goes into Admin > Prices when it comes.

- **Outpatient bills are not filled in by themselves** (2026-11-26, closes
  request 257): "outpatients, they usually pay immediately for
  consultation... The reason we needed a record for inpatients is that
  sometimes they don't really pay bills immediately, and they can make a
  deposit... when they are about discharging, they will pay whatever the
  difference is." Only an admitted patient's bill starts with Medicines
  given, Take Home Drugs and Laboratory tests (live since request 240).

- **The antenatal card keeps its arrangement** (2026-11-26): the antenatal
  booking, About her, Medical history, Next of kin and more details,
  Routine tests, Previous pregnancies and Consent for an operation, each in
  its own section, in that order. "I like the arrangement that we did
  before. I don't think I want to change that arrangement."

- **CHANGED 2026-11-26 (request 252): no longer by itself. A save after 12
  hours is not saved; the screen sends them to open the record again.**
  Was: **A save after 12 hours opens the record again by itself** (2026-11-25,
  request 248): "what is the best option... as long as it doesn't affect
  the integrity of the data... allow them to continue even after the 12
  hours... the integrity of data is still solid." Built: a save refused for
  an old opening writes a new opening to the log (this person, this
  moment, only when somebody really saves, never on a timer), then tries
  the same save once more; medical permission is still checked. A screen
  past 12 hours keeps what it last read and says it has stopped updating,
  never shows empty lists. Offline entries sent later do the same. And he
  allowed reading the live error log: it showed a booking save refused for
  the number of abortions (24 Nov) and a BP top refused twice (25 Nov);
  both are now named on the screen before saving.

- 2026-11-22: a price set by a doctor, the matron or the lab is a
  suggestion. The Front Desk can change it and never waits for an approval.
  "A set price only acts as a suggestion not a blocker or a must."
- 2026-11-22: every staff role can see bills (procedures, operations, bed
  fee and the rest). "let everyone see the bill".
- 2026-11-06: Email Routing goes to rhemamedical7@gmail.com for now (the
  account made for the hospital, behind its Cloudflare, Supabase and
  Resend). "Use this one when I get to the hospital and then add it to
  their Gmail. It becomes their second Gmail." At handover: either point
  the rules at the hospital's official Gmail, or keep this one on their
  phones. records@ may carry patient reports (NDPA), so by handover it must
  land in an account the hospital controls.

- 2026-11-04: pitches keep the brand switch: "next time switching it
  becomes just one switch" (skill pitch-client, ops/pitch.json). Testing
  is back to Rhema. Automations stays in the menu on every build, live
  included: "the automation section, don't remove it... Keep it at the
  menu icon there... they will see that that's the next thing on the line."

- 2026-11-04, his answers to the say backs:
  - 141 "fee can be left empty"; Register from old file "not necessarily
    but during edit it can be found in case they're paying for something
    new/else".
  - 142 "if the sender's colleagues are also front desk they should also
    see it, except they are not in the same department or role level but
    each person's message must carry their name on it so everyone knows
    who said what." "reply goes to the office, so any matron in that
    office during that shift sees it but if you want to be specific, a
    person can be tagged by mentioning their name or clicking and holding
    their own previous chat so they know the message is for them even if
    another person in their role level can still see it (by role level I
    mean a colleague in the same room or office." Plus a General chat for
    everyone.
  - 144 "editing, yes go with your plan" (own messages, 15 minutes,
    "edited" shown, old wording kept in the activity log).
  - 140 and 147 "your recommendation for ended visit is okay": Move to
    another room, Has left (Front Desk and admin), calling the next
    patient finishes the one before, and open visits close by themselves
    at the end of the day.
  - 146 "you can run the SQL above". "check everything well."

- 2026-11-03: the Supabase keys stay as they are at handover. "Is it not
  the same key you have been using? Why change it?" He may rename the
  project on the 6th.

- 2026-11-03: the order on 6 November morning is: move the domain to the
  hospital's Cloudflare account, then Resend, then Email Routing, then
  the agent's part (the handover checklist above).

- 2026-11-02 evening: "Anything that doesn't involve me... you just do
  them. If you are going to run SQL, just show me the bash. Run them.
  Because it's already dark, so I can go and rest." So for the rest of
  2026-11-02 SQL batches are shown in the chat and run without waiting.

- 2026-10-31: One AWS account for the company (StellaXafe), not one per
  hospital, for the uptime watcher across all clients. "I just wanted to
  open this one on my own company's account." A hospital gets its own AWS
  account only if it ever stores data there and pays for it.

- 2026-10-30: Invites use option A: Supabase "allow new users to sign up"
  is on, and a database rule refuses any new email without a waiting
  invitation under 72 hours old. No server key anywhere. He switched the
  setting on himself the same day, on both projects (screenshots of
  Rhema-testing and RHEMA MEDICALS). He said "yes, run the batch" for the
  staff_invites migration the same day.

- 2026-10-30: Backup goes to a second Cloudflare account, not Google
  Drive. "I think second Cloudflare is better than Google Drive for
  backup." Not ready yet: AWS and the second Cloudflare account.

- **One chat, not a new chat per feature.** (2026-10-29) "I don't want to
  be using new chats. I want to be doing my work in one chat." CLAUDE.md
  section 1 changed to match.

- 2026-10-28: Sign in works the same on testing and live (real email
  codes on both). Offered a "Sign in as" list of made up staff on testing
  only; he chose "proceed with the 13 steps" on both projects instead.

- 2026-10-28: Limited offline search. Only name, RMC number and phone kept
  on the computer, scrambled, the key lost at sign out, everything wiped at
  sign out and at the 24 hour expiry. Medical records are never kept on the
  computer.

- 2026-10-28: Poor network: option 1 (offline queue, anybody already
  signed in keeps working through a drop, saves go up when the network is
  back) and option 2 (backup internet, which the hospital switches on by
  hand in under 5 minutes; they use Starlink). Staff are told the limit:
  what is typed offline reaches the doctor only when the network is back.

- 2026-10-28: Keep the testing project in Ireland. "As long as there's no
  impact... keep the Ireland like that."
- 2026-10-28: Once a change passes on testing, it goes live without asking
  again. Written into CLAUDE.md ("Once testing passes, it goes live").
  `db-live.yml` refuses any migration the testing database does not have.

- 2026-10-28: Database plan approved. Updates alert nobody; people see them
  when they open the record. Alerts only for what was requested or sent on
  purpose. Full record: doctors, nurses, matron only. Lock screen 10 minutes.

- 2026-10-31: Lock screen after 1 hour without use, not 10 minutes. "We're
  going to extend the idle lock screen time to 1hr because of network
  connections, so they don't get locked unnecessarily."

- 2026-10-27: Licence. "The entire back end for this particular project
  belongs to Rhema." StellaXafe keeps its general foundation and can build
  similar systems for other clients, but never reuses this project's code as
  it is. Written into LICENSE. The proposal says the hospital owns
  everything, so the director should agree this one line.

- 2026-10-27: Repo made private (he confirmed).
- 2026-10-27: 2 weeks, not 8.
- 2026-10-27: Static Next.js front end on Cloudflare, plus a Cloudflare
  Worker for the back end.
- 2026-10-27: AWS uptime watcher: yes.
- 2026-10-27: Night use is rare (mostly nurses). Count nights as 8 hours.
- 2026-10-27: He chose Neon, then asked whether Supabase is better. The
  numbers: 720 hours minus 8 night hours x 30 = 480 daytime hours, and
  Neon free gives about 400. So Neon free runs out around day 25 every
  month. Recommended Supabase for this project, Neon for a later one.
  He said yes: **Supabase** for this project.
- 2026-10-27: Domain is spelled with an H: rhemamedical.app.
- 2026-10-27: Hospital Gmail is rhemamedical7@gmail.com. Cloudflare, Supabase
  and Resend accounts opened with it. Passwords live only in the Drive doc.
- 2026-10-27: "I'm prioritizing their job over my CV." When a choice is
  safer for the client, it wins.
- 2026-10-27: Next.js for front and back end. Neon, not Supabase. Resend
  for email. The hospital gets its own Cloudflare account. PWA first.
  Two branches, `testing` and `main`, with CI and CD.

### Access, as it stands (2026-10-28)

- GitHub secrets set: `SUPABASE_ACCESS_TOKEN` (a scoped token from the
  hospital account, named github-ci, locked to the rhema-hospital project:
  read and write on Database and Migrations only, read on the rest, nothing
  that can delete, pause or restore the project) and `SUPABASE_DB_PASSWORD`.
- The Supabase connector stays on StellaXafe. RHEMA's database is reached
  through GitHub Actions. This environment blocks Supabase addresses, so a
  token here would not work anyway.
- `ops/supabase_check.py` and `.github/workflows/supabase-check.yml` prove
  the access. Sign in settings (email codes, Resend) are set by hand in the
  dashboard, because a token able to change them could also delete the
  project.
- At handover: delete the github-ci token and give the hospital a fresh one.
- PROVED 2026-10-28 (run 40616871905): the token reaches the project, the
  project is ACTIVE_HEALTHY in **eu-west-3 (Paris)**, and the database
  password logs in through the pooler (PostgreSQL 17.11). The project is
  still named "rhemamedical7@gmail.com's Project"; rename to rhema-hospital.
- Supabase's security advisor shows 2 warnings on a fresh project: SECURITY
  DEFINER functions that the public and signed in users can run. To be
  looked at and closed when the first migration is written.
- Cloudflare secrets added 2026-10-28: `CLOUDFLARE_API_TOKEN` (Edit
  Cloudflare Workers template on the hospital account, with Pages, Builds,
  Agents and Containers removed, User Memberships read, Workers
  Observability edit, no expiry, replaced at handover) and
  `CLOUDFLARE_ACCOUNT_ID`. No dashboard link between GitHub and Cloudflare
  is needed: the deploy workflow uses the token.
- **Testing address LIVE 2026-10-28:**
  https://rhema-hospital-testing.rhemamedical.workers.dev (Deploy run
  40623406107, attempt 3, smoke test passed). workers.dev subdomain:
  rhemamedical. This environment cannot open workers.dev, so the live
  check is GitHub's smoke test plus the local screenshots of the same build.
  Adding a Playwright screenshot of the live address to the deploy workflow
  is on the list.

- **Messaging key (request 317, 2026-12-14):** the Worker reaches the
  messaging functions with the existing `PUSH_SECRET` (the same value as
  `rhema_push_secret` in the database vault). No new database key. Why
  least access holds: each `messenger_*` door checks that secret and does
  one job (fill the queue, claim a row, record what happened, store a
  reply); none can read a patient file or a table. The WhatsApp and SMS
  keys go in as Cloudflare secrets on the Worker when he connects them.

### Waiting on Anthony

- Domain move from his Cloudflare account to the hospital's. Done so far:
  new account has the zone added (Free plan, bots blocked, Pending,
  nameservers cheryl and tim). DNSSEC is off in the old account. BLOCKED by
  Cloudflare until the domain is 10 days old ("registered within the last
  10 days"). Registered 27 October 2026, so the move opens on **6 November
  2026**. Do NOT delete the domain. Plan for the wait: add the Resend
  records in the OLD account now so email codes work today, add the same
  records to the new account's pending zone before the move, then move.
  The app runs on a workers.dev address in the hospital account until the
  move, then gets the real domain.
  Checked 2026-10-27 at his request: records do NOT move with the domain
  (Cloudflare docs), and a pending zone can hold records in advance. Cloudflare
  does not document whether DNS answers pause for a short time during the
  switch. Resend, if a record goes missing, marks a verified domain
  "temporary failure" and checks again for 72 hours before failing it. So:
  hospital staff go live only AFTER the move (6 Nov), and the move is done at
  a quiet time. Before go-live, Resend must show Verified again.
- Invite his own Supabase login into the hospital's Supabase organisation:
  DONE 2026-10-28, he accepted it. But the agent's Supabase connector was
  authorised for the StellaXafe organisation only, so it still cannot see
  "Rhema Medical Center". Supabase's approval screen allows only ONE
  organisation per connection (seen 2026-10-28). So: the connector points at
  Rhema Medical Center for this build, and gets switched back to StellaXafe
  Ecosystem when StellaXafe work resumes (about a minute, at
  claude.ai/customize/connectors). Migrations do not depend on the
  connector anyway: CI applies them with the SUPABASE_ACCESS_TOKEN secret.
  After switching, start a NEW session (connectors load at session start). First thing in that session: list_projects and confirm the
  hospital project (ref ntfvckqczpmylskusgft) and its region.
- Supabase project region and name (rename to rhema-hospital).

- Yes or no to the stack and the plan in `PLAN.md`.
- Yes or no to the AWS uptime watcher.

---

## State of the system

For a developer: `docs/DEVELOPER-GUIDE.md` (what it is, how to run it, the map
of the code, how a change reaches live). What is live and when: `docs/DONE.md`
and the latest `SESSIONS.md` entry. Older history: `docs/history/`.
