# CURRENT

Where the RHEMA Hospital Operations System stands. Read this first, then
`SESSIONS.md` (the log). `PLAN.md` is the plan.

**Keep this file short.** One or two lines per item. His words and the notes
go in `docs/REQUESTS.md`, finished work in `docs/DONE.md`. The long version up
to 2026-12-23 is `docs/history/CURRENT-to-2026-12-23.md`: search it, do not
read it whole.

---

## Right now

- **Live since the night of 2026-12-30**: the sign in pictures cover the whole screen (no database change). Everything of amaraMED waits on testing for his look.
- **Live since about 10:20 on 2026-12-28** (main f96f669): requests 371, 372 and 373 with 3 migrations, 0 security warnings on testing and live, at his word and not at 21:00.  Open question to him: a list of a doctor's own unpaid bills on Home (372).
- **Live since the night of 2026-12-24** (main cfa27b0, his word: "Yes go ahead and after the check merge to live"): request 368, 1 migration, 0 security warnings. Orders go with or without a price; Cancel bill shows the amounts. Each device refreshes once.
- **Live since 2026-12-24, about 17:30** (main e4b4957, his word: "We are not waiting for 21 o'clock"): requests 365, 366 and 367, with 5 migrations, 0 security warnings. Screens left open from before need one refresh, or an order with no price blames the internet. The 21:00 reminder of that day is removed; the next go-live is 21:00 again.
- **Live since 2026-12-23, 21:05** (main d3127fd): request 364. Laboratory and pharmacy payments taken at another desk are said, lists that fail to load are tried again after 3 seconds, the bill's paper stays while an iPhone's print window is open. He printed a bill and a receipt from testing on his iPhone. No database change.
- **Live earlier, 2026-12-23, 16:06** (main f420206, his word: "Start the process now"): request 363. Every screen filled when opened, files split by feature, who sees money, payment checks at two desks, stopped messages. Home once not showing Bills to pay: most likely a failed read, fixed in 364, not proven. The 21:00 reminder of that day is removed.
- **Live earlier on 2026-12-23** (his word, request 362): print the bill, the discount, who takes payment, the patient details lock, the website's Facebook button. The next go-live is 21:00 again (CLAUDE.md section 9).
- **Before the first discount:** each device refreshes once, so it has the version that shows discounts. The app does not need to be closed.
- **Decided 2026-12-23 (363):** admin access sees the money totals, bills and debts, and can discharge; taking payment stays with the Front Desk and the Admin role. A patient who stopped messages stays stopped when the number changes. Live.
- **Next job:** 357, amaraMED: the setup changes are built (28 Dec) and he approved the SQL (28 Dec); then the pharmacy shop. He also wants it set up online now (28 Dec): a new Supabase account and StellaXafe's own Cloudflare, never the hospital's. amaraMED Testing is online since 29 Dec (amaramed-testing.stellaxafe.com); live is not. Decided 29 Dec: a 6 digit code by Resend (he adds the key), and its own domain and email sender by the first client. Asked 29 Dec: moving pictures behind its sign in page, different from Rhema's. Address since 29 Dec: amaramed(-testing).stellaxafe.com. Open: its own domain (amaramed.com is taken). (The patient details lock, 358, goes into amaraMED with its patients part.)

## ANTHONY'S OPEN REQUESTS

**Add to it the moment he asks for something:** one line here, his words and
the notes in `docs/REQUESTS.md`. An item moves to `docs/DONE.md` when it is
live and checked, not when it is planned. (`CLAUDE.md`, section 1.)

### Being worked on

