import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/mora-design.css'
import './assets/fonts/fonts.css'
import App from './App.jsx'
import { openStore, load, takeSnapshot } from './utils/storage'
import { currentBackup } from './utils/exportMoraData'

const root = createRoot(document.getElementById('root'))

openStore().then(() => {
  // Built before the first render, so it holds exactly what was loaded
  const items = load('mora_items', [])
  if (items.length) {
    takeSnapshot(currentBackup({ items, flags: load('mora_flags') }), { daily: true })
  }
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}).catch(() => {
  root.render(
    <main style={{ padding: '20vh 24px', textAlign: 'center' }}>
      <p>Your memories are safe on this device, but Mora could not open them just now.</p>
      <button type="button" onClick={() => location.reload()} style={{ marginTop: 16, padding: '8px 20px' }}>Try again</button>
    </main>,
  )
})

// Offline shell for the web build only; the native app ships its own files
const native = window.__moraNativeAndroid || window.Capacitor?.isNativePlatform?.() || location.protocol === 'capacitor:'
if (import.meta.env.PROD && !native) navigator.serviceWorker?.register('/sw.js').catch(() => {})
