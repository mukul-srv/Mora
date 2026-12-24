import { isSample } from './sampleItems.js'

// metadata.origin: compose writes 'mora' (thoughts) or 'manual' (pasted links).
const ORIGINS = {
  written: ['mora', 'manual'],
  extension: ['extension'],
  android: ['mobile-share'],
}

export function arrivalsByPath(items) {
  const result = {}
  for (const [path, origins] of Object.entries(ORIGINS)) {
    const arrived = items.filter(i => origins.includes(i.metadata?.origin) && !isSample(i))
    result[path] = {
      count: arrived.length,
      last: arrived.reduce((latest, i) => Math.max(latest, i.createdAt || 0), 0) || null,
    }
  }
  return result
}
