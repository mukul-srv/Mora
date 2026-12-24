import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/mora-design.css'
import './styles/shell-migration.css'
import './styles/moodboard-migration.css'
import './styles/itemdetail-migration.css'
import './styles/timeline.css'
import App from './App.jsx'
import { openStore, load, takeSnapshot } from './utils/storage'
import { currentBackup } from './utils/exportMoraData'

openStore().then(() => {
  // Built before the first render, so it holds exactly what was loaded
  const items = load('mora_items', [])
  if (items.length) {
    takeSnapshot(currentBackup({ items, sources: load('mora_sources'), flags: load('mora_flags') }), { daily: true })
  }
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

// Offline shell for the web build only; the native app ships its own files
const native = window.__moraNativeAndroid || window.Capacitor?.isNativePlatform?.() || location.protocol === 'capacitor:'
if (import.meta.env.PROD && !native) navigator.serviceWorker?.register('/sw.js').catch(() => {})
