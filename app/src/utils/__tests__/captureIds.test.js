import { describe, it, expect } from 'vitest'
import { normalizeItem } from '../normalizeCapture'
import { createJournalEntry } from '../createJournalEntry'
import { dedupeIds } from '../migrateItem'
import { normalizeMobileCapture } from '../../../../mobile/src/utils/normalizeMobileCapture.js'

describe('capture ids', () => {
  it('are unique across a batch and ignore an incoming id', () => {
    for (const make of [() => normalizeItem({ title: 'a' }), () => normalizeMobileCapture({ text: 'a' }), () => createJournalEntry('a')]) {
      expect(make().id).not.toBe(make().id)
    }
    expect(normalizeItem({ id: 'ext-1', title: 'a' }).id).not.toBe('ext-1')
    expect(normalizeMobileCapture({ id: 'ext-2' }).id).not.toBe('ext-2')
  })

  it('reassigns only later duplicates', () => {
    const [a, b] = dedupeIds([{ id: '1' }, { id: '1' }])
    expect(a.id).toBe('1')
    expect(b.id).not.toBe('1')
  })
})

describe('normalizeItem editing', () => {
  const existing = normalizeItem({ title: 'a', type: 'note', imageUrl: 'https://x.test/a.jpg' })

  it('keeps tags as typed, without auto tags or a cap', () => {
    const typed = 'one, two, three, four, five, six, seven, eight, nine'
    expect(normalizeItem({ title: 'gardening journal', tags: typed }, existing).tags).toEqual(typed.split(', '))
    expect(normalizeItem({ title: 'gardening journal', tags: '' }, existing).tags).toEqual([])
    expect(normalizeItem({ title: 'gardening journal' }).tags).toEqual(['gardening', 'journal'])
  })

  it('honours a changed type', () => {
    expect(normalizeItem({ title: 'a', type: 'video' }, existing).type).toBe('video')
  })

  it('clears an emptied thumbnail and keeps an untouched one', () => {
    const cleared = normalizeItem({ title: 'a', imageUrl: '' }, existing)
    expect(cleared.thumbnail).toBe('')
    expect(cleared.metadata.thumbnail).toBeNull()
    expect(normalizeItem({ title: 'a' }, existing).thumbnail).toBe('https://x.test/a.jpg')
  })
})
