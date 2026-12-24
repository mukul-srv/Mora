import { load, save } from './storage.js'
const KEY = 'mora_events'
const MAX = 1000

export function getEvents() {
  const events = load(KEY, [])
  return Array.isArray(events) ? events : []
}

export function logEvent(itemId, type) {
  if (!itemId || !type) return
  const events = [...getEvents()]
  events.push({ itemId, type, ts: Date.now() })
  if (events.length > MAX) events.splice(0, events.length - MAX)
  save(KEY, events)
}
