export function exportMoraData(input = {}) {
  const { items, sources, flags, events, dismissedHints } = input ?? {}
  const backup = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    items: Array.isArray(items) ? items : [],
    sources: Array.isArray(sources) ? sources : [],
    flags: (flags && typeof flags === 'object' && !Array.isArray(flags)) ? flags : {},
    events: Array.isArray(events) ? events : [],
    dismissedHints: (dismissedHints && typeof dismissedHints === 'object' && !Array.isArray(dismissedHints)) ? dismissedHints : {},
  }
  return JSON.stringify(backup, null, 2)
}

function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? undefined
  } catch {
    return undefined
  }
}

export function downloadBackup(data, filename = 'mora_backup.json') {
  const json = exportMoraData({
    ...data,
    events: readStored('mora_events'),
    dismissedHints: readStored('mora_dismissed_hints'),
  })
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
