/*
 * web/vitest.config.mts: tells the unit tests that "@/" means this folder,
 * as it does in the app.
 *
 * Why: a test of lib/warm needs files that use "@/" (request 363, 2026-12-23).
 * Never: leave a test file out here.
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '') } },
})
