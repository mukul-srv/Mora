import { useEffect, useState } from 'react'
import { listSnapshots } from '../utils/storage'
import { importMoraData } from '../utils/importMoraData'

const formatDate = at => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function EarlierCopies({ onReturn }) {
  const [copies, setCopies] = useState([])
  const [asking, setAsking] = useState(null)
  const [message, setMessage] = useState('')

  useEffect(() => { listSnapshots().then(setCopies) }, [])

  if (!copies.length) return null

  const returnTo = async (payload) => {
    setAsking(null)
    const result = importMoraData(payload)
    if (!result.ok) return setMessage('Something didn’t land.')
    if (!await onReturn(result.data)) return setMessage('Something didn’t land. Nothing was changed.')
    setMessage('Returned.')
    setCopies(await listSnapshots())
  }

  return (
    <section style={{ marginBottom: 48, maxWidth: 400 }}>
      <h2 style={{ fontFamily: 'var(--mora-font-serif)', fontSize: 20, color: 'var(--mora-ink)', marginBottom: 8, fontWeight: 400 }}>
        Earlier copies
      </h2>
      <p className="m-form-hint" style={{ marginBottom: 16 }}>Kept on this device.</p>
      {copies.map(({ at, payload }) => (
        <div key={at} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
          <span className="m-nudge-source">{formatDate(at)}</span>
          {asking === at ? (
            <span>
              <button type="button" className="m-btn m-btn-primary" onClick={() => returnTo(payload)}>Yes, return to it</button>
              <button type="button" className="m-btn m-btn-ghost" onClick={() => setAsking(null)}>Not now</button>
            </span>
          ) : (
            <button type="button" className="m-btn m-btn-ghost" onClick={() => { setAsking(at); setMessage('') }}>Return to this copy</button>
          )}
        </div>
      ))}
      <p role="status" className="m-form-hint">{message}</p>
    </section>
  )
}
