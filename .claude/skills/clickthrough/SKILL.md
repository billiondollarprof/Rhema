---
name: clickthrough
description: Press every visible button on every screen, as made up staff with made up data, and report any button that breaks the page or does nothing. Use after building or changing any screen, with the screens skill, before saying it is done (CLAUDE.md section 5).
---

# clickthrough

Anthony, 2026-11-02: "A skill that clicks through buttons to ensure that
everything is working well." CLAUDE.md section 5: a control that writes
nothing never reports an error, so it looks exactly like one that works.

## Steps

1. **Build and serve the screens build** (fake Supabase address):
   ```
   scripts/screens/serve.sh
   ```
2. **Make sure the new screen is in the list:** `scripts/screens/screens-list.cjs`
   (its path, the text that shows it loaded, `medical`/`admin` if needed,
   and `extra` made up rows if it needs data).
3. **Press the buttons.** While working, on the screens you changed; before
   the go-live, on every screen once (CLAUDE.md section 5):
   ```
   ONLY=/bills/,/payments/ node scripts/screens/clickthrough.cjs
   SHARD=1/16 node scripts/screens/clickthrough.cjs   # to 16/16, 4 at a time
   ```
   Each visible button is pressed on a fresh page. A file window or the
   print window counts as doing something.
4. **Read the report.**
   - "broke the page": a real fault. Fix it, then run again.
   - "changed nothing": read every one. Only an option that was already
     chosen (the default Week, Female, Individual) is fine. Anything else
     is a dead button: fix it.
5. **Then walk the new flow by hand** in a short script (see the screens
   skill, step 3) to check what each button *sent*: pressing is not the
   same as saving the right thing.
6. Say what you checked: how many buttons, what it reported, what you
   fixed.

## If the skill itself goes wrong

- Every screen "did not load": a build replaced the screens build. Run
  `scripts/screens/serve.sh` again.
- A screen "did not load" on its own: its `waitFor` text never shows (a
  placeholder is not text it can see), or it needs `extra` rows.
- If the script is wrong, fix it in the same change and say so.

## Log (newest last)

Each time this skill is improved, add one dated line: what went wrong, and what changed.

- 2026-12-21: log started. Earlier changes are in the git history of this folder.
- 2026-12-23: while working, press only what changed; every screen once
  before the go-live, in 16 parts, 4 at a time (8 at once overloaded it).
- 2026-12-23: the part that always timed out was the Pharmacy's medicine
  list: 563 buttons, about 17 minutes on its own. It is not a stuck page.
  In 39 parts it is number 32: give it 20 minutes.
- 2026-12-23: a check that found a screen "did not load" gave no reason. It now
  says what it waited for, what the page said and which requests got no answer
  (`showScreen` in mock.cjs, used by all 5 screen checks). It also looks for the
  button to press for 10 seconds, not once: one look missed a button that was
  on the page, twice in 950 openings.
