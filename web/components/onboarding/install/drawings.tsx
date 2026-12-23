/*
 * The small drawings the installation guide's pictures are made of.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: use a real person's screen.
 */
'use client'

import styles from '../onboarding.module.css'

// ===== 2. The drawings =====
// The ringed spot to tap, with its numbered arrow. The arrow comes in from
// whichever side has room, and from above when the spot is near the
// bottom, so the arrow and its number never run off the picture or cover
// the words. `side` forces left (-1) or right (1) where words sit nearby.
export function Target({
  x,
  y,
  step,
  side,
}: {
  x: number
  y: number
  step: number
  side?: 1 | -1
}) {
  const across = side ?? (x < 100 ? 1 : -1)
  const down = y > 150 ? -1 : 1
  const tipX = x + across * 14
  const tipY = y + down * 12
  return (
    <g>
      <circle className={styles.pulse} cx={x} cy={y} r="14" />
      <circle cx={x} cy={y} r="14" fill="none" stroke="#e53935" strokeWidth="2.5" />
      <g className={styles.arrow}>
        <path
          d={`M${x + across * 34} ${y + down * 30} L${tipX} ${tipY}`}
          stroke="#e53935"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d={`M${tipX} ${tipY} l${across * 9} ${down} M${tipX} ${tipY} l${across} ${down * 9}`}
          stroke="#e53935"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx={x + across * 42} cy={y + down * 37} r="10" fill="#e53935" />
        <text
          x={x + across * 42}
          y={y + down * 37 + 4}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#fff"
        >
          {step}
        </text>
      </g>
    </g>
  )
}

export const ShareIcon = ({ x, y }: { x: number; y: number }) => (
  <g stroke="#1f5fd0" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={`M${x - 6} ${y - 2} h-3 v12 h18 v-12 h-3`} />
    <path d={`M${x} ${y - 10} v13 M${x - 4} ${y - 6} l4 -4 l4 4`} />
  </g>
)

export const RhemaIcon = ({ x, y, size = 30 }: { x: number; y: number; size?: number }) => (
  <g>
    {/* The app icon as it looks once installed: the hospital's logo on white. */}
    <rect x={x} y={y} width={size} height={size} rx={size * 0.24} fill="#fff" stroke="#d5dde8" />
    <image
      href="/logo.webp"
      x={x + size * 0.07}
      y={y + size * 0.07}
      width={size * 0.86}
      height={size * 0.86}
    />
  </g>
)

// Grey bars standing in for the page's text.
export const Lines = ({
  x,
  y,
  rows,
  width = 90,
}: {
  x: number
  y: number
  rows: number
  width?: number
}) => (
  <>
    {Array.from({ length: rows }, (_, i) => (
      <rect
        key={i}
        x={x}
        y={y + i * 12}
        width={i % 2 ? width * 0.75 : width}
        height="5"
        rx="2.5"
        fill="#e5eaf2"
      />
    ))}
  </>
)

// One row of the Share menu.
function Row({
  x,
  y,
  w,
  label,
  on,
}: {
  x: number
  y: number
  w: number
  label: string
  on?: boolean
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="17" rx="0" fill={on ? '#e8f0fd' : '#fff'} />
      <text x={x + 6} y={y + 12} fontSize="9" fontWeight={on ? 700 : 500} fill="#0f2238">
        {label}
      </text>
    </g>
  )
}

// The Share menu: people, apps, then the list. `scrolled` shows the lower
// part of the list, where Add to Home Screen is.
export function ShareSheet({
  x,
  y,
  w,
  scrolled,
}: {
  x: number
  y: number
  w: number
  scrolled: boolean
}) {
  const top = ['Copy', 'Add to Reading List', 'Add Bookmark']
  const lower = [
    'Add to Favourites',
    'Add to Quick Note',
    'Find on Page',
    'Add to Home Screen',
    'Markup',
  ]
  return (
    <g>
      <rect x={x} y={y} width={w} height="150" rx="10" fill="#f1f4f9" stroke="#e5eaf2" />
      {scrolled ? (
        lower.map((label, i) => (
          <Row
            key={label}
            x={x + 6}
            y={y + 10 + i * 19}
            w={w - 12}
            label={label}
            on={label === 'Add to Home Screen'}
          />
        ))
      ) : (
        <g className={styles.scrollHint}>
          {/* People you message often */}
          <circle cx={x + 22} cy={y + 20} r="9" fill="#cbd5e1" />
          <rect x={x + 12} y={y + 32} width="20" height="3" rx="1.5" fill="#cbd5e1" />
          {/* App icons: AirDrop, Mail, Notes, Reminders */}
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={x + 10 + i * 24}
              y={y + 44}
              width="16"
              height="16"
              rx="4"
              fill={['#cfe0fb', '#4a86ee', '#fde68a', '#e5eaf2'][i]}
            />
          ))}
          {top.map((label, i) => (
            <Row key={label} x={x + 6} y={y + 72 + i * 19} w={w - 12} label={label} />
          ))}
        </g>
      )}
    </g>
  )
}

// A swipe up sign, to show "scroll down the menu". It sits beside the menu,
// never on a row, and it is grey, because red rings are kept for the one
// thing to tap (Anthony, 2026-10-30: "you only circle and highlight what
// they need to click").
export function Swipe({ x, y }: { x: number; y: number }) {
  return (
    <g
      className={styles.swipe}
      stroke="#64748b"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={`M${x} ${y} v-34 M${x - 6} ${y - 28} l6 -6 l6 6`} strokeWidth="2.5" />
      <path d={`M${x - 7} ${y + 4} q7 8 14 0`} strokeWidth="2" />
      <text
        x={x}
        y={y + 18}
        textAnchor="middle"
        fontSize="9"
        fontWeight="700"
        fill="#64748b"
        stroke="none"
      >
        Scroll
      </text>
    </g>
  )
}

export function PhoneFrame({ tablet, children }: { tablet: boolean; children: React.ReactNode }) {
  return tablet ? (
    <>
      <rect
        x="10"
        y="12"
        width="240"
        height="196"
        rx="14"
        fill="#fff"
        stroke="#0f2238"
        strokeWidth="3"
      />
      {children}
    </>
  ) : (
    <>
      <rect
        x="70"
        y="6"
        width="120"
        height="208"
        rx="18"
        fill="#fff"
        stroke="#0f2238"
        strokeWidth="3"
      />
      <rect x="110" y="12" width="40" height="7" rx="3.5" fill="#0f2238" />
      {children}
    </>
  )
}
