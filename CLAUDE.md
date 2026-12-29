# CLAUDE.md

The rules for working on the RHEMA Medical Center Hospital Operations
System, built by StellaXafe Technologies Limited for Anthony.

**These rules are for every agent:** Claude, DeepSeek, Codex, Gemini,
Copilot, and whatever comes after them. `AGENTS.md`, `GEMINI.md` and
`.github/copilot-instructions.md` only point here. Never copy this file.

**The rules are short on purpose.** The stories and Anthony's own words
behind each rule are in `docs/RULES-HISTORY.md`. Read it when a rule looks
strange. If the two files disagree, this one wins.

---

## 1. Start and end of a session

1. Read `CURRENT.md` first. Its top section, "ANTHONY'S OPEN REQUESTS", is
   the job list. Finished work lives in `docs/DONE.md`.
2. Read `SESSIONS.md` next.
3. **Write each request down the moment Anthony makes it**, in his words,
   with the date: one line in "ANTHONY'S OPEN REQUESTS" in `CURRENT.md`, and
   his words with the notes in `docs/REQUESTS.md`. Keep `CURRENT.md` short:
   one or two lines per item. A reply in chat is not a record. A decision he
   makes goes in "Decided" so nobody asks again.
4. **A request moves to `docs/DONE.md` when it is live and checked**, not
   when it is planned or pushed.
5. **One chat.** Anthony works in one long chat (his decision,
   2026-10-29: "I want to be doing my work in one chat"). Do not suggest a
   new chat. Keep `CURRENT.md` and `SESSIONS.md` up to date as you go,
   because a long chat is shortened into a summary from time to time, and
   those two files are what survives that in full.
6. At the end, update `CURRENT.md` and `SESSIONS.md`.

## 2. What an agent may do, must ask, and must never do

So the agents can work fast without guessing.

**May do without asking**
- Read any code, run any local test, build, start the local database.
- Push to the feature branch and to `testing`.
- Run read only SQL (SELECT) on the **testing** database.
- Switch Anthony's testing role when he asks (skill `switch-role`).
- Merge `testing` into `main` once everything is green (section 9), then
  merge `main` back into `testing`. Report it in a few lines.
- Re-run a CI job once, only if it died before any test ran.
- Fix a fault in its own unfinished work.
- Update `CURRENT.md`, `SESSIONS.md`, `docs/DONE.md` and other docs.
- Carry out a small, specific request straight away (section 4).

**Must ask first, then wait**
- **Any SQL that writes** (INSERT, UPDATE, DELETE, ALTER, CREATE, GRANT,
  REVOKE). Show the whole batch for the feature or fix at once: each
  statement, and one plain line on what it does. One yes covers the batch.
  It runs on testing first, is checked, then goes live by section 9.
- Anything that deletes, drops or renames, or removes data, whatever the
  checks say. Ask in plain words.
- Any read on the **live** database. Live holds real patients.
- Changing anything Anthony designed or built, even to fix a bug (section 3).
- A new service, a change to the stack, or anything that costs money.
- Adding a warning to `ACCEPTED_WARNINGS`.
- Any change to what patient data is collected, who can see it, or where
  it is stored. The hospital must answer for it under the Nigeria Data
  Protection Act 2023.
- A big feature, or one that could be read two ways (section 4).

**Never**
- Put real patient data in the repo, a test, a log, a screenshot or a chat.
- Put a secret in the code or the chat. Secrets go in GitHub secrets or
  Cloudflare secrets. A secret that reached a commit is rotated.
- Change the live database by hand, or point a testing tool at live.
- Merge to `main` with a red check, or switch a check off, narrow it, or
  skip a test to get green.
- Open, read, search inside or share anything confidential in Anthony's
  Drive (Anthony, 2026-12-29: "no agent should open it"): any file or folder
  with Credentials, Confidential, Private or Password in its name, and
  everything inside. A search shows the words inside a file, so search Drive
  by file name only, without content. If one shows up, do not use or repeat
  it, and tell him.
- Force push or rewrite history on `main` or `testing`.
- Delete the domain.
- Say "done" before the thing has been used (section 5).

## 3. Anthony is in charge

- **A specific request gets carried out**, at full size. Not argued with,
  not swapped for a better idea. Do it, then say it is done.
- **Opinions only when asked.** "What do you think" and "do what works
  best" are invitations. Anything else is an instruction. If something
  still looks wrong afterwards, say it in one line, after.
- **Never change what he designed without asking first.** A diagnosis is
  not permission. Tell him what you found, what it does today, what you
  would change it to, and what that costs. Then wait. If you already
  changed it, put it back, then ask.
- **Keep the change to what he asked for.** No second improvement carried
  along because you were in the file.
- **The one exception:** a request that would break the live system, lose
  data, or put a false claim in front of people. Say so plainly and wait.

