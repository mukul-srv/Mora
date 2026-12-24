import { describe, it, expect, vi, afterEach } from 'vitest'
import { save, hasStorageError } from '../storage'

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('flags a failed write until that key writes again', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('QuotaExceededError') } })
    save('a', 1)
    expect(hasStorageError()).toBe(true)
    vi.stubGlobal('localStorage', { setItem: () => {} })
    expect(save('b', 1)).toBe(true)
    expect(hasStorageError()).toBe(true)
    save('a', 1)
    expect(hasStorageError()).toBe(false)
  })
})
