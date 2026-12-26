import { load } from './storage.js'

export function exportMoraData(input = {}) {
  const { items, sources, flags, events, dismissedHints } = input ?? {}
  // The sample library stays out of backups, with whatever points at it
  const all = Array.isArray(items) ? items : []
  const sampleIds = new Set(all.filter(item => item?.sample).map(item => item.id))
  const backup = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    items: all.filter(item => !item?.sample),
    sources: Array.isArray(sources) ? sources : [],
    flags: (flags && typeof flags === 'object' && !Array.isArray(flags))
      ? Object.fromEntries(Object.entries(flags).filter(([id]) => !sampleIds.has(id))) : {},
    events: Array.isArray(events) ? events.filter(event => !sampleIds.has(event?.itemId)) : [],
    dismissedHints: (dismissedHints && typeof dismissedHints === 'object' && !Array.isArray(dismissedHints)) ? dismissedHints : {},
  }
  return JSON.stringify(backup, null, 2)
}

// The full backup: what the app holds plus what only storage holds
export function currentBackup(data) {
  return exportMoraData({
    ...data,
    events: load('mora_events'),
    dismissedHints: load('mora_dismissed_hints'),
  })
}

export function downloadBackup(data, filename = 'mora_backup.json') {
  const json = currentBackup(data)
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