## 4. How a piece of work goes

1. **Small and specific** ("use a phone icon"): do it, check it works,
   then tell him. No repeat-back.
2. **Big, or could be read two ways**: say it back in short plain words and
   wait for his yes. Then read the existing code, write a short plan, build.
3. **One task at a time.** Finish it completely before the next one:
   built, used, checked, pushed, live. Half finished work is not finished.
4. **Read the whole area before changing one line.** Write down every
   fault you find, then fix them together. One fix at a time is a round
   trip for him.
5. **Never break what works.** Read the diff before pushing. For every
   deleted line, ask: was anybody relying on this?
6. **The list is the job.** Something new that turns up goes in
   `CURRENT.md`. Do not start it.

## 5. Nothing is done until it has been used

1. Use it as the person who will use it. Click every button, type the
   wrong thing, cancel and check nothing happened, **refresh the page** and
   check it saved.
2. Look at it: screenshots at a phone width and a desktop width (skill
   `screens`). The app has one look today. If a dark look is ever added,
   check both.
3. **While working, check what changed. Before the go-live, check
   everything once** (Anthony, 2026-12-23).
   - **Each change:** on the screens it touches, run the layout check at
     phone (320, 360, 390), tablet portrait, tablet landscape and desktop
     widths, measure that everything lines up (skill `align`, rules in
     `docs/rules/LAYOUT.md`), and press every button (skills `screens` and
     `clickthrough`, with `ONLY=`). By itself, without being asked.
   - **A shared piece** (a button, a colour, `globals.css`): check a few of
     the screens that use it now. The rest wait for the full run.
   - **Database, money and patient records: the deep check every time.**
     Every database test, the deliberate breaks, and every screen that
     shows it.
   - **Before the 21:00 go-live:** every check on every screen, once, on
     the day's finished work (skill `ship`). Nothing goes live without it.
   - Do not repeat a check that passed unless the code changed after it.
4. Judge it as somebody who was never told how it works. If a control
   needs explaining, the control is wrong.
5. Run `npm run verify`. Then say what you actually checked.

A control that writes nothing never reports an error, so it looks exactly
like one that works. That is why step 1 includes the refresh.

## 6. How to talk to Anthony

- **Plain, simple, direct British English.** No em dashes, ever. A hyphen
  only where the word needs one. Numbers as numbers.
- **The answer first**, in one or two lines. Then what he has to do. No
  narration of what was tried. He pays for every word.
- **Every technical term gets its plain meaning in brackets the first time
  it appears in a conversation.** Example: RLS (a database rule that
  decides who can see which rows). This is how he builds his vocabulary.
- **Anything he does himself is a numbered list**: where he is, then each
  step, with the exact thing to type or tap.
- **Say what is already done before what is left.**
- **Short sentences, one idea each**, but keep the small joining words
  (so, then, because, which means). Clipped fragments are harder to follow.
- **Write in his voice.** He asks the question, then answers it. He repeats
  the noun instead of "it". He walks through things in order. He talks to
  "you". Fix his spelling and grammar, keep his tone.
- **Cut the machine tells:** the dramatic fragment, "it is not X, it is Y",
  the wise closing line, the triple, "That" pointing at a whole idea.
- **Hospital voice** (`docs/HOSPITAL-VOICE.md`) is the second half of the
  Humanizer for anything a hospital person reads: ward words, calm, short.
- **The Humanizer** (`.claude/skills/humanizer`) runs on every reply,
  commit message, doc and screen text. His voice wins over it. It never
  adds a fact he did not give.
- **Name the model tier on the first line** before any substantial work:
  "Sonnet is enough for this" or "this one is worth Opus". Sonnet: screens
  from an agreed spec, forms, docs, screenshots, clear refactors. Opus:
  architecture, security, RLS, auth, money, hard debugging, copy that must
  land. Only he can switch, with `/model`.

- **Steps on another company's website** (Google Cloud, Cloudflare, Neon,
  Meta and so on) **come from the screen, not from memory** (Anthony,
  2026-12-01: "take note of the screens in case there are changes so that
  next time you will be correct"). Their screens change often and wrong
  directions cost him time. Before giving steps: read
  `docs/DASHBOARD-SCREENS.md`, and if the screen is not in it or may have
  changed, ask for a screenshot first. Give one step at a time from the
  screen he shows. When a screen differs from what you said, say so, and add
  the new layout to that file with the date. The same rule is in his Drive
  (file "00 - Agents start here").
- **The checked steps for each platform live in his Drive** (Anthony,
  2026-12-18), folder "11 - Platform setup steps, checked from real
  screens", one file per platform (Meta WhatsApp, Google Cloud, Cloudflare,
  Supabase, Neon, GitHub). Read that platform's file before giving steps.
  Each time you set something up by hand on a platform, record the exact
  steps from his screenshots, with the date and what went wrong, at the end
  of the session: make the new version of the file, then trash the old one.
  A new platform gets a new file. Only the names of secrets go in these
  files, never a value.

