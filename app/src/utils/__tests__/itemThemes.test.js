import { describe, it, expect } from 'vitest'
import { itemThemes } from '../enrichSemanticMetadata.js'
import { buildMonthlyMemoryReview } from '../buildMonthlyMemoryReview.js'

describe('itemThemes', () => {
  it('counts a tag and its lifted theme once', () => {
    expect(itemThemes({ tags: ['reading', 'Reading'] })).toEqual(['Reading'])
  })

  it('never names the same theme twice in a review', () => {
    const items = [1, 2, 3].map(n => ({ id: String(n), title: 'x', tags: ['reading'], createdAt: Date.now() - n * 1000 }))
    expect(buildMonthlyMemoryReview(items).observations[0]).toBe('This month, reading and reflection appeared repeatedly.')
  })
})
