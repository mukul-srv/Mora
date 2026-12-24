import { migrateItem } from './migrateItem'

export function importMoraData(json) {
  let parsed
  try {
    parsed = JSON.parse(json)
  } catch {
    return { ok: false, error: 'That file could not be read as a backup. It may be damaged.' }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'That file is not a Mora backup.' }
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : []
  const items = rawItems
    .filter(i => i !== null && typeof i === 'object' && !Array.isArray(i))
    .map(migrateItem)
    .filter(Boolean)

  const rawSources = Array.isArray(parsed.sources) ? parsed.sources : []
  const sources = rawSources.filter(
    s => s !== null && typeof s === 'object' && !Array.isArray(s) && typeof s.id === 'string'
  )

  const rawFlags = (
    parsed.flags !== null &&
    typeof parsed.flags === 'object' &&
    !Array.isArray(parsed.flags)
  ) ? parsed.flags : {}

  const flags = {}
  for (const [key, val] of Object.entries(rawFlags)) {
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      flags[key] = val
    }
  }

  const data = { items, sources, flags }
  // Older backups lack these; leave them unset so current values survive
  if (Array.isArray(parsed.events)) {
    data.events = parsed.events.filter(e => e !== null && typeof e === 'object' && !Array.isArray(e))
  }
  const hints = parsed.dismissedHints
  if (hints !== null && typeof hints === 'object' && !Array.isArray(hints)) data.dismissedHints = hints

  return { ok: true, data }
}
