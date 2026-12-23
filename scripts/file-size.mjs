/*
 * scripts/file-size.mjs: stops a code file growing past 500 lines.
 *
 * Why: Anthony, 2026-12-23 (request 363): "there are still some files that
 *      are more than 500 lines of code... we want it to be very easy to add
 *      features, that features added don't affect any other feature."
 * How: it counts the lines of every code file git knows, or is about to
 *      know. A file over the limit fails `npm run verify`: move one feature
 *      out into its own file, in the feature's own folder.
 * Not counted: the database's migrations, undo files and tests (a migration
 *      that has run must never be edited), and what a tool writes itself.
 * Never: raise the limit, or add a file to a list of exceptions, to pass.
 */
import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const LIMIT = 500
const CODE = /\.(tsx?|jsx?|cjs|mjs|css|py|sh)$/

const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter((file) => CODE.test(file) && !file.startsWith('.claude/') && existsSync(file))
// Checking nothing must never look like passing.
if (files.length < 100) throw new Error(`Only ${files.length} files found: run it from the repo`)

const tooLong = files
  .map((file) => [file, readFileSync(file, 'utf8').trimEnd().split('\n').length])
  .filter(([, lines]) => lines > LIMIT)

for (const [file, lines] of tooLong) console.log(`${file}: ${lines} lines, the limit is ${LIMIT}`)
if (tooLong.length) process.exit(1)
console.log(`File sizes: ${files.length} files, none over ${LIMIT} lines.`)
