import { Link, useLocation } from 'react-router-dom'

const navItems = [
  { to: '/moodboard',      icon: 'stack',           label: 'Library'     },
  { to: '/archive',        icon: 'archive',          label: 'Reflections' },
  { to: '/constellations', icon: 'graph',            label: 'Patterns'    },
  { to: '/timeline',       icon: 'calendar-blank',   label: 'Timeline'    },
]

// Settings stays reachable from the top bar menu; its slot is the capture action.
export default function BottomNav({ onCapture, captureAck = false }) {
  const location = useLocation()

  return (
    <nav className="m-bottomnav" aria-label="Bottom navigation">
      {navItems.map(({ to, icon, label }) => {
        const active = location.pathname === to
        return (
          <Link
            key={to}
            to={to}
            className={'m-bottomnav-item ' + (active ? 'is-active' : '')}
            aria-current={active ? 'page' : undefined}
          >
            <i className={'ph ph-' + icon} />
            <span>{label}</span>
          </Link>
        )
      })}
      <button type="button" className="m-bottomnav-item m-bottomnav-mora" onClick={onCapture} aria-label="Capture a thought">
        <i className="ph ph-bookmark-simple" />
        <span role="status">{captureAck ? 'Kept.' : 'Capture'}</span>
      </button>
    </nav>
  )
}
