import { useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { downloadBackup, currentBackup } from '../utils/exportMoraData'
import { importMoraData } from '../utils/importMoraData'
import { save, takeSnapshot } from '../utils/storage'
import { usesServerPreview } from '../utils/enrichCapturedItem'
import EarlierCopies from '../components/EarlierCopies'
import { dedupeIds } from '../utils/migrateItem'

export default function Settings() {
  const fileInputRef = useRef(null)
  const { items, flags, setItems, setFlags, setSelectedItemId, behaviorSignals } = useApp()

  const [importStatus, setImportStatus] = useState(null)
  const [importPreview, setImportPreview] = useState(null)
  const [importError, setImportError] = useState(null)

  const handleExport = () => downloadBackup({ items, flags })

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportStatus(null)
    setImportError(null)

    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result
      if (typeof content !== 'string') {
        setImportStatus('error')
        setImportError('That file could not be read.')
        return
      }

      const result = importMoraData(content)
      if (!result.ok) {
        setImportStatus('error')
        setImportError(result.error)
      } else {
        setImportPreview(result.data)
        setImportStatus('previewing')
      }
    }
    reader.onerror = () => {
      setImportStatus('error')
      setImportError('That file could not be read.')
    }
    reader.readAsText(file)

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const replaceArchive = async (data) => {
    downloadBackup({ items, flags }, 'mora_backup_before_import.json')
    if (await takeSnapshot(currentBackup({ items, flags })) === false) {
      setImportStatus('error')
      setImportError('Mora could not keep a copy of what is here first, so nothing was changed.')
      return false
    }
    if (data.events) save('mora_events', data.events)
    if (data.dismissedHints) save('mora_dismissed_hints', data.dismissedHints)
    setItems(dedupeIds(data.items))
    setFlags(data.flags)
    setSelectedItemId(null)
    return true
  }

  const handleConfirmImport = async () => {
    if (!importPreview) return
    setImportPreview(null) // no second click while the copy is taken
    if (await replaceArchive(importPreview)) setImportStatus('success')
  }

  const handleCancelImport = () => {
    setImportPreview(null)
    setImportStatus(null)
    setImportError(null)
  }

  return (
    <div className="m-compose-page">
      <p className="m-compose-page-sub" style={{ marginTop: 24 }}>
        Your memories stay on this device. Keep a copy of your own.
        {usesServerPreview() && ' When you save a link, its address is sent to Mora’s server to fetch a title and image.'}
      </p>

      {/* Data Management Section */}
      <section style={{ marginBottom: 48 }}>
        <h2 style={{ fontFamily: 'var(--mora-font-serif)', fontSize: 20, color: 'var(--mora-ink)', marginBottom: 24, fontWeight: 400 }}>
          Data management
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 400 }}>
          <button
            onClick={handleExport}
            className="m-btn m-btn-primary"
            style={{ justifyContent: 'center', padding: '12px 16px' }}
          >
            <i className="ph ph-download-simple" />
            Export Backup
          </button>

          <div style={{ position: 'relative' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileSelect}
              style={{ display: 'none' }}
              aria-label="Import backup file"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="m-btn m-btn-ghost"
              style={{ width: '100%', justifyContent: 'center', padding: '12px 16px', border: '1px solid var(--mora-rule-soft)' }}
            >
              <i className="ph ph-upload-simple" />
              Import Backup
            </button>
          </div>

          {/* Import preview / confirm */}
          {importStatus === 'previewing' && importPreview && (
            <div style={{
              background: 'var(--mora-paper-deep)',
              border: '1px solid var(--mora-rule-soft)',
              borderRadius: 10,
              padding: '16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <div>
                <span className="m-eyebrow">This backup holds</span>
                <p className="m-signal-text" style={{ marginTop: 4 }}>
                  {importPreview.items.length} {importPreview.items.length === 1 ? 'memory' : 'memories'}
                </p>
              </div>
              <p className="m-form-hint" style={{ margin: 0, color: 'var(--mora-ink-muted)' }}>
                This will replace what you have kept. Mora starts a backup download first; keep your own export if you are on a phone.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={handleConfirmImport}
                  className="m-btn m-btn-primary"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px 12px', fontSize: 14 }}
                >
                  Replace everything
                </button>
                <button
                  onClick={handleCancelImport}
                  className="m-btn m-btn-ghost"
                  style={{ flex: 1, justifyContent: 'center', padding: '10px 12px', fontSize: 14, border: '1px solid var(--mora-rule-soft)' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Success message */}
          {importStatus === 'success' && (
            <p className="m-form-hint" style={{ margin: 0, color: 'var(--mora-accent, #5a7a5a)' }}>
              Your backup is back in place.
            </p>
          )}

          {/* Error message */}
          {importStatus === 'error' && (
            <p className="m-form-hint" style={{ margin: 0, color: 'var(--mora-error, #a05050)' }}>
              {importError || 'That backup did not land.'}
            </p>
          )}
        </div>

        <p className="m-form-hint" style={{ marginTop: 16 }}>
          Export your memories and notes as a JSON file. Import to restore from backup.
        </p>
      </section>

      <EarlierCopies onReturn={replaceArchive} />

      {/* Memory Signals Section */}
      {behaviorSignals && items.length > 0 && (
        <section style={{ marginBottom: 48 }}>
          <h2 style={{ fontFamily: 'var(--mora-font-serif)', fontSize: 20, color: 'var(--mora-ink)', marginBottom: 8, fontWeight: 400 }}>
            Memory signals
          </h2>
          <p className="m-form-hint" style={{ marginBottom: 24 }}>Derived from your saves. No tracking.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 400 }}>
            {behaviorSignals.topSources[0] && (
              <div style={{ background: 'var(--mora-paper-deep)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--mora-rule-soft)' }}>
                <span className="m-eyebrow">You save most often from</span>
                <p className="m-signal-text" style={{ marginTop: 4, textTransform: 'capitalize' }}>{behaviorSignals.topSources[0].source}</p>
              </div>
            )}
            {behaviorSignals.topTags[0] && (
              <div style={{ background: 'var(--mora-paper-deep)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--mora-rule-soft)' }}>
                <span className="m-eyebrow">You save a lot of</span>
                <p className="m-signal-text" style={{ marginTop: 4 }}>
                  {behaviorSignals.topTags.slice(0, 3).map(t => t.tag).join(', ')}
                </p>
              </div>
            )}
            {behaviorSignals.dominantType && (
              <div style={{ background: 'var(--mora-paper-deep)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--mora-rule-soft)' }}>
                <span className="m-eyebrow">Mostly</span>
                <p className="m-signal-text" style={{ marginTop: 4, textTransform: 'capitalize' }}>{behaviorSignals.dominantType}</p>
              </div>
            )}
            <div style={{ background: 'var(--mora-paper-deep)', padding: '16px 20px', borderRadius: 10, border: '1px solid var(--mora-rule-soft)' }}>
              <span className="m-eyebrow">This past week</span>
              <p className="m-signal-text" style={{ marginTop: 4 }}>{{ low: 'A few, or none', medium: 'A handful', high: 'A good many' }[behaviorSignals.saveFrequency]}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
