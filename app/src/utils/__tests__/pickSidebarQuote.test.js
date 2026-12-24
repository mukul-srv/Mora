import { describe, it, expect } from 'vitest'
import { pickSidebarQuote } from '../pickSidebarQuote'
import { samples } from '../sampleItems'

const note = (body, extra) => ({ id: body, type: 'journal', url: null, body, createdAt: 1, ...extra })

describe('pickSidebarQuote', () => {
  it('returns a short line the user wrote', () => {
    expect(pickSidebarQuote([note('The rain was kind today.\nMore.')], 0).line).toBe('The rain was kind today.')
  })

  it('returns nothing rather than inventing one', () => {
    const items = [...samples.map(s => ({ ...s, type: 'note', body: s.title })), note('short'), note('x'.repeat(200)), note('A shared caption, not mine', { url: 'https://a.co' })]
    expect(pickSidebarQuote(items, 0)).toBeNull()
  })

  it('moves on each day', () => {
    const items = [note('The first quiet line.'), note('The second quiet line.')]
    expect(pickSidebarQuote(items, 0).line).not.toBe(pickSidebarQuote(items, 86400000).line)
  })
})