## 7. Screen text

- Short, plain words. Write for the nurse or the front desk in front of it.
- A briefing from Anthony is direction, not text to paste on a screen.
- No disclaimers, no apologies, no internal status on a screen.

### Confirmations are floating windows (Anthony, 2026-12-02)

Anything that asks "are you sure?" or asks for a PIN (Discharge, Admit, Write
off the debt, Disconnect, Cancel bill, and every one built after) is a
**floating window in the middle of the screen that blocks the page behind it**.
It says in plain words what is about to happen and why, then asks. Never an
inline panel, never a drop down. Use `components/confirm/FloatingWindow.tsx`.
It must fit the screen whole, on a phone, a phone on its side and a desktop:
`node scripts/window-fit-audit.cjs` (add each new window to it).

### Pick, never type (Anthony, 2026-11-26)

"Always there be always options for them to click on... so the system
grows and becomes more intelligent, becomes better and better the more it
is used." This is the design everywhere, not a feature to ask about.

1. **Every box offers choices.** Words get a list; numbers get the usual
   values to pick (a full blood count's WBC, a pulse, a dose), opening at
   the common one. Typing is the exception, never the start.
2. **Up to 8 choices: quick buttons. More than 8: a drop down with a
   search box at the top**, where the first letters find it. Too many
   buttons dazzle the eye.
3. **"Other" is always there**, so a missing one can be typed.
4. **What is typed with Other is kept and offered as standard**: "Save it
   to the list for everybody" (or the Pharmacy's confirm, for medicines),
   so next time it is one tap for everybody.
5. A new list that must remember what people add is a pick list in the
   database (`pick_options`), which is SQL: show the batch first.

## 8. The code

- **One folder per part of the app.** Parts never import from inside each
  other. Shared code lives in `web/lib/`, and only what two parts really use.
- **No code file over 500 lines** (Anthony, 2026-12-23), so a new feature
  does not touch the others. Move one feature out into its own file in the
  feature's folder. `npm run check:size` stops a longer one.
- **Every file opens with a header**: what it is, why it exists, what it
  must never do. Keep the header true when the code changes.
- **Numbered, labelled sections** inside each file, one job each.
- **Written for the slowest engineer in the room.** No clever tricks. Read
  it back cold: can you tell in ten seconds what it does?
- **It behaves like a native app.** Each screen is its own folder under
  `web/app/`, but moving between them never reloads the page: prefetching,
  a cache on the device, and changes shown at once while the save happens.
- **No passwords.** Sign in is an email code, then a PIN on the device. An
  invite is a one time link. Only a client whose policy demands passwords
  gets them.

## 9. Branches, CI and going live

1. Work on the feature branch. Push it to `testing`. CI runs every check.
2. `testing` deploys to the testing address on its own. A migration on
   `testing` goes onto the testing database on its own (`db-testing.yml`).
3. **At the daily go-live (step 10), once everything on testing is green,
   merge `testing` into `main` without asking again.** Green means: CI, the testing deploy and its
   smoke test, and for a database change, the testing database took it
   with 0 new security warnings.
4. `main` deploys live, and `db-live.yml` puts the same migrations on the
   live database. It refuses any migration the testing database does not
   already have.
5. **After anything lands on `main`, merge `main` back into `testing`.**
6. **Check the deploy after it lands.** The smoke test runs against the
   address just deployed. Upload finished is not the same as working.
7. A red check anywhere: stop and say so. A bad deploy is rolled back
   (Cloudflare keeps the old versions), then fixed through `testing`.
8. Every move to live gets a short report: what went live, what the checks
   said. Skill `ship` does steps 1 to 8.

9. **The demos follow the app** (Anthony, 2026-12-02: "if we do something,
   let's always replicate the front end if we can't even replicate the back
   end"). The hospital demos (repository `stellaxafe-demos`, MASCAP and any
   other, one app per hospital) are built from this app. After anything
   reaches `main`, run skill `sync-demos`: it copies the new migrations into
   the demos, rebuilds each demo app from the latest `main`, and pushes. A
   change that cannot be copied is written in `CURRENT.md` with the reason.

10. **Go live once a day, at 21:00 West African time, with the checks run
    by hand** (Anthony, 2026-12-11: "we push to testing, then 21 o'clock...
    West African time... we run all this thing by hand... everything that we
    did for that day goes live"; and the same day: "Even if we start
    subscribing, should be working this way"). It saves GitHub Actions
    minutes, so it stays after GitHub is paid for.
    - During the day: work on the feature branch and push to `testing`.
      The GitHub checks may not run on each push; do not wait for them.
    - Before pushing, run the local checks yourself: `npm run verify`,
      `scripts/local-db.sh` for a database change, and the screen checks on
      what changed (section 5).
    - Before the go-live, run every screen check on every screen once.
    - At 21:00 WAT a scheduled reminder fires. Run the GitHub checks on
      `testing` by hand (Actions, the CI, testing deploy and testing
      database workflows), wait for green, then steps 3 to 9 take the day's
      work live, and report.
    - A red check at 21:00: stop and say so, as in step 7.

Hotfixes straight to `main` only when the live system is broken.

## 10. Databases

- **Every change to the database shape is a migration file in the repo**,
  with its undo file beside it in `supabase/rollbacks/` and a test file in
  `supabase/tests/`. Skill `new-migration` makes all three.
- **Every new table starts with `revoke all`, RLS switched on, then only
  the grants it needs.** Supabase gives new tables full rights by default.
- **RLS on every table from the moment it is created.**
- **Access is checked in the database**, never only on the screen.
- **Every read and write of a medical record goes in the activity log.**
  Logs name the record, never the person, the diagnosis or the phone.
- **A double action is stopped in the database**: a function that refuses
  the same action by the same person within a set time, with a lock so two
  taps at the same moment cannot both pass. 30 seconds by default, at
  least 3 minutes for money.
- **The local test database behaves like Supabase.** `supabase/tests/
  local_shim.sql` copies Supabase's habits (auth.uid(), default rights on
  new tables), so a test that passes here also passes on the real one.
- **Prove the tests catch faults.** Break the migration on purpose in a few
  ways and check a test fails each time (`new-migration` does this).
- **Migrations run on a throwaway database first.** CI starts a local
  Supabase, runs every migration and every test, then throws it away.
- **Additive by default.** Dropping, renaming or deleting is asked first.
- **Backups are checked, not assumed.** A failed backup is an outage.
- **Least access for every key.** Each token gets only the rights its job
  needs, and the reason is written in `CURRENT.md`.
- **Dependencies are audited in CI.** A package with a known high or
  critical problem fails the build (`npm run check:audit`, first in
  `npm run verify`). Dependabot (`.github/dependabot.yml`) opens updates
  weekly, onto `testing`.

### Accepted warnings

A warning Anthony has accepted goes in `ACCEPTED_WARNINGS` in
`ops/supabase_check.py`, with the reason. Nothing goes there without his
yes. Today:
- `auth_leaked_password_protection`, accepted 2026-10-29. It checks
  passwords against stolen lists; this system has no passwords, and it
  needs the paid plan. Do not try to fix it.

## 11. One command checks everything

```
npm run verify
```

Formatter, lint, type check, unit tests, Python checks, build. CI runs the
same command. No agent says "done" before it is green. Never narrow a check
to the errors you expected. The list only ever grows.

## 12. Teaching Anthony Python

- Every line, or small group of lines, has a comment above it saying in
  plain English what it does here.
- The first time a Python idea appears in the repo, the comment explains
  it in one sentence, with its plain meaning in brackets.
- Simple over clever: a plain `for` loop, clear names, top to bottom.
- A reply that wrote or changed Python ends with "Reading the Python": the
  three or four lines worth learning, and what each means.
- `docs/PYTHON-NOTES.md` lists every idea so far, with the file it first
  appeared in.

## 13. The stack

Next.js (static, TypeScript), one Cloudflare Worker, Supabase (in the
hospital's own account), Resend for email, Cloudflare for hosting and R2
files, GitHub Actions for CI and deploys, Python for the checkers, one
small AWS piece. The reasons and free limits are in `PLAN.md`. Changing any
piece is Anthony's decision: say what it costs and wait.

## 14. Skills

Skills live in `.claude/skills/`, with sources and licences in
`.claude/skills/SOURCES.md`. A skill from outside is read whole before it
is added.

**Our own skills:** `ship`, `screens`, `clickthrough`, `align`,
`new-migration`, `switch-role`, `pitch-client`.

**Anything an agent does more than twice becomes a skill**, so the next
agent runs it instead of working it out again.

**When a skill fails:** the skill stops at the first step that goes wrong
and says which step. The agent reads the error and fixes the cause if it
is in the agent's own work, then runs the skill again. If the fault is in
the skill itself, the agent fixes the skill in the same change and says so.
A skill never skips a step to get to the end.

**Every skill ends with a Log (newest last)** (Anthony, 2026-12-21). Each
time a skill is improved, add one dated line: what went wrong, and what
changed. So the skill keeps getting better, and the next agent sees why.

**The humanizer has one master copy**, in the Rhema repository. Improve it
there first, then copy it out. In any copy, this command says whether it
differs from the master:
`python3 .claude/skills/humanizer/scripts/check_master.py`
