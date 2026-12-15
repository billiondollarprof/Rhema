# Load test and attack test: report

Request 327, 2026-12-15. Written so it can be reused when the system serves
more than one hospital (multi-tenant: one system, many hospitals, each seeing
only its own data).

Everything here ran on **throwaway copies**: a local Supabase started for the
test, with made up staff and made up patients, then thrown away. Nothing
touched the testing or the live database, and no real patient was used.

---

## 1. The short answer

- **500 staff at once, with 50,000 patients:** it held, with nothing lost from the database, but it **failed our own speed limit** on the test machine. The middle answer took 0.4 to 0.8 seconds, the slowest 5 in 100 about 2 seconds (the limit is 1.5), and 24 of 26,297 calls failed (under 1 in 1,000). The test machine had only 4 processors, and it ran the database and the 500 made up staff together, so it topped out at about 200 calls a second. With 50 staff on the same machine, every answer came in under 0.05 seconds.
- **Attack test:** three agents attacked the Worker, the app and the
  database. They found **no critical fault and no fault that lets an
  outsider in**. They found 2 high faults, both needing somebody who
  already holds a staff phone, and a list of medium and low ones.
- **Fixed already, on testing:** 7 faults in the Worker and the app.
- **Fixed and proved, waiting for Anthony's yes (SQL):** 3 faults in the
  database.
- **Waiting for Anthony's decision:** 12 points that change his design,
  patient data storage, or cost money.

---

## 2. What was tested

| Test | How | Result |
|---|---|---|
| Error reports by email (327a) | The daily check now emails the list of faults from staff phones | Built and on testing. Needs one GitHub secret, `ERROR_REPORT_EMAIL` |
| Load: 500 staff, 50,000 patients (327b) | `scripts/load-test.sh` with `STAFF=500 PATIENTS=50000 DURATION=120` | See section 3 |
| Attack on the Worker (327c) | An agent read every door of the Worker and tried to get past it | Section 4.1 |
| Attack on the app (327c) | An agent attacked the app in the browser: device storage, sign in, the lock | Section 4.2 |
| Attack on the database (327c) | An agent tried, as each staff role, to read or change what it must not | Section 4.3 |
| The earlier load test (292, 2026-12-07) | 50 staff, 5,000 patients | 14,496 calls, 0 failed, slowest 5 in 100 under 8 ms |

---

## 3. Load test: 500 staff, 50,000 patients

Run on 2026-12-15, on a test machine with 4 processors and 15 GB of memory,
running the whole Supabase and the 500 made up staff on the same machine.
Each made up staff member signs in, then taps without stopping for 2
minutes, waiting 1 to 3 seconds between taps.

**500 staff, 50,000 patients, 131 seconds:**

| Call | Calls | Middle | Slowest 5 in 100 | Slowest | Failed |
|---|---|---|---|---|---|
| Home: counts | 5,421 | 759 ms | 2,573 ms | 8,070 ms | 0 |
| Home: open queue | 5,421 | 382 ms | 1,919 ms | 6,690 ms | 0 |
| Patients: list | 5,421 | 427 ms | 2,055 ms | 5,584 ms | 0 |
| Open a record | 2,758 | 375 ms | 1,895 ms | 5,089 ms | 9 |
| Still here signal | 5,421 | 359 ms | 1,876 ms | 6,780 ms | 9 |
| Register a patient | 929 | 390 ms | 1,978 ms | 5,080 ms | 3 |
| Send to a room | 926 | 361 ms | 1,753 ms | 3,629 ms | 3 |

26,297 calls, 201 a second. **Result: failed our limit** (slowest 5 in 100
under 1,500 ms, and no failures). The 24 failures were "fetch failed": the
machine refused a connection while it was full. None was a wrong answer
or lost data, and in the app a refused save waits in the outbox and is
sent again.

**The same machine, 50 staff and 5,000 patients, 64 seconds (baseline):**

| Call | Calls | Middle | Slowest 5 in 100 | Failed |
|---|---|---|---|---|
| Home: counts | 1,483 | 6 ms | 12 ms | 0 |
| Home: open queue | 1,483 | 7 ms | 12 ms | 0 |
| Patients: list | 1,483 | 9 ms | 15 ms | 0 |
| Open a record | 743 | 5 ms | 9 ms | 0 |
| Still here signal | 1,483 | 4 ms | 8 ms | 0 |
| Register a patient | 254 | 6 ms | 52 ms | 0 |
| Send to a room | 254 | 4 ms | 41 ms | 0 |

7,183 calls, 112 a second. **Passed.**

### What this means

