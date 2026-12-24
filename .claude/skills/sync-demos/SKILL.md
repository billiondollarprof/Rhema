---
name: sync-demos
description: After a change reaches main in the Rhema app, copy it into the hospital demos (stellaxafe-demos): sync the migrations, rebuild every demo app from the latest main, check it, and push. Use after every move to live, and when Anthony says "update the demos".
---

# sync-demos

Anthony, 2026-12-02: "if we do something, let's always replicate the front end
if we can't even replicate the back end." The demos are the real Rhema app with
a demo layer on top, one per hospital (MASCAP, Obule, and the next ones).

## Steps

1. **Clone the demos** next to Rhema, up to date:
   ```
   git clone https://github.com/billiondollarprof/stellaxafe-demos /tmp/demos   # or git pull
   ```
2. **Sync the migrations** (copies every Rhema migration the demos lack):
   ```
   /tmp/demos/apps/mascap-app/sync-migrations.sh /path/to/Rhema
   ```
3. **Try the database build on a throwaway PostgreSQL** with every demo seed
   (`apps/mascap-app/db/build.sh <local admin url> test`). It must finish.
4. **Rebuild every demo app** from the latest main. One line each:
   ```
   apps/mascap-app/build.sh                                   # MASCAP
   DEMO_KEY=obule DEMO_NAME="Obule Hospital" DEMO_SHORT=Obule DEMO_INITIALS=OH apps/mascap-app/build.sh
   ```
   Add a line for each new hospital in `apps/mascap-app/hospitals.txt`.
5. **Look at one**: sign in as a role, open the changed screen at a phone
   width, press the changed buttons.
6. **Commit and push to main** of the demos. The Neon database workflow
   rebuilds each demo's database; the deploy puts the apps up.
7. **Say what could not be copied** (a feature that needs a real server, such
   as WhatsApp or push alerts) in `CURRENT.md`, with the reason.

## If a step fails

Stop at that step and say which. `apply-overlay.mjs` stops when the Rhema text
it patches has moved: fix the overlay, never the Rhema app for the demo.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
- 2026-12-24: the two demo apps can be built side by side with the database try.
