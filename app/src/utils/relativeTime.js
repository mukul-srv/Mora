const DAY = 86400000

// Prose, not timestamps (design-kit/11-VOICE-AND-COPY.md).
export function relativeTime(timestamp, now = Date.now()) {
  if (!timestamp) return ''
  const diff = now - timestamp
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return 'a little while ago'
  if (diff < DAY) return 'a few hours ago'
  const days = Math.floor(diff / DAY)
  if (days === 1) return 'yesterday'
  if (days < 7) return 'a few days ago'
  if (days < 30) return 'last week'
  if (days < 90) return 'last month'
  if (days < 365) return 'last season'
  return 'earlier on'
}
