import { isSample } from './sampleItems.js'

const DAY = 86400000

// A short line in the user's own words (journal or note, never a private note). One per day.
export function pickSidebarQuote(items, now = Date.now()) {
  const lines = items
    .filter(i => (i.type === 'journal' || i.type === 'note') && !i.url && !isSample(i))
    .flatMap(i => {
      const line = String(i.body || '').trim().split('\n')[0].trim()
      return line.length >= 12 && line.length <= 110 ? [{ line, createdAt: i.createdAt }] : []
    })
  return lines.length ? lines[Math.floor(now / DAY) % lines.length] : null
}
