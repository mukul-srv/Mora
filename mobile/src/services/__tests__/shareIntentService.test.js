import { describe, it, expect, beforeEach, vi } from 'vitest'
import { handleShareIntent, initShareService, getPendingCount, resetShareService } from '../shareIntentService.js'

const data = new Map()
globalThis.localStorage = {
  getItem: k => data.get(k) ?? null,
  setItem: (k, v) => data.set(k, String(v)),
  removeItem: k => data.delete(k),
}

const link = { url: 'https://example.com/a' }

beforeEach(() => {
  data.clear()
  resetShareService()
  vi.useFakeTimers()
})

describe('shareIntentService', () => {
  it('absorbs double delivery but allows a later re-share', () => {
    const onItem = vi.fn()
    initShareService(onItem)
    handleShareIntent(link)
    handleShareIntent(link)
    expect(onItem).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(10_001)
    handleShareIntent(link)
    expect(onItem).toHaveBeenCalledTimes(2)
  })

  it('keeps an entry queued until the callback stores it', () => {
    handleShareIntent(link)
    initShareService(() => { throw new Error('save_failed') })
    expect(getPendingCount()).toBe(1)
    initShareService(() => {})
    expect(getPendingCount()).toBe(0)
  })

  it('removes the old seen set', () => {
    data.set('__mora_share_seen__', '[]')
    initShareService(() => {})
    expect(data.has('__mora_share_seen__')).toBe(false)
  })
})
