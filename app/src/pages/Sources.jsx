import { useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { arrivalsByPath } from '../utils/waysIn'
import { relativeTime } from '../utils/relativeTime'

const WAYS = [
  { id: 'written', icon: 'feather', name: 'Written here in Mora', how: 'Choose Capture a thought, then write a few words or paste a link.' },
  { id: 'extension', icon: 'puzzle-piece', name: 'The browser extension', how: 'On any page, use Keep in Mora from the menu, the Mora button or Alt+Shift+K. It arrives when Mora is open.' },
  { id: 'android', icon: 'android-logo', name: 'The Android share sheet', how: 'In another app on your phone, choose Share, then Mora. It needs the Mora app for Android.' },
]

function arrivalLine({ count, last }) {
  if (count === 0) return 'Nothing has arrived this way yet.'
  return `${count} kept. The last arrived ${last ? relativeTime(last) : 'some time ago'}.`
}

export default function Sources() {
  const { items } = useApp()
  const arrivals = useMemo(() => arrivalsByPath(items), [items])

  return (
    <div className="m-compose-page">
      <p className="m-compose-page-sub">The ways something can reach your library today.</p>

      {WAYS.map(way => (
        <section key={way.id} style={{ borderTop: '1px solid var(--mora-rule-soft)', padding: '24px 0' }}>
          <h2 style={{ fontFamily: 'var(--mora-font-serif)', fontSize: 22, fontWeight: 500, color: 'var(--mora-ink)', margin: '0 0 8px' }}>
            <i className={'ph ph-' + way.icon} aria-hidden="true" style={{ marginRight: 10, color: 'var(--mora-ink-3)' }} />
            {way.name}
          </h2>
          <p style={{ fontFamily: 'var(--mora-font-serif)', fontSize: 16, lineHeight: 1.55, color: 'var(--mora-ink-2)', margin: '0 0 8px' }}>{way.how}</p>
          <p className="m-form-hint" style={{ margin: 0 }}>{arrivalLine(arrivals[way.id])}</p>
        </section>
      ))}

      <p className="m-form-hint" style={{ borderTop: '1px solid var(--mora-rule-soft)', paddingTop: 24 }}>
        Not yet: connecting Spotify, YouTube, Instagram or Pinterest. Their links can still be kept by hand.
      </p>
    </div>
  )
}
