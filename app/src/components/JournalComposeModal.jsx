import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { planCapture } from '../utils/planCapture'

// The draft lives in the parent so closing or opening a duplicate never discards typed words.
export default function JournalComposeModal({ items, draft, onDraftChange, onClose, onCancel, onSave, onOpenExisting }) {
  const { text, tags } = draft
  const [notice, setNotice] = useState(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [opener] = useState(() => document.activeElement)
  const dialogRef = useRef(null)
  const textRef = useRef(null)

  useEffect(() => {
    textRef.current?.focus()
    return () => { if (opener?.isConnected) opener.focus() }
  }, [opener])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') return onClose()
      if (event.key !== 'Tab') return

      const focusable = [...dialogRef.current.querySelectorAll('button:not([disabled]), textarea, input')]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const outside = !dialogRef.current.contains(document.activeElement)

      if (event.shiftKey && (outside || document.activeElement === first)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (outside || document.activeElement === last)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const canSave = text.trim().length > 0

  const change = (patch) => {
    setNotice(null)
    onDraftChange({ ...draft, ...patch })
  }

  const handleSave = async () => {
    if (savingRef.current) return // a second click must not keep it twice
    savingRef.current = true
    setSaving(true)
    try {
      const { item, existing } = planCapture(text, tags, items)
      if (existing) setNotice({ existing })
      else if (!item || !await onSave(item)) setNotice({ failed: true })
    } catch {
      setNotice({ failed: true })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return createPortal(
    <div className="m-compose-modal-scrim" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={dialogRef} className="m-compose-modal" role="dialog" aria-modal="true" aria-labelledby="mora-compose-title">
        <header className="m-compose-modal-head">
          <span id="mora-compose-title" className="m-eyebrow">A THOUGHT</span>
          <button type="button" onClick={onClose} className="m-compose-modal-close" aria-label="Close capture">
            <i className="ph ph-x" />
          </button>
        </header>

        <textarea
          ref={textRef}
          aria-label="A thought, or a link to keep"
          value={text}
          onChange={event => change({ text: event.target.value })}
          placeholder="What's worth remembering?"
          rows={6}
          readOnly={saving}
          className="m-compose-modal-textarea"
        />

        <div className="m-compose-modal-tags">
          <i className="ph ph-hash" />
          <input
            value={tags}
            onChange={event => change({ tags: event.target.value })}
            placeholder="add tags…"
            aria-label="Add tags"
            readOnly={saving}
          />
        </div>

        {notice?.existing ? (
          <p role="status" className="m-compose-modal-notice">
            Already kept.{' '}
            <button type="button" className="m-btn m-btn-ghost" onClick={() => onOpenExisting(notice.existing.id)}>Open it</button>
          </p>
        ) : null}
        {notice?.failed ? (
          <p role="alert" className="m-compose-modal-notice">Something didn’t land. Your words are still here.</p>
        ) : null}

        <footer className="m-compose-modal-foot">
          <span className="m-compose-modal-meta">Kept locally. Never sent.</span>
          <div className="m-compose-modal-actions">
            <button type="button" className="m-btn m-btn-ghost" onClick={onCancel}>Cancel</button>
            <button type="button" className="m-btn m-btn-primary" onClick={handleSave} disabled={!canSave || saving}>
              <i className="ph-fill ph-bookmark-simple" />
              Keep
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  )
}
