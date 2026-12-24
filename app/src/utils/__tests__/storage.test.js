import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { openStore, load, save, hasStorageError } from '../storage'

function stubLocal(initial = {}) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]))
  vi.stubGlobal('localStorage', { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) })
  return data
}

function fakeBackend(initial = {}) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [`kv/${k}`, v]))
  const backend = {
    data,
    get: vi.fn(async (store, key) => data.get(`${store}/${key}`)),
    put: vi.fn(async (store, key, value) => { data.set(`${store}/${key}`, value) }),
  }
  backend.open = async () => backend
  return backend
}

describe('storage', () => {
  beforeEach(() => stubLocal())
  afterEach(() => vi.unstubAllGlobals())

  it('copies absent keys from localStorage once, then IndexedDB wins', async () => {
    const local = stubLocal({ mora_items: [{ id: 'old' }], mora_flags: { a: 1 } })
    const idb = fakeBackend({ mora_flags: { b: 1 } })
    await openStore(idb)
    expect(load('mora_items')).toEqual([{ id: 'old' }])
    expect(idb.data.get('kv/mora_items')).toEqual([{ id: 'old' }])
    expect(load('mora_flags')).toEqual({ b: 1 })
    expect(local.has('mora_items')).toBe(true)
  })

  it('takes only items made in a fallback session from the old copy', async () => {
    stubLocal({ mora_items: [{ id: 'new', createdAt: 20 }, { id: 'deleted', createdAt: 1 }] })
    const idb = fakeBackend({ mora_items: [{ id: 'kept', createdAt: 5 }], mora_opened_at: 10 })
    await openStore(idb)
    expect(load('mora_items').map(i => i.id)).toEqual(['new', 'kept'])
  })

  it.each([
    ['missing', undefined],
    ['failing', { open: async () => { throw new Error('no') } }],
    ['hanging', { open: () => new Promise(() => {}), timeout: 5 }],
  ])('falls back to localStorage when IndexedDB is %s', async (_, options) => {
    const local = stubLocal({ mora_items: [1] })
    expect(await openStore(options)).toBe(false)
    expect(load('mora_items')).toEqual([1])
    expect(await save('mora_items', [2])).toBe(true)
    expect(local.get('mora_items')).toBe('[2]')
  })

  it('sets unreadable data aside before writing over it', async () => {
    const local = stubLocal()
    local.set('mora_items', '[{broken')
    await openStore()
    expect(load('mora_items', 'none')).toBe('none')
    await save('mora_items', [])
    expect(local.get('mora_items_unreadable')).toBe('[{broken')
  })

  it('returns false and flags the error until that key writes again', async () => {
    const idb = fakeBackend()
    await openStore(idb)
    idb.put.mockRejectedValueOnce(new Error('QuotaExceededError'))
    expect(await save('a', 1)).toBe(false)
    expect(hasStorageError()).toBe(true)
    expect(await save('b', 1)).toBe(true)
    expect(hasStorageError()).toBe(true)
    await save('a', 2)
    expect(hasStorageError()).toBe(false)
  })

  it('issues writes in call order and reads them back at once', async () => {
    const idb = fakeBackend()
    await openStore(idb)
    idb.put.mockClear()
    const writes = [save('a', 1), save('a', 2)]
    expect(idb.put.mock.calls.map(c => c[2])).toEqual([1, 2])
    expect(load('a')).toBe(2)
    await Promise.all(writes)
  })
})
