/*
 * The picture for one step of the installation guide.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: use a real person's screen.
 */
'use client'

import { BRAND } from '@/lib/brand/brand'
import { type Scene, type Device } from './steps'
import { PhoneFrame, ShareIcon, Lines, Target, ShareSheet, Swipe, RhemaIcon } from './drawings'

export function SceneDrawing({
  scene,
  step,
  device,
}: {
  scene: Scene
  step: number
  device: Device
}) {
  const tablet = device === 'ipad'
  const computer = device === 'mac-safari' || device === 'desktop'

  // Phone and tablet scenes share the shapes; only the places differ.
  const sheet = tablet ? { x: 96, y: 34, w: 120 } : { x: 74, y: 56, w: 112 }

  switch (scene) {
    case 'share':
      return tablet ? (
        <PhoneFrame tablet>
          <rect x="20" y="22" width="220" height="20" rx="6" fill="#f1f4f9" />
          <text x="30" y="35" fontSize="7.5" fill="#64748b">
            rhemamedical.app
          </text>
          <ShareIcon x={196} y={33} />
          {/* The real iPad bar: Share, then +, then the tabs button. */}
          <path d="M212 33 h8 M216 29 v8" stroke="#1f5fd0" strokeWidth="2" strokeLinecap="round" />
          <g stroke="#1f5fd0" strokeWidth="1.6" fill="none">
            <rect x="226" y="28" width="8" height="8" rx="1.5" />
            <rect x="229" y="25.5" width="8" height="8" rx="1.5" />
          </g>
          <Lines x={30} y={56} rows={10} width={150} />
          <Target x={196} y={31} step={step} />
        </PhoneFrame>
      ) : (
        <PhoneFrame tablet={false}>
          <Lines x={84} y={36} rows={9} />
          <rect x="73" y="176" width="114" height="34" fill="#f1f4f9" />
          <text x="130" y="170" textAnchor="middle" fontSize="7" fill="#64748b">
            rhemamedical.app
          </text>
          {/* The real iPhone bar: back, forward, Share, bookmarks, tabs. */}
          <g
            stroke="#1f5fd0"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M92 188 l-5 5 l5 5" />
            <path d="M107 188 l5 5 l-5 5" />
            <path d="M146 188 v10 M146 188 q4 -2 8 0 v10 q-4 -2 -8 0" />
            <rect x="166" y="188" width="8" height="8" rx="1.5" />
            <rect x="169" y="185.5" width="8" height="8" rx="1.5" />
          </g>
          <ShareIcon x={130} y={193} />
          <Target x={130} y={191} step={step} />
        </PhoneFrame>
      )
    case 'sheet-top':
      return (
        <PhoneFrame tablet={tablet}>
          {tablet ? <Lines x={24} y={40} rows={10} width={80} /> : null}
          <ShareSheet x={sheet.x} y={sheet.y} w={sheet.w} scrolled={false} />
          <Swipe x={tablet ? sheet.x - 18 : sheet.x + sheet.w + 24} y={sheet.y + 120} />
        </PhoneFrame>
      )
    case 'sheet-scrolled':
      return (
        <PhoneFrame tablet={tablet}>
          {tablet ? <Lines x={24} y={40} rows={10} width={80} /> : null}
          <ShareSheet x={sheet.x} y={sheet.y} w={sheet.w} scrolled />
          <Target x={sheet.x + 48} y={sheet.y + 76} step={step} side={1} />
        </PhoneFrame>
      )
    case 'confirm': {
      const label = device === 'android' || device === 'desktop' ? 'Install' : 'Add'
      if (computer) {
        return (
          <>
            <rect
              x="10"
              y="20"
              width="240"
              height="160"
              rx="10"
              fill="#fff"
              stroke="#0f2238"
              strokeWidth="3"
            />
            <rect x="60" y="56" width="140" height="80" rx="10" fill="#f1f4f9" stroke="#e5eaf2" />
            <RhemaIcon x={72} y={68} size={26} />
            <text x="106" y="85" fontSize="9" fontWeight="700" fill="#0f2238">
              Install {BRAND.short}?
            </text>
            <rect x="140" y="110" width="50" height="18" rx="6" fill="#1f5fd0" />
            <text x="165" y="122" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">
              {label}
            </text>
            <Target x={165} y={119} step={step} />
          </>
        )
      }
      return (
        <PhoneFrame tablet={tablet}>
          <rect x={sheet.x} y={sheet.y - 20} width={sheet.w} height="80" rx="10" fill="#f1f4f9" />
          <text x={sheet.x + 8} y={sheet.y - 6} fontSize="7.5" fill="#1f5fd0">
            Cancel
          </text>
          <text
            x={sheet.x + sheet.w - 8}
            y={sheet.y - 6}
            textAnchor="end"
            fontSize="7.5"
            fontWeight="700"
            fill="#1f5fd0"
          >
            {label}
          </text>
          <RhemaIcon x={sheet.x + 10} y={sheet.y + 6} size={26} />
          <text x={sheet.x + 42} y={sheet.y + 23} fontSize="9" fontWeight="700" fill="#0f2238">
            {BRAND.short}
          </text>
          <Target x={sheet.x + sheet.w - 18} y={sheet.y - 9} step={step} side={1} />
        </PhoneFrame>
      )
    }
    case 'home': {
      const cols = tablet ? 7 : 4
      const ox = tablet ? 30 : 84
      const oy = tablet ? 32 : 40
      const gap = tablet ? 30 : 24
      return (
        <PhoneFrame tablet={tablet}>
          {Array.from({ length: cols * 3 }, (_, i) => (
            <rect
              key={i}
              x={ox + (i % cols) * gap}
              y={oy + Math.floor(i / cols) * 30}
              width="18"
              height="18"
              rx="5"
              fill="#cbd5e1"
            />
          ))}
          <RhemaIcon x={ox} y={oy + 90} size={20} />
          <text x={ox + 10} y={oy + 120} textAnchor="middle" fontSize="6.5" fill="#0f2238">
            {BRAND.short}
          </text>
          <Target x={ox + 10} y={oy + 100} step={step} />
        </PhoneFrame>
      )
    }
    case 'app-open':
      if (computer) {
        return (
          <>
            <rect
              x="10"
              y="20"
              width="240"
              height="160"
              rx="10"
              fill="#fff"
              stroke="#0f2238"
              strokeWidth="3"
            />
            <rect x="10" y="20" width="240" height="22" fill="#0a2a5e" />
            <text x="22" y="35" fontSize="8" fontWeight="700" fill="#fff">
              {BRAND.short}
            </text>
            <RhemaIcon x={112} y={70} size={36} />
            <rect x="90" y="120" width="80" height="16" rx="6" fill="#1f5fd0" />
            <text x="130" y="131" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#fff">
              Sign in
            </text>
          </>
        )
      }
      return (
        <PhoneFrame tablet={tablet}>
          <rect
            x={tablet ? 12 : 72}
            y={tablet ? 14 : 8}
            width={tablet ? 236 : 116}
            height={tablet ? 192 : 204}
            rx={tablet ? 12 : 16}
            fill="url(#rhemaBlue)"
          />
          <RhemaIcon x={tablet ? 112 : 112} y={tablet ? 70 : 78} size={36} />
          <text
            x="130"
            y={tablet ? 128 : 136}
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill="#fff"
          >
            {BRAND.short}
          </text>
          <rect x="100" y={tablet ? 140 : 150} width="60" height="16" rx="6" fill="#fff" />
          <text
            x="130"
            y={tablet ? 151 : 161}
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fill="#0a2a5e"
          >
            Sign in
          </text>
        </PhoneFrame>
      )
    case 'mac-file':
    case 'mac-dock-item':
      return (
        <>
          <rect
            x="10"
            y="20"
            width="240"
            height="160"
            rx="10"
            fill="#fff"
            stroke="#0f2238"
            strokeWidth="3"
          />
          <rect x="10" y="20" width="240" height="16" fill="#f1f4f9" />
          {['Safari', 'File', 'Edit', 'View'].map((label, i) => (
            <text
              key={label}
              x={22 + i * 34}
              y={31}
              fontSize="8"
              fontWeight={label === 'File' ? 700 : 400}
              fill="#0f2238"
            >
              {label}
            </text>
          ))}
          {scene === 'mac-dock-item' ? (
            <g>
              <rect x="52" y="38" width="96" height="70" rx="6" fill="#fff" stroke="#e5eaf2" />
              {['New Window', 'Open File…', 'Add to Dock…', 'Close Window'].map((label, i) => (
                <g key={label}>
                  <rect
                    x="56"
                    y={42 + i * 16}
                    width="88"
                    height="13"
                    rx="3"
                    fill={i === 2 ? '#1f5fd0' : 'none'}
                  />
                  <text x="60" y={51 + i * 16} fontSize="7.5" fill={i === 2 ? '#fff' : '#0f2238'}>
                    {label}
                  </text>
                </g>
              ))}
              <Target x={120} y={74} step={step} />
            </g>
          ) : (
            <>
              <Lines x={30} y={50} rows={9} width={160} />
              <Target x={64} y={28} step={step} />
            </>
          )}
        </>
      )
    case 'mac-dock':
      return (
        <>
          <rect
            x="10"
            y="20"
            width="240"
            height="160"
            rx="10"
            fill="#fff"
            stroke="#0f2238"
            strokeWidth="3"
          />
          <Lines x={30} y={40} rows={7} width={160} />
          <rect x="50" y="150" width="160" height="26" rx="8" fill="#f1f4f9" stroke="#e5eaf2" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={60 + i * 26} y="154" width="18" height="18" rx="5" fill="#cbd5e1" />
          ))}
          <RhemaIcon x={166} y={154} size={18} />
          <Target x={175} y={163} step={step} />
        </>
      )
    case 'android-menu':
    case 'android-install':
      return (
        <PhoneFrame tablet={false}>
          <rect x="74" y="24" width="112" height="20" rx="4" fill="#f1f4f9" />
          <text x="80" y="37" fontSize="7" fill="#64748b">
            rhemamedical.app
          </text>
          {[0, 1, 2].map((i) => (
            <circle key={i} cx="178" cy={29 + i * 5} r="1.6" fill="#0f2238" />
          ))}
          {scene === 'android-install' ? (
            <g>
              <rect x="104" y="46" width="84" height="84" rx="6" fill="#fff" stroke="#e5eaf2" />
              {['New tab', 'Bookmarks', 'History', 'Install app'].map((label, i) => (
                <g key={label}>
                  <rect
                    x="108"
                    y={50 + i * 19}
                    width="76"
                    height="15"
                    rx="3"
                    fill={i === 3 ? '#e8f0fd' : 'none'}
                  />
                  <text
                    x="112"
                    y={60 + i * 19}
                    fontSize="7.5"
                    fontWeight={i === 3 ? 700 : 400}
                    fill="#0f2238"
                  >
                    {label}
                  </text>
                </g>
              ))}
              <Target x={132} y={115} step={step} side={1} />
            </g>
          ) : (
            <>
              <Lines x={84} y={56} rows={9} />
              <Target x={178} y={34} step={step} />
            </>
          )}
        </PhoneFrame>
      )
    case 'desktop-icon':
      return (
        <>
          <rect
            x="10"
            y="20"
            width="240"
            height="160"
            rx="10"
            fill="#fff"
            stroke="#0f2238"
            strokeWidth="3"
          />
          <rect x="20" y="30" width="220" height="18" rx="9" fill="#f1f4f9" />
          <text x="32" y="42" fontSize="8" fill="#64748b">
            rhemamedical.app
          </text>
          <g stroke="#0f2238" strokeWidth="1.5" fill="none" strokeLinecap="round">
            <rect x="214" y="34" width="12" height="10" rx="2" />
            <path d="M220 36 v5 M218 39 l2 2 l2 -2" />
          </g>
          <Lines x={30} y={60} rows={8} width={160} />
          <Target x={220} y={39} step={step} />
        </>
      )
  }
}