- 357 (with 341 and 304). **amaraMED**: one app, and the kind of place chosen at setup decides what is seen, enforced in the database. Built in stellaxafe-pharmacy; Rhema stays its own build. Order: setup, pharmacy shop, clinic pharmacy, laboratory, full hospital. Setup step built on that repository's feature branch, not online. **To change now:** the code alone on the first screen; used once, no 24 hours; then email, email code, name and place; an unfinished setup carries on from any phone by signing in with the email; 3 wrong codes, wait 30 minutes; an admin removes anybody or themselves, with the PIN; a person is their role first, Admin only when they have no other. He approved its SQL on 28 Dec. Logo A and his own sign in pictures are in (29 Dec). Streets from a map: his decision, left out for now.
- 374. **How a real pharmacy shop works** (his visit, 29 Dec): 5 things to add to the amaraMED plan (count before adding a delivery, customer's screen, returns, closing the day per seller, the big medicine list). His answers are in; build order in the pharmacy repo's plan. The big list (over 9,000) is built and waits for his yes on the SQL.
  - 374, stock in by expiry date, counting the shelf and taking expired off (29 Dec): on testing with its SQL. For him to try.
  - 380, Receive stock (29 Dec). On testing: the list at once, Back one step, counted in packs, cards, units or cartons with each size asked once and remembered (SQL approved). He tries it, then `docs/DONE.md`. 374: counting, correcting, taking expired stock off, on testing with its SQL (29 Dec); he tries it. Next: scan and voice, then selling. Rhema has the same Back code and small boxes (14px): offer.
  - 381, the blue logo on white places (29 Dec): on testing.
  - 382, the pharmacy's stock explained to the AmaraGuest agent (29 Dec): sent.
  - 305 and 374, Scan and Speak on Medicines, Stock and Receive stock (29 Dec): on testing, no SQL. He tries it on his phones. Next: selling.
  - 383, do supplies expire (29 Dec): answered; the tick "It has no expiry date" is there already.
  - 384, selling (29 Dec): the SQL is approved for testing (30 Dec). The nearest expiry is ticked first, the seller may choose another. Built (30 Dec): Sell, prices, receipt, Sales history, on testing. He tries it. Next: the customer's screen.
  - 385 (30 Dec): what the store keeper does, may Admin only sell, and in a hospital anybody in the pharmacy dispenses what the doctor sent.
  - 386 (30 Dec): after a new barcode, show clearly how to add the medicine; Speak hardly hears him on his iPhone; may one medicine have many barcodes.
  - 387 (30 Dec): Store owner role; Admin and store keeper never sell; sales never restock; a pharmacist restocks with admin access or when there is no store owner; own role changes only on testing. Approved, built, on testing (30 Dec) with 10 sample medicines. He tries it.
  - 388 (30 Dec): sample sales on testing, insight charts on Home, under them the 3 latest sales (a pharmacy alone) or Waiting to dispense (hospital, step 3); setup says "Admin of the pharmacy". Then the customer's screen.
  - 389 (30 Dec): the customer's screen must be instant and work with no internet (a second window of the same app on a cable), and selling must work offline and send itself later. Approved (30 Dec), with the 388 SQL for testing. When two offline tills sell the last pack: keep both sales, and show "short, check it". The cable screen is on testing (30 Dec): he tries it. Offline selling: SQL written and tested, approved (30 Dec), and so is the PIN checked on the device when there is no internet, made hard to break. Its screens are built and on testing (30 Dec), checked with the internet off, on the real address too. He tries it. What he has not confirmed stays on testing.
  - 390 (31 Dec): returns in amaraMED. ON TESTING since 2027-01-01 (amaramed-testing.stellaxafe.com/returns/), all checks green. Waiting for him to try it.
  - 391, GO (2027-01-02, "just do it... take care and be careful"): stellaxafe.com/ becomes the company page, the AI marketing page moves to ai.stellaxafe.com, the app stays where it is. Built, checked and on testing.stellaxafe01.pages.dev (Nwobosi e990668; AI page at /ai there). His YES (2027-01-02): once ai.stellaxafe.com opens, only the new front page goes live (not the 48 older commits), with "keeps selling when the internet goes off" taken out until amaraMED is live. LIVE 2027-01-02 (Nwobosi main 90fc1b4): ai.stellaxafe.com checked in a browser; stellaxafe.com checked on its pages.dev address only, because Cloudflare's robot check stops our browser. Waiting for him to open stellaxafe.com and sign in once. Decided 2027-01-02: dark look first ("that's actually the original design. Light should be a choice"). ai.stellaxafe.com must open before `/` changes on live. Then list for him the other places that name the AI platform (Google, LinkedIn, portfolio).
  - 392 (2027-01-01): the new stellaxafe.com page. Fourth round (2027-01-02) is built and checked, waiting for him to look: silver light look, nav bar, hero, photos, "Open" buttons (amaraMED address to be wired when he chooses it). Dark or light first is his choice: claude.ai/artifact/9MXY5c2nW95CTJRMvdkSYp (files in Nwobosi `docs/stellaxafe-site/company-page`, his words in docs/REQUESTS.md). 917 of his 2,000 ElevenLabs credits used. Nothing live. Still to come: a study of the main copy, more on XALOM, amaraguest.com opening (bought, not open yet). Then 391, each step with his yes.
  - 375, two changes after his look (29 Dec): Admin, not Staff; the bar always 4 or 5 buttons. On testing, checked.
  - 378, amaraMED lock screen (29 Dec): name, red line and tagline as one even group; tagline "One system. Every department." On testing.
  - 379, amaraMED on a computer (29 Dec): 4 in a row, tabs and forms no wider than they need, grows on big screens. On testing, checked. New rule STRETCHED in skill `align`.
  - 379, for his yes: Rhema has 14 stretched spots at 1366 wide (list in `docs/REQUESTS.md`), so the align walk is red there until he decides. StellaXafe's copy of the rule still to update.
- 375. **amaraMED Home and bars** (29 Dec): never more than 5 buttons in the bottom bar or sidebar, chosen by role; the 4 Home buttons are what that role uses always; the rest in the menu; no grey; look like Rhema. Built and on testing 29 Dec; waits for his look.
- 376. **amaraMED loading logo** (29 Dec): exactly in the middle, on every screen size. On testing 29 Dec, measured there at 9 sizes.
- 377. **Volume chart in amaraMED?** (29 Dec, his question): my answer is yes, once selling exists; waits for his word.
- amaraMED, for him to decide: prices by size of place.
- 353, what is left: he wants "Sample taken" in the Laboratory to ask before it acts.

### Messaging (337, 339, 332, 352)

- **WhatsApp and SMS both arrive on testing** (2026-12-22). Not on live.
- Before live: a message to a phone that has NOT written to Rhema in 24 hours. Wait until the $27 is on Meta's card. Meta always takes $27, so never advise "put a little money on it". The director's number waits for that test.
- Meta's delivery news is not connected: if Meta accepts a message and does not deliver it, the app says sent and no SMS follows. The webhook (the address Meta sends news to) points at Amara today, so it needs a safe plan first.
- SMS: Africa's Talking. The name shows as ATKNG until the RHEMA sender name can be registered, after 11 January 2027. Arrived on MTN, never confirmed on Airtel. `SMS_CALLBACK_KEY` is missing, so no delivery reports.
- WhatsApp values: `WHATSAPP_PHONE_ID_TESTING` is the phone number's ID, not the Messaging account's. A GitHub secret reaches the Worker only on a deploy.
- 352. Birthday email with a card, for patients who gave an email: the database part is live (cap 50 a day, antenatal mothers and babies born here first). Left: the Worker sending it through Resend, and the card design. The birthday SMS stays; no WhatsApp marketing.
- The hospital has not paid for messaging yet.

### Recorded for later, not started

- Rhema's lock screen on an iPad or Mac: the photo layer uses `inset: 0`, which once left a strip at the bottom of the idle screen (request 163). Not seen, to be looked at on a real iPad (found by the second reader, 30 Dec).
- Laboratory and Pharmacy payments (found 2026-12-23, also on live): if another desk takes the payment while the form is open here, the line can leave the list without a word. Bills are fixed (`payingBills` in BillsCard.tsx); do the same in LabCard and PharmacyCard.
- 359. Answer patients by hand on WhatsApp once they write first, and send files. Agree first who may send medical records and how the patient agrees (data protection law).
- 347. A place of its own for messages from patients (WhatsApp and Email). 348. Automations: numbers and cost for each kind of message.
- 349. SaaS message allowance: about 1,000 a month, then a bundle at three times its cost.
- 350. A tab with more than 4 buttons becomes a drop down.
- 345. Email: Resend first, Cloudflare when Resend's limit is reached. Waiting for when.
- 344. AWS in place of Supabase and Resend: answered, he leans to keeping Resend. 343. One Supabase subscription: answered, see Decided.
- 329. Encrypt the phone's copy of patients, and the monthly Drive copy with a key for each month.
- 331. Switch off the workers.dev addresses. The Deploy smoke test uses one, so change that first.
- 340. The website run from the app: slice 1 (videos, testimonials, video consent) is live. Left: slice 2 (phones, departments, address, photos).
- 351. Drive platform files: keep updating. Owed now: Africa's Talking, and Meta's new steps.
- 223. ON HOLD: eye comfort.
- Small fault, live today: Admin, Settings, Immunisation, the words "Automations →" are 16px high, too small to tap. The layout check stays red on it until fixed.

### Live, waiting for his check

- 311 shifts, 310 revoked staff list, 309 laboratory drafts and printing (live 2026-12-11).
- 276 outstanding balances, 274 install pop-up, 260 and 273 discharge with the PIN (December).
- 247 the Pharmacy sees the medicine chart, 242 inpatient deposits (November).

### Older, one line each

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
- 275. PLAN NEXT: messages and automation (2026-12-02)
- 262. MASCAP demo: the app and the website, by Saturday. (2026-11-27) (notes say BUILT)
- 261. The admin sees every message. (2026-11-27)
- 249. History: the Front Desk's day shows wrong amounts. (2026-11-24)
- 243. "Other" in every list always in blue. (2026-11-23)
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

- 15. Work as experts in DevOps, cloud and cybersecurity, using every free resource.
- 28. Agents get API tokens through GitHub secrets, never through the chat.
- 73. Show him the Cloudflare side as it is built: where in the dashboard to see each thing.
- 75. Keep teaching the Python.
- 133. Screen text is short, but always a whole sentence: what happened and what to do.
- 134. Anticipate the steps a flow needs, without clutter.

## Decided (do not ask again)

- 2027-01-01: the sign in code stays 6 digits (maybe 8 later). amaraMED accepts Supabase's warning auth_otp_short_length (scripts/check-database.sh). Rhema's list: not changed; ask him if its check shows it.
- A patient's name, date of birth and sex: 2 edits after registering, then locked for everybody. Whoever may register a patient (the Front Desk) edits; the Front Desk and admin access read the log (Anthony, 2026-12-27, 373).
- Sending a new bill asks for no PIN; its sender's name is recorded. Only updating and cancelling a bill ask for it (Anthony, 2026-12-27, 372).
- The person who prepared a bill, or anybody with admin access, may update it or its discount, always with their own PIN. Nobody else. Allowed while part paid, never once cleared (Anthony, 2026-12-27, 372; the later of two answers that day).
- 2026-12-27: a new bill does not mention what a patient still owes for an earlier stay. "Let the old debt remain where it is recorded... so that we don't make it complex."
His words for each are in the history file named at the top.

**How we work**
- 2026-12-23: while working, check only what changed; every check on every screen once, before the go-live; database, money and patient records get the deep check each time (`CLAUDE.md`, section 5). This replaces "full checking every time" of 2026-12-22.
- 2026-12-22: big builds: read, say it back in short words, wait for his yes, build in slices. A fresh second agent reviews the day's diff before every go-live. While working: one plan line, then the result.
- Go live once a day at 21:00 WAT with the checks run by hand (`CLAUDE.md`, section 9). One long chat.
- Rhema sessions do not work on the StellaXafe (nwobosi) repository. He takes it live himself.
- When a choice is safer for the client, it wins.

**Messages**
- SMS goes in seconds when WhatsApp reports failed. No consent form at registration: the first message says it is not promotion, and every message can be stopped. No two-way SMS number: SMS says to tell the front desk.
- "Lab results ready" goes only when the whole request is complete.
- Rhema does not do vaccination: its immunisation switch stays off.
- Error reports go to reports@stellaxafe.com.

**Patients, bills and records**
- Baby born is only for a baby born alive; anything else is "Pregnancy ended another way", with no reason and no record of the child. Any nurse, no midwife role. The due list starts 30 days before.
- The Front Desk never changes an amount the doctor set, on a bill or an order. Only a bill needs an amount: a prescription or lab request may go without, and then the Front Desk puts the price (368, 2026-12-24). Whoever prepares a bill can give a discount, also on the preview (367). Every role can see bills.
- Outpatient bills are not filled in by themselves; an admitted patient's bill is.
- A save more than 12 hours after opening a record is refused; the screen sends them to open it again.
- The antenatal card keeps its arrangement and its order of sections.
- New patients: name, date of birth and sex are compulsory. No staff profile pictures.
- Messages between staff: a reply goes to the office, a person can be tagged, own messages can be edited for 15 minutes, plus a General chat.
- Visits: move to another room, Has left, calling the next patient finishes the one before, and open visits close at the end of the day.
- Shifts: the system learns each person's pattern, the admin or matron approves it; default 12 hours; Extend shift works with the person's PIN.

**System**
- Supabase for Rhema, in the hospital's own account. Testing stays in Ireland. The Supabase keys stay as they are at handover.
- Lock screen after 1 hour. Offline: only name, RMC number and phone are kept, scrambled, and wiped at sign out and at 24 hours.
- Poor network: an offline queue, and the hospital's own backup internet.
- Invites: a database rule refuses any new email without a waiting invitation under 72 hours old.
- The human check downloads as soon as the sign in page opens.
- Backup goes to a second Cloudflare account. One AWS account, StellaXafe's, for the uptime watcher.
- Email Routing goes to rhemamedical7@gmail.com until handover.
- Licence: Rhema owns this project's back end; StellaXafe keeps its general foundation.

**Demos and other products**
- Demos never use Supabase. The demos' one red deploy check is left as it is (their `CLAUDE.md`). Pitches use the brand switch, and Automations stays in the menu.
- Pharmacy: customer details are kept by default, and the owner can switch it off. Roles: owner, pharmacist, sales, store keeper.
- SaaS hosting: the 2 live projects in one paid Supabase account, the 2 testing copies in a free one; Cloudflare Workers Paid; email from Resend, then Cloudflare, then Amazon SES.

## Access

- Database: through GitHub Actions with `SUPABASE_ACCESS_TOKEN` (locked to the hospital's project, cannot delete, pause or restore it) and `SUPABASE_DB_PASSWORD`. Sign in settings are changed by hand in the dashboard.
- Cloudflare: `CLOUDFLARE_API_TOKEN` (Workers edit, hospital account) and `CLOUDFLARE_ACCOUNT_ID`. No dashboard link to GitHub.
- Messaging: the Worker uses `PUSH_SECRET`, the same value as `rhema_push_secret` in the database vault. Each messenger function checks it and does one job; none can read a patient file.
- **At handover:** replace the github-ci and Cloudflare tokens with fresh ones, and move Email Routing to an account the hospital controls. Never delete the domain.

## For a developer

`docs/DEVELOPER-GUIDE.md`: what it is, how to run it, the map of the code, how
a change reaches live. Older history: `docs/history/`.
