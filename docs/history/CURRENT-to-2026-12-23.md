# CURRENT.md as it was on 2026-12-23

Kept word for word when CURRENT.md was shortened (Anthony, 2026-12-23: "Yes,
change the checking rule and shorten CURRENT.md"). Search it for the full
story of a request, a decision or a setup. Do not read it whole, and do not
update it. One test phone number was taken out.

---

# CURRENT

Where the RHEMA Hospital Operations System stands. Read this first.
`SESSIONS.md` is the log behind it, and `PLAN.md` is the plan.

---

## ANTHONY'S OPEN REQUESTS

**Read this before anything else in this file, and add to it the moment he
asks for something.** A request moves to `docs/DONE.md` when it is live
and checked, not when it is planned. (Rule from `CLAUDE.md`, section 1.)

### Open (index)

**LIVE 2026-12-16 06:00 WAT: main = 6b9fa12** (the birth time fix on top of the 15 December go-live: births and vaccines, PIN lock on the server, 12 hours, security fixes, error report email). CI, Deploy (smoke test on rhemamedical.app) and Database (live, 0 warnings) all green. Demos synced (demos 3d90ee5: Neon database green; Deploy red only at the known robot-check step).

**Live is e169d85 (2026-12-16, 21:00 go-live):** the PIN on the 7 yes-only
actions (334), Add name for a baby (335), messaging ready for the new number
(337), Lab results ready and the vaccine reminders off Coming soon (338), and
the Vite security fix. Live database 0 security warnings; demos synced
(a8dfbba).
The demos' Deploy is still red at its last step (Cloudflare robot page on
mascap-app.stellaxafe.com); the fix is a Cloudflare setting, his decision.

One line per open request, newest first. "Notes say BUILT" means work was done
but he has not yet confirmed it live, so it is still open.
**The full text, in his words, is in `docs/REQUESTS.md`.** A new request
goes in both: one line here, his words and the notes there.


