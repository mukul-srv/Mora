import { describe, it, expect } from 'vitest'
import { groupByMood, NO_MOOD } from '../groupByMood'
import { filterItemsAdvanced } from '../filterItems'

const memory = (id, mood, source = 'web') => ({ id, source, type: 'note', tags: [], raw: { mood } })

describe('groupByMood', () => {
  it('groups stored moods regardless of case and keeps the rest last', () => {
    const groups = groupByMood([memory(1, null), memory(2, 'Calm'), memory(3, 'wistful'), memory(4, 'calm')])
    expect(groups.map(g => [g.mood, g.memories.map(m => m.id)])).toEqual([
      ['Calm', [2, 4]], ['wistful', [3]], [NO_MOOD, [1]],
    ])
  })
})

describe('source filter', () => {
  it('keeps only the chosen source, ignoring case', () => {
    const memories = [memory(1, null, 'YouTube'), memory(2, null, 'spotify')]
    expect(filterItemsAdvanced(memories, { source: 'youtube' }).map(m => m.id)).toEqual([1])
    expect(filterItemsAdvanced(memories, { source: null })).toHaveLength(2)
  })
})
