/*
 * scripts/grow-units.mjs: every size measured by the window is divided by
 * --grow (web/app/grow.css, request 369).
 *
 * Why: on a big screen the app grows. A plain 100dvh grows too, and pushes the
 * bottom of the page, such as the Refresh button, off the screen. It looks
 * right on a laptop, so nobody would notice.
 *
 * Never: change a file. It only says where.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const faults = []
function look(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) look(path)
    else if (entry.name.endsWith('.css') && entry.name !== 'grow.css') read(path)
  }
}
function read(path) {
  // Comments become spaces, so the line numbers stay true.
  const text = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (one) =>
    one.replace(/[^\n]/g, ' '),
  )
  text.split('\n').forEach((line, at) => {
    for (const found of line.matchAll(/\d(?:[dsl]?v[wh]|vmin|vmax)\b(?! \/ var\(--grow\))/g))
      faults.push(`${path}:${at + 1}: ${line.trim()} (${found[0]})`)
  })
}
look('web/app')
look('web/components')
if (faults.length) {
  console.error('Divide these by var(--grow), see web/app/grow.css:\n' + faults.join('\n'))
  process.exit(1)
}
console.log('Sizes measured by the window: all divided by --grow.')
