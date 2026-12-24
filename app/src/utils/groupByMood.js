export const NO_MOOD = 'No mood noted'

// Groups by the mood the user wrote down; memories without one come last.
export function groupByMood(memories) {
  const groups = new Map()
  const rest = []
  for (const memory of memories) {
    const mood = String(memory.raw.mood || '').trim()
    if (!mood) { rest.push(memory); continue }
    const key = mood.toLowerCase()
    if (!groups.has(key)) groups.set(key, { mood, memories: [] })
    groups.get(key).memories.push(memory)
  }
  const result = [...groups.values()].sort((a, b) => b.memories.length - a.memories.length)
  if (rest.length) result.push({ mood: NO_MOOD, memories: rest })
  return result
}