- **The slowness comes from the machine's size, not from the app's
  design.** With 50,000 patients the answers stayed fast until the machine
  ran out of processor. 10 times the staff did not make each answer 10
  times slower: the calls simply queued.
- **The test is much busier than real life.** A made up staff member taps
  every 1 to 3 seconds for 2 minutes without stopping. A real nurse opens
  a screen every half minute or so. So 500 real staff make roughly a third
  of the calls of this test, about the level the 50 staff baseline handled
  in under 0.05 seconds.
- **For a hospital of 500 staff,** plan on a bigger database machine than
  the free plan gives (the free plan's machine is smaller than this test
  machine). That means Supabase Pro with a larger compute size, which
  costs more each month. Check Supabase's price page on the day, because
  prices change.
- **Rhema today (15 to 50 staff) has plenty of room** on the free plan.

### What the load test found on the way

1. **A bulk import must be done in batches.** Putting 50,000 patients in
   with one statement failed with "out of shared memory". The double tap
   guard (`private.refuse_double`) takes one small lock per row, and one
   statement can only hold so many. Normal use adds one patient at a time,
   so staff never meet this. But **moving an old patient list into the
   system must be done 2,000 at a time** (the load test now does this).
   For multi-tenant: every hospital that brings an old list needs the same
   batching.
2. **The sign in limit is per internet address.** Supabase allows 30 sign
   ins and sign ups per 5 minutes from one address. A hospital where every
   phone shares one internet connection could hit it at a shift change
   with 500 staff. The throwaway copy raised it for the test only. On live
   it is a setting in the Supabase dashboard (Authentication, Rate limits).
   For 15 to 50 staff it is not a problem today.
3. **The throwaway copy needs a long life.** The first run broke because
   the test machine stopped Docker after 30 minutes. That was the test
   machine, not the app.

---

## 4. Attack test: every fault found

Severity: **high** (real harm, but needs a staff phone), **medium**, **low**.
No critical faults were found.

### 4.1 The Worker (the small server in front of the app)

| # | Fault | Severity | What happened |
|---|---|---|---|
| W1 | The SMS callback key was compared in a way that leaks timing | Medium | **Fixed** (a safe comparison, `worker/src/secrets.ts`) |
| W2 | The SMS callback key sits in the address, so it is in Cloudflare's logs | Medium | Decision: rotate the key now and then, or move it to a header |
| W3 | One shared push secret also opens the messaging functions | Medium | Decision: a separate secret for messaging |
| W4 | An alert could be sent to any https address | Medium | **Fixed** in the Worker (only Google, Mozilla, Apple, Microsoft push services). The database half is in the SQL fix |
| W5 | The WhatsApp check token was compared in a way that leaks timing | Low | **Fixed** |
| W6 | The error door took calls with no site named | Low | **Fixed** (refused now). A rate limit rule is a Cloudflare setting |
| W7 | A Meta message could be sent twice by a replay | Low | Noted. Harmless today |
| W8 | Uploads have no limit per person, and leftover files are not cleared | Low | Decision |
| W9 | The workers.dev addresses are still open | Low | Decision: switch them off in Cloudflare |
| W10 | A record email goes to whatever email is on the record | Low (insider) | Decision |

### 4.2 The app (on the phone or computer)

| # | Fault | Severity | What happened |
|---|---|---|---|
| A1 | The PIN lock is kept only on the device. Somebody holding an unlocked staff phone, who knows how to open the browser's storage, can switch the lock off | High | Decision: check the lock on the server too. It is Anthony's design |
| A2 | Up to 3,000 patients' registration details are kept on the device without encryption, for offline use | High | Decision: encrypt the device copy. It changes how patient data is stored (NDPA 2023) |
| A3 | The offline outbox and the list of offline views are not encrypted, and not wiped at sign out | Medium | Decision, with A2 |
| A4 | The device's encryption key sits next to the data | Medium | Limit of any web app. Noted |
| A5 | Alerts could keep coming to a device after sign out | Medium | **Fixed**: when the last person signs out, the device's alerts end |
| A6 | The server has no time box on a sign in | Medium | Decision: a Supabase setting (sessions end after, say, 12 hours) |
| A7 | Sign in links use the older link style (implicit flow) | Low | Decision: move to PKCE (a safer sign in link) |
| A8 | Locking one tab left other tabs open | Low | **Fixed**: a lock in one tab locks every tab |
| A9 | A fault report could carry a name typed on the screen | Low | Noted |
| A10 | Small header settings (inline styles, COOP header, one redirect) | Low | Noted |

### 4.3 The database

