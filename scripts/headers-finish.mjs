/*
 * scripts/headers-finish.mjs: tightens the security headers in the finished
 * build (web/out/_headers), after "npm run build".
 *
 * Why (request 284, 2026-12-06): two parts of the content security policy
 * (the browser rule saying which code may run and which addresses the page
 * may talk to) can only be filled in once the build exists:
 *   1. connect-src: the page may talk only to THIS site's own Supabase
 *      project, not to any Supabase project (*.supabase.co). The address is
 *      known only at build time (testing and live differ).
 *   2. script-src: 'unsafe-inline' let any script written into the page run.
 *      Now only the inline scripts the build itself wrote may run, each named
 *      by its fingerprint (a sha256 hash of its exact text). A script slipped
 *      in later has a different fingerprint, so the browser refuses it.
 *
 * Usage:  node scripts/headers-finish.mjs            (from the repo root)
 *   Reads NEXT_PUBLIC_SUPABASE_URL. Without one it stops with an error,
 *   because a policy with no database address would break every screen.
 *
 * Never: run it before pitch-brand.mjs (that changes the build after it), or
 * loosen the policy to make a feature work without saying why in
 * web/public/_headers. The deploy runs it last, just before uploading.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = process.argv[2] ?? join('web', 'out')
const HEADERS = join(OUT, '_headers')

// ===== 1. This site's database address =====
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const host = url.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) {
  console.error(`headers-finish: NEXT_PUBLIC_SUPABASE_URL is missing or odd: "${url}"`)
  process.exit(1)
}
const secure = url.startsWith('https://')
const connect = secure ? `https://${host} wss://${host}` : `http://${host} ws://${host}`

// ===== 2. Every inline script the build wrote, by fingerprint =====
// Walks every .html file under web/out and hashes the text of each <script>
// that has no src (a src script is a file, allowed by 'self').
function htmlFiles(dir) {
  const found = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) found.push(...htmlFiles(path))
    else if (name.endsWith('.html')) found.push(path)
  }
  return found
}
const hashes = new Set()
for (const file of htmlFiles(OUT)) {
  const html = readFileSync(file, 'utf8')
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    hashes.add(`'sha256-${createHash('sha256').update(match[1], 'utf8').digest('base64')}'`)
  }
}
if (hashes.size === 0) {
  console.error('headers-finish: no inline scripts found. Is web/out built?')
  process.exit(1)
}

// ===== 3. Write them into the policy =====
let text = readFileSync(HEADERS, 'utf8')
const before = text
text = text.replace(
  "script-src 'self' 'unsafe-inline';",
  `script-src 'self' ${[...hashes].sort().join(' ')};`,
)
text = text.replace(
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co;",
  `connect-src 'self' ${connect};`,
)
// Both swaps must have happened on the policy line itself (the comments
// above it mention the old words). Otherwise _headers changed shape, and
// writing half a policy is worse than stopping.
const policy =
  text
    .split('\n')
    .find(
      (line) => line.trimStart().startsWith('Content-Security-Policy:') && !line.startsWith('#'),
    ) ?? ''
if (
  text === before ||
  policy.includes('*.supabase.co') ||
  /script-src[^;]*'unsafe-inline'/.test(policy)
) {
  console.error(
    'headers-finish: the policy in _headers was not in the expected shape. Nothing written.',
  )
  process.exit(1)
}
writeFileSync(HEADERS, text)
console.log(
  `headers-finish: ${hashes.size} inline scripts allowed by fingerprint; database ${host} only.`,
)
