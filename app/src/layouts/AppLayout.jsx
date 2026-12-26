import { Outlet, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import SideNav from './SideNav'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import JournalComposeModal from '../components/JournalComposeModal'
import FloatingCompanion from '../components/FloatingCompanion'
import { useApp } from '../context/AppContext'
import { logEvent } from '../utils/eventLogger'
import { usesServerPreview } from '../utils/enrichCapturedItem'

const EMPTY_DRAFT = { text: '', tags: '' }

export default function AppLayout() {
  const { items, keepItem, enrichLater, storageError } = useApp()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [query, setQuery] = useState('')
  const [isComposeOpen, setIsComposeOpen] = useState(false)
  const [captureAck, setCaptureAck] = useState(false)

  const openCompose = () => setIsComposeOpen(true)
  const closeCompose = () => setIsComposeOpen(false)

  const cancelCompose = () => {
    setDraft(EMPTY_DRAFT)
    closeCompose()
  }

  const openExisting = (id) => {
    closeCompose()
    navigate(`/item/${encodeURIComponent(id)}`)
  }

  const handleComposeSave = async (entry) => {
    // Write first: if the device refuses, the modal stays open with the words in it.
    if (!await keepItem(entry.id, list => [entry, ...list])) return false

    logEvent(entry.id, 'save')
    if (usesServerPreview()) enrichLater(entry)
    setDraft(EMPTY_DRAFT)
    setIsComposeOpen(false)
    setCaptureAck(true)
    window.setTimeout(() => setCaptureAck(false), 1500)
    return true
  }

  return (
    <div className="m-shell mora">
      <SideNav onCapture={openCompose} captureAck={captureAck} />
      <main className="m-main">
        <TopBar query={query} onQueryChange={setQuery} />
        <div className="m-content">
          {storageError ? (
            <p role="alert" className="m-form-hint">Mora couldn't save your latest changes on this device.</p>
          ) : null}
          <Outlet context={{ query, setQuery, openCompose }} />
        </div>
      </main>
      <span role="status" className="m-visually-hidden">{captureAck ? 'Kept.' : ''}</span>
      <BottomNav onCapture={openCompose} captureAck={captureAck} />
      {isComposeOpen ? (
        <JournalComposeModal
          items={items}
          draft={draft}
          onDraftChange={setDraft}
          onClose={closeCompose}
          onCancel={cancelCompose}
          onSave={handleComposeSave}
          onOpenExisting={openExisting}
        />
      ) : null}
      <FloatingCompanion />
    </div>
  )
}