| # | Fault | Severity | What happened |
|---|---|---|---|
| D1 | A clinician could clear somebody else's void (bring a struck out entry back), or void with no name | Medium | **Fixed and proved, waiting for yes** |
| D2 | A new entry could carry its own date, so it could be backdated | Medium | **Fixed and proved, waiting for yes** |
| D3 | Marking an offline save can reach back 30 days | Low | Noted: phones can be offline for days, so it stays |
| D4 | An admin can change a staff role without a PIN | Low | Decision |
| D5 | An alert device could be any https address | Low | **Fixed and proved, waiting for yes** |
| D6 | The queue can be changed directly, not only through "move patient" | Low | Stays: the app itself changes the queue this way |
| D7 | Opening antenatal details writes no activity log line | Low | Decision (changes a function he built) |
| D8 | Every role can see the patient list; every staff member can read bills | Design | His decision, flagged for NDPA |

---

## 5. The fixes, and how each was checked

### On testing now (code only)

- `worker/src/secrets.ts`: one safe comparison for every secret (W1, W5).
- `worker/src/push.ts`: alerts only to real push services, with a 10
  second time limit (W4).
- `worker/src/errors.ts`: the error door refuses a call that names no site
  (W6).
- `web/lib/auth/session.tsx`: a lock in one tab locks every tab (A8).
- `web/lib/attention/push.ts`: the device's alerts end when the last
  person signs out (A5).

Checked by: 104 Worker tests, new tests for each fix, and `npm run verify`
(format, lint, types, unit tests, Python checks, build), all green.

### Waiting for Anthony's yes (SQL)

Migration `20261215045139_void_and_time_guard.sql`, with its undo file and
test file `088_void_and_time_guard.sql`:

1. A void can never be changed or taken back (D1).
2. A void is made only in the signed in person's own name (D1).
3. A new entry gets the database's time, and cannot arrive voided (D2).
4. A device for alerts must be a real push service (D5).

Checked by: every migration and every test on a local database, then the
undo and redo. Then the fix was **broken on purpose 8 ways**, and the tests
caught all 8.

---

## 6. The scorecard, updated

Against large hospital and health platforms, marked out of 10.

| Area | Before | Now | Why |
|---|---|---|---|
| Security design | 9 | 9 | Every table has RLS, the double tap guard, the activity log. The attack found no way in from outside |
| Speed | 9 | 8 | Fast for 50 staff (under 0.05 seconds). 500 nonstop staff on a 4 processor machine slowed to 2 seconds: a bigger database machine is needed at that size |
| Testing before release | 9 | 9 | 88 database test files, break-on-purpose checks, one command for all |
| Backups | 8 | 8 | Daily, checked |
| Watching the live system | 6 | 8 | The AWS watcher emails every 5 minutes if the site is down, and the daily fault report now emails too |
| Independent proof | 4 | 5 | An attack test now exists and is written down. No outside auditor or certificate yet |

**Overall: about 8 out of 10** against the big platforms, and 9 on
discipline. The gap is independent proof (an outside audit or a
certificate), not the build itself.

---

## 7. Questions answered

**Does Cloudflare have a monthly plan, and would paying give us this?**
Yes. Pro is about 20 to 25 US dollars a month per domain, Business about
200 to 250. They add a stronger web firewall, more rules, bot protection
and image tools. They do not give ISO certification. Cloudflare itself holds
ISO 27001, but that covers Cloudflare, not this system.

**What would ISO certification take?** ISO 27001 is a certificate for the
company's way of handling information, checked by an outside auditor. It
needs written policies, a risk list, staff training, and a yearly audit. It
costs money for the auditor; the build itself is already close to what
they ask for.

**Did agents attacking the platform help?** Yes. They found 2 high, 9 medium
and many low faults that the normal tests did not, because normal tests
check that the right person can, and attackers look for the wrong person
who also can. It should be repeated before each big release, and for
multi-tenant, with one agent trying to read another hospital's data.

**Are free tools enough?** For one hospital of 15 to 50 staff, yes: the
50 staff baseline answers in under 0.05 seconds. The first paid step, when it is needed, is
Supabase Pro (about 25 US dollars a month) for daily backups kept longer and
no pausing, then a Cloudflare plan for the firewall rules.

---

## 8. For the multi-tenant system

1. Every RLS rule must also check the hospital, and the attack test must
   include an agent trying to read another hospital's data.
2. Old patient lists come in 2,000 at a time.
3. Raise the sign in limit per address before a large hospital goes live.
4. Run this load test with each hospital's own size before it goes live.
5. Decide A1 and A2 (lock on the server, encrypted device copy) before the
   second hospital, because each new hospital adds phones that can be lost.
