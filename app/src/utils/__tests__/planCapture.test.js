import { describe, it, expect } from 'vitest'
import { planCapture } from '../planCapture'

describe('planCapture', () => {
  it('treats a lone address as a link and keeps typed tags', () => {
    const { item, existing } = planCapture(' www.example.com/a ', '#calm, slow', [])
    expect(item.url).toBe('https://www.example.com/a')
    expect(item.tags).toEqual(['calm', 'slow'])
    expect(existing).toBeNull()
  })

  it('finds the item already kept', () => {
    const kept = { id: 'k', url: 'https://example.com/a', source: 'example' }
    expect(planCapture('https://example.com/a/?utm_source=x', '', [kept]).existing).toBe(kept)
  })

  it('treats words around a link as a thought', () => {
    const { item } = planCapture('read https://example.com later', '', [])
    expect(item.type).toBe('journal')
    expect(item.url).toBeNull()
    expect(item.body).toBe('read https://example.com later')
  })
})