- 2026-12-21 (Anthony): Rhema do not do vaccination, so for Rhema the immunisation messages stay off; see request 354 (it becomes a switch, still built in full). Rhema have not yet paid anything towards the messaging automation ("they haven't seen the use case yet"). He is thinking Rhema may use SMS and email mainly, because Meta holds about $27 on the card first and takes more from time to time. Decision: put effort into the SMS side first (Africa's Talking on testing), and keep the WhatsApp error 10 fix (Messaging account 1811377863265340 on the system user Rhema Messaging) as a second job; when it works, or fails only on the card, we will know whether the card is the only thing left. Website photos: Franca Okiki, Blessing Femi, Nursing station 1 and 2 are live (verbal agreement from each; the ones who did not want their face shown are the ones facing away).
- 2026-12-22 WhatsApp: Anthony added a payment method on the WhatsApp account and wants to test again. Checked: no code change needed; the WhatsApp first / SMS only choice in Automations decides per message at the moment of sending, and the WhatsApp keys went onto testing with the last deploy (dd0e962). Meta's delivery news is still not connected, so if Meta accepts a message and does not deliver it, the app says sent and no SMS follows. RESULT 2026-12-22, on testing, from his screenshots: WhatsApp ARRIVES now that the payment method is on. At 10:25 the app said "1 sent" and nothing came. He then wrote to Rhema from both test phones (10:26), and at 10:33 "2 sent" and both arrived. SMS also works (MTN arrived 2026-12-21; the Airtel one was never confirmed). His words: "WhatsApp works end to end. So we can mark it now that both WhatsApp and SMS works." He thinks the first one failed because of the 24 hour window. NOT PROVEN: his last message before it was 10:50 the day before, so the window was still open at 10:25, and Meta's rule is that approved templates do not need the window; the new payment method may have needed time. STILL TO TEST before live: a message to a phone that has NOT written to Rhema in the last 24 hours, because that is every real patient (without writing first). HOLD that test until the $27 is on the card: the card on Meta is empty today. Anthony, from running Amara: Meta always takes $27, not a small amount and not just what was used; he then clears the debt by hand, and messages go through as long as the $27 is with them. Never advise "put a little money on it". The director's number waits until that test has passed. The hospital has not paid for the messaging yet. Nothing touched on live.
- 2026-12-21 WhatsApp, later: error 10 FIXED (Rhema Messaging given Full access on the Messaging account 1811377863265340; the same token worked, no new token). Phone Number ID 1527658080434165 is the right value for WHATSAPP_PHONE_ID_TESTING (1811377863265340 is the Messaging account, not the phone). Messages now show "sent" in the app (Meta accepted them) but never arrive on the two testing phones, even after the phone wrote to Rhema first. WhatsApp Manager, template rhema_lab_ready_first (Active, Quality pending, Utility): Messages sent shows "--", and the page banner says "Missing valid payment method ... You won't be able to message customers until you add a payment method". Most likely cause: no card on Meta. Not proven (webhook off, so the app cannot see Meta's delivery news). Added a second testing number in MESSAGES_ONLY_TO_TESTING; a GitHub secret only reaches the Worker on a deploy (re-ran the testing Deploy). Next: Anthony decides on the card (his call, and Rhema has not paid yet); SMS (Africa's Talking) is the main path meanwhile.
- 2026-12-21 SMS: Anthony opened an Africa's Talking account and verified his email (screens: account.africastalking.com, Home shows Sandbox and Teams). Home banner: "During the annual telco freeze ... we cannot register Transactional Sender IDs until 11th January 2027. Promotional Sender ID requests remain unaffected." So the RHEMA sender name (transactional) cannot be registered before 11 Jan 2027; until then SMS goes out under the default sender, which may be blocked by some Nigerian networks (to test). Next: Teams, New Team (a production app) to get the API key and username; record the screens in the Drive platform file for Africa's Talking.
- 2026-12-21 SMS, first results (14:57): the app sent through Africa's Talking (app Rhema Messages, username rhemamedical). Outbox: sender AFRICASTKNG, cost NGN 5.50, status Sent. It ARRIVED on an MTN number, shown as sender ATKNG, with the text including "sends only reminders and check-ins. No adverts". It did NOT arrive on the first test number (number removed), which Anthony says is on another network; likely that network blocks the unregistered sender name (not proven). Until the transactional sender ID is allowed (after 11 Jan 2027) the name shows as ATKNG. Anthony accepts this for now. Delivery reports are not wired (SMS_CALLBACK_KEY missing), so the app shows sms_sent, not delivered. Open: which network the first number is on; promotional sender ID request is open meanwhile (his decision).
- 2026-12-19 WhatsApp test, 5th try: Meta now says "(#10) Viewer cannot access the provided Paid Message Account 1811377863265340". 1811377863265340 is a WhatsApp account's Messaging Account ID. Meaning: the token's system user (Rhema Messaging) has no access to that WhatsApp account, or not enough. Next: his screenshot of System users, Rhema Messaging, Assigned assets; then full control of that account, a new token, WHATSAPP_TOKEN_TESTING in GitHub, redeploy testing, try again.
- 353. Lab screen confusion (2026-12-18, testing the first message): "for somebody that have laboratory role, it's showing me take payments... not showing me button to do the test... one time it showed finished test. You just click finished test and the thing just disappeared... did not even ask any question... What if they... mistakenly click it?... which button do you click to actually put in the values of the test?" Found: his account is Laboratory with the admin tick; takesPayments() (request 213e) gives an admin who does not work with patients the Front Desk's payment list, and Laboratory is not counted as working with patients, so the admin tick wins and the Lab list (Sample taken, Enter results) never shows. Proposed: a Laboratory person never gets Take payment, as with doctor, nurse, matron (his design, needs his yes). The one-tap button is probably "Sample taken" (request 219c, one tap, no window): he wants a confirmation; to check which button made a test disappear. Workaround tonight: open /lab/patient/ by address.
  UPDATE 2026-12-22 (Anthony): "The only person that can take payment is Front Desk and someone that is admin only. Even if the person is a doctor, nurse, matron, but they have admin role, they should not be able to take payment. Laboratory, nobody. Pharmacy, nobody." So Take payment is for the role Front Desk and the role Admin only, on screen and in the database (private.can_take_payment today also lets anybody with admin access take payment). Later, a hospital with an accounts department gets an Accountant role and an Accounting room, all about money: not now. BUILT 2026-12-22 on testing (his yes given): migration 20261222090636_payment_front_desk_and_admin_only (private.can_take_payment now role front_desk or admin only), test 100, screen rule takesPayments in roles.ts, check scripts/screens/payroles.cjs. Moves to DONE when live and checked.
- 358. Patient details lock (Anthony, 2026-12-22): "details like the name, the date of birth, phone number cannot be edited" once the patient's file is saved, except in a grace time to correct a mistake ("within 30 minutes, or you can make it 1 hour"). A phone number can be ADDED and made the primary number; messages go to the primary. For Rhema and for amaraMED. Joins the next go-live. BUILT for Rhema 2026-12-22 with 1 hour, his yes on the SQL the same day ("Yes on the data base changes"), so it went to testing (`20261222112841_patient_details_lock.sql`). Not live: waits for his word. amaraMED gets it when its patients part is built (there are no patients there yet).
- Found 2026-12-22 by the layout check, not fixed: Admin, Settings, Immunisation, the words "Automations →" inside the sentence are 16px high, too small to tap comfortably. Already live. Small fix: give the link its own line and height.
- 359. Messages by hand on WhatsApp, without paying (Anthony, 2026-12-22): connect Meta's webhook (the address Meta sends patients' messages to) so a patient who writes first can be answered by hand and sent files, "send from the system or send from their device" (receipt, bill, medical record...), each person only what they already have access to. LATER, "Just record this first."
- 357. One app, different editions chosen at registration (Anthony, 2026-12-22): "it becomes one app, but on registration, depending on what you choose, that's what you get to see... if you choose pharmacy, there's no way you will ever be able to see the entire hospital." Choices: Clinical (the full hospital platform, as Rhema); Pharmacy only, either as a separate pharmacy shop (inventory and the pharmacy side only) or inside a clinic (with a Doctor role who writes prescriptions); Laboratory only, either a separate laboratory (only the lab side) or inside a clinic (with a Doctor role who requests tests). Tight: a pharmacy account can never open the hospital parts. Same idea as the Immunisation switch, reusing this app. Same thing as AmaraMed (request 341, which speech to text wrote as "MDRB") and the pharmacy plan part 4b (request 304). READ 2026-12-22: stellaxafe-pharmacy keeps many businesses apart in the database and has sign in, staff and the medicine list (steps 1 and 2 of 7), not online; it has no stock, sales, doctor or lab yet. Rhema holds one hospital only (72 tables, none carries which business it belongs to). PLAN AGREED 2026-12-22 ("Your plan is good. You can start... take it one step at a time. Make sure the rules, everything is cool"): build AmaraMed on the pharmacy project's foundation, bring Rhema's parts across one at a time (1 registration, 2 pharmacy shop, 3 clinic pharmacy with doctors, 4 laboratory, 5 full hospital last), Rhema stays its own build. DECIDED: it is a setup, not a sign up; the setup fee is why. A place is opened only with an invitation code StellaXafe makes (the StellaXafe AI method); the code is spent within 24 hours of being used and never works again. Whoever sets the place up is an admin automatically, can invite staff and other admins, and an admin can remove the StellaXafe person afterwards. When Rhema's screens come across they may be made simpler: many buttons grouped into a drop down, panels that open on a tap instead of all showing at once. That is for AmaraMed, not for Rhema. STEP 1 BUILT 2026-12-22 (pharmacy repo, feature branch, not online): the setup page, single use setup codes, the five kinds of place and their locks in the database; only the pharmacy shop can be opened so far. 36 database tests, 24 step walk through on a real local Supabase, all passed. CHANGES HE ASKED FOR (2026-12-22, after seeing it): setup code alone on the first screen; the code is redeemed once, no 24 hours; then email, email code, name and place; a half finished setup carries on from any phone by signing in with the email; 3 wrong codes, wait 30 minutes; an admin can remove anybody, or themselves, always with the PIN; a person is their role first (doctor with admin access), and Admin only when they have no other role, as in Rhema; the name is written amaraMED. AFTER 358. He has not yet said yes to the SQL. GitHub paid, he says: checks may run again.
- 354. Immunisation stays built, and becomes a switch (Anthony, 2026-12-21, correcting the earlier note that it is not needed): "all those questions relating to immunization, bedtime reminders... we are going to still build them complete. But if the immunization reminder is turned on, then the parts where it is required to fill the form in the antenatal turns on... If it's switched off, it stays off... this is not just for Rhema, we are still reusing it, so the hospital that needs it will have it switched on." So: one switch for immunisation. On: the vaccine messages work and the vaccine parts of the baby and antenatal records show. Off: both stay hidden. Pregnancy tracking stays on either way. Rhema starts with it OFF. Confirmed 2026-12-21: only what is for vaccines alone goes behind the switch (the vaccine messages, the vaccine reminders on screen, and the vaccine part of the baby and mother records); anything that also serves another feature stays on (pregnancy tracking, the births, the baby record itself). A reminder on a screen can be cancelled by staff, and once cancelled it does not come back. BUILT 2026-12-21 on the feature branch and local checks (not live): his yes to the SQL batch given the same day. Migration 20261221141816_immunisation_switch (table feature_switches, set_feature door for the admin, the vaccine doors and the vaccine reminders refuse while off), undo file, test 098 (and 087 now switches it on first). Screens: Admin > Settings has the Immunisation switch with a confirmation window; the Vaccines tab, the baby's Vaccines section and the two vaccine messages in Automations are hidden while off. Rhema starts OFF. The antenatal form has nothing vaccine only. Mutation proof: 13 breaks, all caught. Checks run: verify, local database, click-through, visible, window fit, align (admin). Left: push to testing so the testing database takes the migration, use it there, then live at 21:00.
- ANSWERED 2026-12-22, the hold on 355 and 356 is over: the doctor says "medicine given is okay, no need to name the individual drugs or individual lab test". Anthony: "the screenshot he used to send is what he wants to be able to print, he also wants the front desk to be able to print it for the patient." The printed bill now ends as the preview does (paid since admission, other bills in this stay, balance), for the doctor and the Front Desk. On testing. It goes live only when Anthony says go live: "don't touch anything on the live site yet" still stands.
- 360. The website's Facebook button opens the hospital's Facebook page (Anthony, 2026-12-22). In rhema-website, on web-testing first. Instagram removed from the website: "They don't want to use Instagram" (Anthony, 2026-12-22). Do not add it back or ask for its address.
- 355. Print the bill's breakdown, apart from the payment receipt (Anthony, 2026-12-21, voice note from the director): "when you give people a bill, they don't want to see the total amount, they want to see how the amount added up to the total. They want to see all the items... I'm able to print the bill at each step, the preview... there are two receipts. You can print the bill receipt, then the payment receipt is different." Today he screenshots the bill on his phone and prints that. A printer goes in the reception in December or January, with a UPS so the system stays on. The front desk sees only the amount when the bill reaches them, so the breakdown is printed before it is sent. He wants to start using discharge and billing from January. DECIDED 2026-12-21: his yes to the read back. The bill breakdown can be printed by whoever sees the bill (the doctor while making it, and the Front Desk), at each step, and again after the receipt; the Front Desk decides whether to give the patient the breakdown or only the receipt; no more screenshots. Two papers: the bill (all lines, discount, total) and the payment receipt (what was paid).
- 356. A discount when taking payment (Anthony, 2026-12-21): "after we send them the bill, when the patient comes and begs, we remove something for them... there should be a place where we can put the discount... by the time they are taking payment, they take the appropriate payment." Today the patient who pays 40,000 of 45,000 shows a balance of 5,000, and he writes off the debt before he can discharge. DECIDED 2026-12-21: a Discount box on the bill, typed in Naira, with the percentage of the total shown beside it, like a coupon code box. Only somebody with admin access gives a discount; the Front Desk cannot. It is part of making the bill (no new PIN step). The Front Desk sees the discount and only collects what remains. It is not a debt. BUILT 2026-12-21 on testing, HELD from going live (his word: first show "Medicines given" as it is, then ask the doctor whether each medicine's name should show on the bill breakdown; only then finish and go live). Design: the discount is set by an admin on a bill that is not paid yet (patient page, Bills), not in the doctor's form, because only a doctor or the matron makes bills and an admin cannot. Typed in Naira, the percentage shows beside it, Save or Remove discount; must be below the total. The Front Desk sees the total, the discount, the percentage and To pay, and pays the amount after the discount. Migration 20261221191949_bill_discount (columns on bills, set_bill_discount for admins, private.bill_total; the stay statement, stay balance and both debts functions use it), undo, test 099 (6 sections), break tests all caught. Print bill: button in the bill preview and after sending, on each bill in Bills and Bills to pay, and on the payment receipt page; it prints its own paper (letterhead, lines, discount, to pay), apart from the receipt.
- First WhatsApp test (2026-12-18, 22:14): Send now said "0 queued, 2 not_reached". Found: the app sent the 👍 👎 buttons but the templates were approved without buttons, so Meta refuses every one; then the SMS fallback failed too (reason not shown). Fixed on testing (39eec65): no buttons in the message, and on testing the line now names the reason. The 2 messages already failed are finished; a new lab result is needed to test again. Still to rule out: the payment method on Meta, and both numbers on MESSAGES_ONLY_TO_TESTING.
- Second try (23:37): the screen said "not set up" because the new reason line held "SMS not set up" and the screen matched those words; fixed (screen reads only the start of the line). Known now: SMS keys are not on testing (SMS_*_TESTING missing), and the WhatsApp refusal code is still to be read. Next test: Anthony saves a new lab result, presses Send now once, sends the line.
- Third try (2026-12-19 08:04): "not on the allowed list". Cause: the testing list was compared letter for letter with the 234 form, so a list written 080... or +234 ... never matched; no message ever reached WhatsApp. Fixed (1ae2600, 6e18a85): numbers match however written. CI on 6e18a85: the sign in browser test timed out at "She calls the patient in; a refresh keeps it" (not touched by this change; passed on b59fd09); look at it before go-live.
- Handover for the next session: docs/HANDOVER-2026-12-19-next-session.md.
- Fourth try (2026-12-19 09:13): "WhatsApp 10; SMS not set up". The message now reaches Meta. Meta error 10 = the app has no permission for this action: the token (system user "Rhema Messaging", app "Test app") cannot send for this number. Check from his screenshots: the system user has the WhatsApp account with full control, the token has whatsapp_business_messaging, the app is linked to the WhatsApp account; then a new token into WHATSAPP_TOKEN_TESTING. The reason line now also shows Meta's words. Template messages do not need the 24 hour window.
- 352. Birthday wish (2026-12-18): first asked for a WhatsApp card. DECIDED 2026-12-18: no WhatsApp marketing template, "if it's going to be a marketing, no need, because the money will be too much. Let's just use text message." The birthday stays SMS only. Then asked: a birthday email with a card design for patients who gave an email, "sending email with a card design is easier". Said back in chat, waiting for his yes and for every time or only when the SMS fails (suggested every time). Needs a SQL batch to show first. Note from him 2026-12-18: the birthday SMS and email go to the patient's own phone and email; for an antenatal patient that is the mother's, because she is the patient. CONFIRMED 2026-12-18: plan right (SMS stays, email with a card for patients with an email, through Resend). Cap: at most 50 birthday emails a day (Resend free tier is 100 a day; staff email codes use under 10, the rest stays for other uses). On a busy day, antenatal mothers and babies born in the hospital go first, then the others. SMS has no cap (paid per message). Patients with no email get the SMS only. DECIDED 2026-12-18: the email given at registration is used, with a line at the bottom to tell the front desk to stop it; above 50 in a day the extras get the SMS only and nothing carries over. Next: write the migration, show him the SQL batch, then build the email and the card. Also: one vaccine template was submitted as English (IRL), not English; the app asks for en, so it must be submitted again as English; the list showed 14 of 16 templates; validity times he set: 1, 3 and 6 hours, to check against what the server sends. 2026-12-18 evening, his yes on the SQL batch: migration 20261218170520_birthday_email.sql is ON THE TESTING DATABASE (0 security warnings): table birthday_emails, cap 50, fill, claim, done, 3 messenger doors; plus the birthday SMS no longer goes on the day of birth, and vaccine_tomorrow's first template is now rhema_vaccine_tomorrow_first_b (the first was English (IRL); he submitted the _b one in English). NOT YET BUILT: the Worker sending the email through Resend, and the card design. Not live: goes with the next go-live.
- 351. Keep a record in Drive of every hand setup on another company's platform: one file per platform in the folder "11 - Platform setup steps, checked from real screens"; at the end of each session the file is updated (new version, old one trashed); screens come from his screenshots (2026-12-18). BUILT 2026-12-18: folder and files made (00 how it works, Meta, GitHub, Google Cloud, Cloudflare, Neon, Supabase), the rule is in CLAUDE.md section 6 and in his Drive file 00 (rule 14). Keep updating it each session.
- 337/339 messaging, 2026-12-18: Meta number Connected; system user Rhema Messaging made with Messages on the Rhema number and Test app on the app; token and phone number ID are in GitHub as WHATSAPP_TOKEN_TESTING and WHATSAPP_PHONE_ID_TESTING. Left: WHATSAPP_APP_SECRET_TESTING, WHATSAPP_VERIFY_TOKEN_TESTING, MESSAGES_ONLY_TO_TESTING (his phone, 234...), the 16 templates in WhatsApp Manager, and the webhook (one address per app, now pointing at Amara: needs a safe way before Rhema's is switched on).
- 329. Encrypt (a) the phone's copy of patients, (b) the monthly Drive copy with a monthly password got by the admin through email code then PIN; more from him on (b) (2026-12-15). NOT BUILT, recorded only. 2026-12-17 his detail for (b): each month has its own access key; the admin asks for it with an email code, then the PIN, searches for the month, copies that month's key, and any document opener in Drive asks for the key to open the file. Not this week (save usage); after Rhema's visible work
- 339. Live keys first; test on live: he messages the hospital's number first, answers from Messages, then a made up patient for himself, a made up due date, send one utility template inside the free 24 hours, then the made up data is cleaned up (2026-12-16). Paused until the new number is approved; he will say when (2026-12-17)
- 340. The website run from the app: Admin, Website: testimonials, and the changeable parts of the website (photos, times and so on); a link to the social media posting platform he sets up for the matron (one upload goes to Facebook, TikTok, Instagram); TikTok links shown with their picture in Testimonials and in a "what is happening at the hospital" section (2026-12-16). 2026-12-17: connect the existing web.rhemamedical.app through the Worker; editable: phone numbers, departments, address, add and remove photos in a section (sections cannot be removed, only edited); Website is its own folder in the app; a free posting platform (the one starting with B, research it); a consent checkbox for social media video in the antenatal record, beside the operation consent. ORDER: 1) the posting platform button and the video links on the website, 2) the website editing. Must show something by Saturday 19 Dec. 2026-12-17: slice 1 BUILT and on testing (Menu, Website: Open Buffer, video links in Testimonials and Life at the hospital, written testimonials; Consent to video for social media in the antenatal record; the website reads them from the app's Worker). Left: live at 21:00, then slice 2 (phones, departments, address, photos)
- 223. ON HOLD (2026-11-23): eye comfort (a warm paper look, larger text, dim inside the app, light by day and dark at night, a rest reminder). Research done 2026-11-19; the nurse who raised it likes the dark screen.
- 342. Download our data includes the newer tables (Anthony, 2026-12-17: "you talk about download our data. It does not include the newer tables yet. So what should you do to that?"). His yes 2026-12-17; built (migration 20261217112452, test 096), on testing. Goes live at 21:00.
- 343. One Supabase subscription for all his projects, each with its testing copy (2026-12-17). Researched: $25 a month per organization, $10 credit covers 1 small project, each extra small project about $10 a month. Answer sent. Note: Rhema's database is in the hospital's own account (CLAUDE.md section 13), so it stays there unless he decides otherwise. 2026-12-17 later: only his 2 big tenancy projects would ever pay; small hospital projects stay free (GitHub wakes them). His idea: the 2 live projects in one paid organization, the 2 testing copies in a free one. Answer sent: possible, within the free limit of 2 active projects per Owner or Admin.
- 344. AWS pay as you go instead of Supabase and Resend, with Cloudflare (2026-12-17): question answered (Supabase gives no email service for real use; Amazon SES can replace Resend for cents; moving the database off Supabase is a rebuild). Waiting for his decision. 2026-12-17 later, his point: Cloudflare has its own email. Checked: Cloudflare Email Service (public beta) needs Workers Paid ($5 a month per account), 3,000 emails included, then $0.35 per 1,000; it can send from the Worker and over SMTP (for Supabase sign-in). He has Workers Paid planned for the Amara TV project. Resend checked: Free stops at 3,000 a month or 100 a day and never charges; Pro is $20 a month for 50,000. He leans to keeping Resend.
- 347. Messages from patients get a place of their own (2026-12-17, NEXT WEEK, record only): out of Automations, either behind the hamburger menu or at the top of Messages, above the general messages, so it is seen. It holds what patients send back: from WhatsApp and from Email, each in its own section. No SMS section (SMS does not come back to us now that the SMS says "tell the front desk"). Email needs the hospital's address to receive mail (Cloudflare Email Routing receives for free).
- 348. Automations, a breakdown for each kind of message (2026-12-17, NEXT WEEK, record only): tap a kind (for example Antenatal reminder) and see how many were sent, how many arrived (by WhatsApp or by SMS), the replies, who stopped them, and which patients they went to, so billing can tell what each patient's messages cost. The cost per message is set by him (he measures it and says the figure). Each kind shows what it cost; a place shows the total spent on messages for the month. Opus for the money parts.
- 349. The SaaS messaging allowance (2026-12-17, record only, for 341): each customer on the standard subscription gets about 1,000 messages a month (WhatsApp or SMS). Over that, they are asked to buy a bundle priced at three times its cost (1,000 costing 10,000 naira is sold for 30,000), or the extra is charged to their own card. We pay the providers up front, so the figure they see is an estimate.
- 350. A tab with more than 4 buttons turns into a drop down (2026-12-17, record only): it is more organised. Admin has 4 or 5 and still looks clean, so it stays. Tidy any other place where it looks crowded.
- 346. Home: extended shifts as ONE line, not red cards that block the screen; a tap opens a section of its own listing who extended (2026-12-17: "it should have just been one line... Staffs who extended their shift. Then when somebody click it, it opens a different section entirely... Shouldn't block the screen"). Many staff work round the clock, so "Back before their rest was over" fires for people like Okiki Franca. BUILT 2026-12-17, on testing: Home shows one line (and one calm line for patterns to approve) that opens /shifts/, where Decide, Allow, End shift, Approve and Change are. The rule itself (rest hours, 12 hour default) is his design, not touched; for people who work round the clock he may want a per person choice, to ask him.
- 345. Email: Resend first, Cloudflare Email Service when Resend's daily or monthly limit is reached (Anthony, 2026-12-17: "once recent is exhausted any day, it switches to Cloudflare... to keep costs really low"). Answered: possible; needs Workers Paid on the same Cloudflare account as the Worker. Waiting for when to build.
- 341. AmaraMed: one SaaS for hospitals, clinics, pharmacies and labs, one place to host (AmaraMed, Amara Pharm, Amara Labs); on sign up pick what it is for and the app scopes itself; no doctor added means no prescribing or lab requests, only dispensing or running the lab; premium glass look. RECORD ONLY (2026-12-17). 2026-12-17 later: the SaaS is the same system scoped, as tenancy (many customers on one setup), with the same messaging; a customer who can afford it gets their own complete build in the demo shape; the demos get updated too; at about 10 customers, approvals with the NCC and registrations. Start once Rhema is finished (aim Monday or Tuesday 21 or 22 Dec). Sign in with Google and with Apple on the SaaS, so sign-in codes do not use up the free emails (2026-12-17); Apple needs the Apple Developer Program, $99 a year, a D-U-N-S number for a company. Email order he is weighing: Resend free, then Cloudflare's 3,000, then Amazon SES.
- 337. Messaging ready before the new number: Meta refused the first number after 12+ hours, so a new number is coming. Before then: everything set up (templates written, the secrets list, anything that runs on a timer) so that once Meta approves the number it is live within 24 hours. Test before the card: he messages the hospital first from his phone (opens the free 24 hour window), answers from the Messages screen; or he registers his own phone as a patient on testing with a made up date, messages first, and we fire the reminder (2026-12-16). Done 2026-12-16 on testing: the 16 templates written (docs/WHATSAPP-TEMPLATES.md), every key now a GitHub secret the deploy puts on the Worker (testing refuses keys without MESSAGES_ONLY_TO_TESTING), Send waiting messages now on testing only, the 24 hour list in docs/MESSAGING-PLAN.md section 8. The live timer was already built. Left: the new number, his GitHub secrets, the card, the SMS company
- 331. Switch off the workers.dev addresses if nothing uses them (2026-12-15). Found: the Deploy smoke test uses the workers.dev address (deploy.yml, step deploy, url); change that first
- 332. WhatsApp account for the hospital: guiding him from his screens; today only register and verify the number (2026-12-15). 20:07 WAT: Meta says the number is still in use by another WhatsApp account, after that account was deleted; he waits until tomorrow and tries again. 2026-12-16: still refused after 12+ hours; he is getting a new number (request 337)

- 313. Always test my own work by myself; the align skill from the Drive (file 10) into this repository, run every time, improving, so every session uses it (2026-12-11). HIS YES 2026-12-11: "go ahead with the plan"
  - Built and pushed to the feature branch: the align skill, the measurer, the walk over every screen (4 widths, light and dark), CLAUDE.md section 5. First whole walk: 136 faults; 84 were the measurer misreading, now fixed. 52 real faults wait for his yes, because he would see the change:
    1. Typing boxes are 42px tall and the pick buttons beside them 45px (Register, Edit, Old file, record). One fix in the shared style: make them one height. HIS ANSWER 2026-12-11: "Yes".
    2. A button label that wraps to two lines makes it taller than its neighbour: "Save consultation" at 320, the vitals boxes at 320, "Pick or type" at 320, "Choose the local government" at 1280. HIS ANSWER 2026-12-11: "Yes".
    3. On Admin at desktop width, cards side by side are different heights (Staff and "Tap a name", Invite and Invitations, Rooms and Add a room, Data, Prices). HIS ANSWER 2026-12-11: "Make them same".
- 314. After 313: put Rhema's testing skills and rules that StellaXafe needs into the StellaXafe repository, self-improving, so the StellaXafe session can use them to test its own work (2026-12-11)
  - Built 2026-12-11 on StellaXafe branch `claude/self-check-from-rhema`, merged into its `testing` (a82f9ab): skill `self-check`, one list of screens, visible, contrast, window fit and click through checks, the four align measurer fixes. Visible and window fit run in its `npm run flow`. Waiting there for his decision: its brand green as text in the light theme is 2.8 to 1 (written in its docs/state/OPEN.md). The contrast check's colour mixing fault was found there and fixed in Rhema too.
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
- Ways of working (Anthony, 2026-12-22, after reading the Opus 5.6 article): (1) Checking stays full every time (section 5). (2) Big builds such as request 357: read, say it back in short words, wait for his yes, build in slices. (3) A fresh second agent reviews the day's diff before every 21:00 go-live. (4) While working: one plan line, then the result.
- **Hosting plan for his SaaS platforms (Anthony, 2026-12-17):** the 2 live SaaS projects in one paid Supabase account ($25 + $10), the 2 testing copies in a separate free account; Cloudflare Workers Paid $5; email: each platform its own free Resend account, then one Cloudflare account, then one Amazon SES account as the last resort for both. A third, high volume platform starts in the Rhema shape (Supabase and Cloudflare), built so it can move to AWS. StellaXafe Technologies Limited (registered limited company) gets one D-U-N-S number for Apple and Google Play.
- **Plan for the coming days (Anthony, 2026-12-17):** finish messaging today if the number allows; he sets up the matron's Buffer account with her tomorrow or so; all of Rhema done by Monday or Tuesday; then the SaaS (341).
- **This week (Anthony, 2026-12-17): save usage.** About 19% of the week is left. Small steps, the important things first. By Saturday 19 December at the latest, show something working: the website connected to the app (340) and at least one message (337, once the number is approved). Nothing wakes the session on its own.

- Error reports go to reports@stellaxafe.com (GitHub secret ERROR_REPORT_EMAIL, he adds it when his network allows), 2026-12-15.
- **Births: Baby born is only for a baby born alive; anything else is "Pregnancy ended another way", no reason, no records of the child. No midwife role: any nurse. The due list starts 30 days before the due date; Baby born shows at any time while she is expecting (2026-12-15, request 326). The due date shows as days left and the probable date, worked out as the nurse types** (Anthony, 2026-12-15, requests 324 and 325).
- **Lab results ready message goes only when the whole request is complete** (Anthony, 2026-12-15, request 322: "A result that's not complete doesn't go to the front desk, it is only recorded"). A part sent with the rest to come sends no message to the patient.
- **SMS company: Africa's Talking** (Anthony, 2026-12-14, request 319).
  - No two-way SMS number (Anthony, 2026-12-17: "the SMS message change to tell the front desk so we don't pay for extra"). Every SMS ends "To stop these messages, tell our front desk."; the front desk switches messages off on the file. STOP on WhatsApp still works.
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
