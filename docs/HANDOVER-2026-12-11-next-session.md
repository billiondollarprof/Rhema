# Handover for the next session (2026-12-11)

Written because Anthony's weekly usage reached 99%. CLAUDE.md applies. Read
CURRENT.md and SESSIONS.md first, then this file.

## 1. The other session's unfinished work: request 309 (lab draft lasts 24 hours)

Its last words to Anthony (pasted by him, 2026-12-11):
- Built and checked in the browser: the lab scientist's results draft lasts
  24 hours (there at 2 and 23 hours, gone at 25); other screens' drafts stay
  30 minutes; sign out still wipes it. The 24 hours restart each time the
  draft is reopened and saved again. `npm run verify` passed.
- Both commits are on GitHub on branch `claude/lab-309-17968246601965`.
- WAITING: Anthony's "yes" to a 3-statement SQL batch shown in that session
  (the batch text was lost with it: rebuild it from the branch's migration,
  show it to Anthony again, then send request 309 to testing).
- ASKED, not answered: whether to "replace the old feature branch"
  `claude/rema-project-planning-1yjeo1` (separate history; needs a force
  push, which deletes ~10 job-list commits that also exist on `testing`).
  Do not force push without his exact words.

## 2. New requests from Anthony, 2026-12-11 (record them in CURRENT.md with the next free numbers; none started)

A. **Revoked staff go to their own list.** "once they are revoked, they go
   there": a "Revoked staff" page behind the hamburger menu, not in the
   admin staff list. Not deleted. Re-invite from there. When inviting an
   email that was revoked before, remind: "This person was revoked before.
   Invite again?" and, if the role or room differs: "Last time they were
   [role], [room]. Keep that, or use the new role?"

B. **Shift end instead of the 24-hour lockout (security).** For everyone
   but admins:
   1. About 5 minutes after sign in, a centred floating window (it also
      shows after the 15-minute lock is opened) asks the shift: morning,
      day, night, 24 hours, 48 hours, or a chosen end date and time; and
      when the next shift starts.
   2. 30 minutes before the end: a banner "Your shift ends in 30 min" with
      a countdown. Then a 1-hour grace countdown in red. Then automatic
      sign out.
   3. Two buttons during the countdown: **End shift** (primary, same as
      sign out) and **Extend shift** (secondary; asks the 4-digit PIN).
   4. Admin: an extended shift shows on the staff online list (red outline,
      "Extended shift") and as a red beeping line on the admin's Home. The
      admin opens it and either **Confirms** (it leaves the list) or **Ends
      the shift** (asks the admin's own PIN). An ended person cannot work
      until their next shift starts or the admin restarts them.
   5. After 2 or 3 answers the app learns each person's pattern (end and
      next start) and stops asking.
   He asked: "design how it's going to look"; say it back, show a design,
   wait for his yes before building. Needs SQL (shift records, audit).

C. **Rule: every window that asks for something floats in the middle of
   the screen.** He thinks this is already a rule or skill: check CLAUDE.md
   and .claude/skills; if missing, propose adding it.

D. **Messaging automation, next, "through the weekend":** WhatsApp first,
   using his existing WhatsApp Business account, with message templates
   drafted together and a new phone number he will get; then SMS. A new
   service: say what it costs and wait for his decision (CLAUDE.md 2, 13).

## 3. Still open from branch claude/front-desk-228

- 251: duplicate warning (same test or drug asked for, or paid, twice):
  full spec in docs/HANDOVER-2026-11-24-front-desk-228.md section 9.
- 250: walk the other agents' parts against live.
- 245, 240h, 247: live; Anthony tests them and says when done.
- 243: "Other" in blue in every list, later.

## 4. Order Anthony gave

1. Finish request 309 (section 1). 2. Revoked staff and shifts (A, B, C):
design first. 3. WhatsApp, then SMS (D).
