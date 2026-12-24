import { captureItem } from './captureItem.js'
import { createJournalEntry } from './createJournalEntry.js'
import { deduplicateCapture } from './deduplicateCapture.js'
import { safeParseUrl } from '../../../shared/capture.js'

function parseTags(value) {
  return value
    .split(/[,\s]+/)
    .map(tag => tag.trim().replace(/^#/, ''))
    .filter(Boolean)
}

// A lone web address is a link; anything else is a thought.
function asUrl(text) {
  if (!/^(https?:\/\/|www\.)\S+$/i.test(text)) return null
  const url = /^www\./i.test(text) ? `https://${text}` : text
  return safeParseUrl(url) ? url : null
}

export function planCapture(text, tags, items) {
  const url = asUrl(text.trim())

  if (url) {
    const item = captureItem({ url, tags: parseTags(tags) })
    const existing = items.find(other => deduplicateCapture([other], item).isDuplicate) || null
    return { item, existing }
  }

  const entry = createJournalEntry(text)
  return { item: { ...entry, tags: [...new Set([...entry.tags, ...parseTags(tags)])] }, existing: null }
}
