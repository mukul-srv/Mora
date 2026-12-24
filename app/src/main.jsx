import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/mora-design.css'
import './styles/shell-migration.css'
import './styles/moodboard-migration.css'
import './styles/itemdetail-migration.css'
import './styles/timeline.css'
import App from './App.jsx'
import { openStore } from './utils/storage'

openStore().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
