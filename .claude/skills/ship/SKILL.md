---
name: ship
description: Take finished, checked work from the feature branch to the testing site, wait for every check, then go live by Anthony's rule (CLAUDE.md section 9) and report. Use when a change is ready to go to testing or live, or when he says "push it", "send it to testing" or "go live".
---

# ship

Anthony's standing rule (2026-10-28): once everything on testing is green,
it goes live without asking again. This skill is that rule as steps.

## Before you start

- `npm run verify` is green.
- The change has been used by hand, and the screens it touches are checked
  (CLAUDE.md section 5).
- Any SQL that writes in this change has Anthony's yes (CLAUDE.md
  section 2). If not, stop and ask first.

## Steps

1. **Commit and push the feature branch, then testing.**
   ```
   git push -u origin <feature-branch>
   git push origin <feature-branch>:testing
   ```
2. **Wait for every check on that commit.**
   ```
   scripts/wait-runs.sh testing $(git rev-parse HEAD)
   ```
   It prints each run and job, then ALL GREEN or SOMETHING IS RED.
2a. **Before going live, not for a push to testing: every check on every
   screen, once** (CLAUDE.md section 5). `scripts/screens/serve.sh`, then
   layout, contrast, visible and align in 4 parts each (`SHARD=1/4` to
   `4/4`), `window-fit-audit.cjs`, `todaybill.cjs`, `bigscreens.cjs`, `printbill.cjs`, `discount.cjs`, `bills.cjs`, `twoedits.cjs`, `orderprices.cjs`,
   `twodesks.cjs`, `twoorders.cjs`, `freshness.cjs`, `filled.cjs`, `payroles.cjs`,
   `csp-check.cjs` (after `headers-finish.mjs`, skill `screens`), and the
   click-through in 39 parts, 4 at a time. A red one: stop, as in step 4.
2b. **A fresh second agent reads the whole difference between main and
   testing** (his decision, 2026-12-22), reading only. Check each thing it
   finds yourself, write a check that fails on it, then fix it.
3. **If there was a migration, read the testing security line.** Open the
   log of the `Database (testing)` job (job id printed in step 2) with the
   GitHub tool `get_job_logs` (`return_content: true`, `tail_lines: 40`).
   It must say `Security warnings: 0` and `All five checks passed.`
4. **Red anywhere: stop.** Read the failed job's log, find the cause, fix
   it, and go back to step 1. Never switch a check off or skip a test. If
   the cause is outside this change, tell Anthony.
5. **All green: go live.**
   ```
   git fetch origin main testing
   git checkout -B main-merge origin/main
   git merge --no-ff origin/testing -m "Merge testing into main: <what>"
   git push origin main-merge:main
   git push origin main-merge:testing
   git checkout <feature-branch> && git merge --ff-only main-merge
   git push origin <feature-branch> && git branch -D main-merge
   ```
   The second push is the "merge main back into testing" rule.
6. **Wait for the live checks.**
   ```
   scripts/wait-runs.sh main $(git rev-parse HEAD)
   ```
   For a migration, read the `Database (live)` log the same way as step 3.
7. **Report to Anthony in a few lines:** what went live, CI, the deploy and
   smoke test, and the security warnings on testing and live.
8. Move the request to `docs/DONE.md`, and note it in `SESSIONS.md`.
9. **Look at the scheduled runs, not only the push.** A push runs CI and
   the deploy; the nightly backup runs by itself. If the change touches
   `backup.yml` or anything it calls, or on any new day, open the latest
   "Nightly backup" run and read every step. On 2026-11-06 it had failed 4
   nights in a row after a change on 2026-11-02, and nobody was looking.

## If the skill itself goes wrong

It stops at the step that failed. If `scripts/wait-runs.sh` is the fault,
fix the script in the same change and say so. Never skip a step to finish.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
- 2026-12-23: step 2a added. The full screen checks moved here from every
  small change, so they still always run before anything goes live.
- 2026-12-23: step 2b added, and discount.cjs. The second agent found two
  faults every check had passed: a second printed bill carried the first
  patient's bill, and a discount given while Take payment was open recorded
  the old amounts. Each now has a check that fails on the old code.
- 2026-12-23: twodesks.cjs, freshness.cjs, filled.cjs and payroles.cjs added
  to step 2a. The second agent found that a new idle reload would lose picked
  readings, and that a stay's bill paid at another desk left the screen
  without a word. Run 2b before 2a, so a fix is covered by the full checks.
- 2026-12-23: twoorders.cjs added to 2a (laboratory and pharmacy payments at
  two desks, lists that cannot be read). A check for a failed read must answer
  with an error (500): the database library hides a dropped connection by
  trying again itself, so the check passed on the broken code.
- 2026-12-23: the deploy waits for the database change of the same push
  (`scripts/wait-database.sh`), and does not go out if it was refused. The
  second agent found that new screens on the old database showed no bills.
- 2026-12-23: bills.cjs added to step 2a (who may change a bill, and that
  nothing is sent without a price).
- 2026-12-24: orderprices.cjs added to step 2a (who puts an order's price, and
  what Cancel bill shows).
- 2026-12-24: `e2e-signin.mjs` runs only on GitHub, so a changed rule went red
  there after the push. When a rule changes, search `scripts/` for its words first.
- 2026-12-26: bigscreens.cjs added to step 2a. The second agent found that an
  older phone would lose the height of the starting screen; `grow-units.mjs`
  now stops that pattern.
- 2026-12-27: todaybill.cjs added to step 2a. The database tests failed between
  midnight and 1 am in Nigeria, because they asked for `current_date` (the
  database's clock, UTC). They now use the date in Lagos, as the app does. A new
  test never uses `current_date`.
- 2026-12-27: `twoedits.cjs` added to step 2a (the 2 edits of a patient's name,
  request 373).
