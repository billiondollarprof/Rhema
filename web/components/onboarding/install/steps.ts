/*
 * The installation guide's words: each phone, step by step.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: name a button the phone does not show.
 */
'use client'

import type { Platform } from '@/lib/install/device'
import { BRAND } from '@/lib/brand/brand'

// ===== 1. The steps for each device =====
export type Scene =
  | 'share' // Safari, the Share button (bottom on iPhone, top right on iPad)
  | 'sheet-top' // the Share menu as it opens, before scrolling
  | 'sheet-scrolled' // the Share menu scrolled down to Add to Home Screen
  | 'confirm' // the box with Add (or Install) at the top right
  | 'home' // the home screen with the RHEMA icon
  | 'app-open' // RHEMA open, full screen
  | 'mac-file' // Mac Safari, File in the menu bar
  | 'mac-dock-item' // the File menu, Add to Dock
  | 'mac-dock' // the Dock with the RHEMA icon
  | 'android-menu' // Chrome on Android, the three dots
  | 'android-install' // the Chrome menu, Install app
  | 'desktop-icon' // Chrome or Edge, the install icon in the address bar

type Step = { scene: Scene; words: string }
export type Device = Exclude<Platform, 'other'>

export const GUIDES: Record<Device, Step[]> = {
  iphone: [
    { scene: 'share', words: 'In Safari, tap the Share button at the bottom of the screen.' },
    { scene: 'sheet-top', words: 'A menu opens. Scroll down the menu with your finger.' },
    { scene: 'sheet-scrolled', words: 'Tap Add to Home Screen.' },
    { scene: 'confirm', words: 'Tap Add at the top right.' },
    { scene: 'home', words: `Go to your home screen and tap the ${BRAND.short} icon.` },
    { scene: 'app-open', words: `${BRAND.short} opens on its own. Sign in, and you are done.` },
  ],
  ipad: [
    { scene: 'share', words: 'In Safari, tap the Share button at the top right of the screen.' },
    { scene: 'sheet-top', words: 'A menu opens. Scroll down the menu with your finger.' },
    { scene: 'sheet-scrolled', words: 'Tap Add to Home Screen.' },
    { scene: 'confirm', words: 'Tap Add at the top right.' },
    { scene: 'home', words: `Go to your home screen and tap the ${BRAND.short} icon.` },
    { scene: 'app-open', words: `${BRAND.short} opens on its own. Sign in, and you are done.` },
  ],
  'mac-safari': [
    { scene: 'mac-file', words: 'In Safari, click File in the menu bar at the top of the screen.' },
    { scene: 'mac-dock-item', words: 'Click Add to Dock.' },
    { scene: 'confirm', words: 'Click Add.' },
    { scene: 'mac-dock', words: `Click the ${BRAND.short} icon in the Dock.` },
    {
      scene: 'app-open',
      words: `${BRAND.short} opens in its own window. Sign in, and you are done.`,
    },
  ],
  android: [
    { scene: 'android-menu', words: 'In Chrome, tap the three dots at the top right.' },
    {
      scene: 'android-install',
      words: 'Tap Install app. On some phones it says Add to Home screen.',
    },
    { scene: 'confirm', words: 'Tap Install.' },
    { scene: 'home', words: `Go to your home screen and tap the ${BRAND.short} icon.` },
    { scene: 'app-open', words: `${BRAND.short} opens on its own. Sign in, and you are done.` },
  ],
  desktop: [
    {
      scene: 'desktop-icon',
      words: 'In Chrome or Edge, click the install icon at the right of the address bar.',
    },
    { scene: 'confirm', words: 'Click Install.' },
    {
      scene: 'app-open',
      words: `${BRAND.short} opens in its own window. Next time, open it from your apps.`,
    },
  ],
}
