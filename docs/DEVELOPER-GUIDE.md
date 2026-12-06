# Developer guide

For a developer taking over the RHEMA Hospital Operations System. It
explains what the system is, how to run it, where each part of the code
lives, and how a change reaches the hospital. Read it once, top to bottom.
Then read `CLAUDE.md`, which holds the working rules for people and AI
agents alike. (Written 2026-12-06, request 283e.)

No real patient data ever goes into this repository, a test, a log or a
screenshot. The hospital answers for that under the Nigeria Data Protection
Act 2023.

---

## 1. What the system does

One hospital's staff use it on their phones and computers. A patient is
registered once at the Front Desk. From there the system carries the
patient to the doctor, the nurses, the laboratory and the pharmacy, takes
the payments, admits and discharges, and keeps the record. Staff message
each other and call for attention from the same app.

There are 7 roles: Front Desk, Doctor, Nurse, Matron, Pharmacy, Laboratory
and Admin (`web/lib/auth/roles.ts`). What each role may see and do is
decided in the database, never only on the screen.

The live address is rhemamedical.app. The testing address is
testing.rhemamedical.app.

## 2. The parts and where they run

| Part | Where it runs | Folder |
|---|---|---|
| The screens | In the browser. Next.js and React in TypeScript, built as plain static files (`output: 'export'`), so there is no Next.js server | `web/` |
| The Worker | Cloudflare. It serves the screens and answers `/api/` (files, emails, alerts, time, Google Drive) | `worker/` |
| The database, sign in, live updates | Supabase (Postgres), in the hospital's own account. One project for live, one for testing | `supabase/` |
| Uploaded files | Cloudflare R2 | (through the Worker) |
| Email | Resend: sign in codes, receipts, records, invites | (through the Worker and Supabase) |
| Checks and deploys | GitHub Actions | `.github/workflows/` |
| Python checkers and jobs | GitHub Actions, and one small AWS piece (an uptime watcher) | `checks/`, `ops/`, `aws/` |

The reasons for each choice and the free limits are in `PLAN.md`.

## 3. Running it on your computer

You need Node.js 22 and Python 3.

```
npm install
npm run dev        # the screens, at http://localhost:3000
npm run verify     # every check, the same ones CI runs
```

`npm run verify` runs, in order: the dependency audit, the formatter, lint,
the type checks, the unit tests (web and Worker), the Python checks, and the
build. Nothing is called done until it is green.

The database, locally:

```
scripts/local-db.sh            # starts a throwaway Postgres on port 54329,
                               # runs every migration and every database test
```

The screens with made up data, for screenshots and checks (no real
database needed; a fake Supabase answers):

```
scripts/screens/serve.sh       # builds and serves on http://127.0.0.1:3100
node scripts/overflow-audit.cjs
node scripts/visible-audit.cjs
node scripts/window-fit-audit.cjs
node scripts/speed-check.cjs
```

## 4. Map of the code

### The screens (`web/`)

- `web/app/<screen>/`: one folder per screen. `page.tsx` is the screen;
  `_parts/` holds the pieces only that screen uses. Examples: `patients/`
  (the patient list, registration and the record), `lab/`, `pharmacy/`,
  `payments/`, `bills/`, `debts/`, `messages/`, `history/`, `admin/`.
- `web/lib/<area>/`: shared code, only what two screens really use. Each
  area talks to the database for one subject: `auth/`, `patients/`,
  `stay/` (admit and discharge), `debts/`, `queue/`, `lab/`, `messages/`,
  `cache/` (the last data, shown at once), `live/` (live updates).
- `web/components/`: shared pieces of screen. `shell/` is the frame around
  every screen (top bar, menu, the screens fetched ahead in `screens.ts`,
  `AppFreshness.tsx` for new versions). `confirm/FloatingWindow.tsx` is the
  only way to ask "are you sure?" or for a PIN.
- Screens never import from inside each other.

### The Worker (`worker/src/`)

`index.ts` routes each request. One file per job, each with its test:
`files.ts` (uploads to R2), `receipts.ts` and `records.ts` (email them),
`invites.ts`, `push.ts` (Call attention alerts), `drive.ts` and
`backup-timer.ts` (the monthly Google Drive backup).

### The database (`supabase/`)

- `migrations/`: every change to the database, in order. Never edited after
  it has run.
- `rollbacks/`: the undo file for each migration, same name.
- `tests/`: the database tests, one plain SQL file per subject. Each runs
  inside a transaction that is rolled back, with made up people, and stops
  at the first wrong answer. They check who may read and write each table.
