/*
 * scripts/screens/screens-list.cjs: every screen of the app, with the text
 * that shows it has loaded, and who should open it. Used by the layout
 * check (scripts/overflow-audit.cjs) and the click-through check
 * (scripts/screens/clickthrough.cjs). Add a screen when it is built, in the
 * file of its feature in scripts/screens/list/.
 *
 * Never: put a real person's details here. Made up data only.
 */
module.exports.SCREENS = [
  ...require('./list/home.cjs'),
  ...require('./list/patients.cjs'),
  ...require('./list/lab-pharmacy.cjs'),
  ...require('./list/office.cjs'),
  ...require('./list/admin-money.cjs'),
]

// ONLY=/bills/,/payments/ checks only the screens whose address starts with one
// of these, for every check that uses this list. While working, that is the
// rule: check what changed. The full run is once, before the go-live
// (CLAUDE.md section 5, Anthony, 2026-12-23).
if (process.env.ONLY) {
  const only = process.env.ONLY.split(',')
  exports.SCREENS = exports.SCREENS.filter((one) => only.some((path) => one.path.startsWith(path)))
  // Checking nothing must never look like passing.
  if (!exports.SCREENS.length) throw new Error(`No screen starts with ONLY=${process.env.ONLY}`)
}

// SHARD=2/4 checks only the second quarter of the screens, so a slow check can
// run in four parts at once and still cover every screen (2026-12-22).
if (process.env.SHARD) {
  const [part, parts] = process.env.SHARD.split('/').map(Number)
  exports.SCREENS = exports.SCREENS.filter((_, i) => i % parts === part - 1)
}