- The plan of the tables, and the rules every table follows, is in
  `docs/DATABASE.md`.

How the database protects patients:
1. RLS (row level security: a database rule that decides who may see
   which rows) is on for every table from the moment it is created.
2. Every new table starts with `revoke all`, then gets only the rights it
   needs.
3. Every read and write of a medical record goes in the activity log. The
   log names the record, never the patient.
4. A double tap is stopped in the database: the same action by the same
   person within 30 seconds (3 minutes for money) is refused.
5. Actions that matter (discharge, write off a debt) need the person's PIN,
   checked in the database, locked after 5 wrong tries.

To change the database: `scripts/new-migration.sh`. It makes the
migration, its undo file and its test file together, then
`scripts/mutate.sh` breaks the migration on purpose to prove the tests
catch it.

### Everything else

| Folder | What is in it |
|---|---|
| `scripts/` | Local tools: the database, the screenshot build, the layout, window and speed checks, the sign in walk-through CI runs |
| `checks/` | `copy_check.py`: screen text rules (no dashes) |
| `ops/` | Python jobs: the Drive backup, the Supabase security check, testing data |
| `aws/` | The uptime watcher (AWS Lambda) and its setup |
| `.claude/skills/` | Written routines for AI agents (ship, screens, new-migration...). A person can read them as checklists |
| `docs/` | The notes. See section 7 |

## 5. How a change reaches the hospital

1. Work on a feature branch. Run `npm run verify`.
2. Push to `testing`. GitHub runs:
   - `ci.yml`: verify, the database tests on a throwaway Supabase, and a
     sign in walk-through in a real browser;
   - `deploy.yml`: deploys to the testing address and checks it answers;
   - `db-testing.yml`: puts any new migration on the testing database.
3. When everything on `testing` is green, merge `testing` into `main`.
4. `main` deploys to the live address, and `db-live.yml` puts the same
   migrations on the live database. It refuses a migration the testing
   database does not already have.
5. Merge `main` back into `testing`.
6. Rebuild the hospital demos (skill `sync-demos`, repository
   `stellaxafe-demos`).

Writing SQL on any database, reading the live database, and anything that
deletes data needs Anthony's yes first (`CLAUDE.md` section 2).

A bad deploy is rolled back in Cloudflare, which keeps old versions, then
fixed through `testing`.

### Jobs that run on their own or by hand

| Workflow | What it does |
|---|---|
| `backup.yml` | Nightly backup of the live database to a second Cloudflare account |
| `drive-backup.yml` | Monthly text backup into the hospital's own Google Drive |
| `keep-awake.yml` | Knocks on both databases daily, so the free plan never pauses them |
| `supabase-check.yml` | Prints Supabase's security warnings for both projects |
| `aws-watcher.yml` | Deploys and tests the uptime watcher |
| `first-admin.yml`, `push-keys.yml`, `files-leftovers.yml` | One-off jobs, by hand |
| `testing-*.yml` | Made up data and role switching on the testing site only |

## 6. Accounts and secrets

The system uses: Supabase (two projects), Cloudflare (the Workers, R2, the
domain, and a second account for backups), Resend, GitHub, Google (the
Drive backup, through StellaXafe's connector at connect.stellaxafe.com) and
AWS (the uptime watcher). Who holds each account is in `PLAN.md` and
`CURRENT.md` ("Access, as it stands").

Secrets never go in the code, the docs or a chat. They live in GitHub
secrets and Cloudflare secrets. A secret that reached a commit is rotated.
Each key has only the rights its job needs.

## 7. The notes, and which to read

| File | What it is |
|---|---|
| `CLAUDE.md` | The working rules. Read first |
| `CURRENT.md` | What is open now: a one line index of requests, and the decisions |
| `docs/REQUESTS.md` | Each open request in full, in the director's words |
| `docs/DONE.md` | What is finished and live |
| `SESSIONS.md` | A log of each working session |
| `PLAN.md` | Why each tool was chosen, and the free limits |
| `docs/DATABASE.md` | The database plan |
| `docs/RULES-HISTORY.md` | The story behind each rule |
| `docs/HOSPITAL-VOICE.md` | How screen text should sound |
| `docs/history/` | Old checklists and notes, kept for reference |

## 8. Limits to know

On the free plans today: 200 live update lines open at once (Supabase), 100
emails a day (Resend; codes are only sent on a new device), and 100,000
Worker requests a day (Cloudflare). One hospital of 15 to 50 staff is far
below all three. Load test (a script pretending to be hundreds of phones,
on testing only) before taking on a much bigger client.
