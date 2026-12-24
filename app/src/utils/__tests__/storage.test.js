import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { openStore, load, save, subscribeOtherTabs, hasStorageError, takeSnapshot, listSnapshots } from '../storage'

function stubLocal(initial = {}) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]))
  vi.stubGlobal('localStorage', { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) })
  return data
}

function fakeBackend(initial = {}) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [`kv/${k}`, v]))
  const backend = {
    data,
    get: vi.fn(async (store, key) => data.get(`${store}/${key}`)),
    put: vi.fn(async (store, key, value) => { data.set(`${store}/${key}`, value) }),
  }
  backend.keys = async store => [...data.keys()].filter(k => k.startsWith(`${store}/`)).map(k => Number(k.split('/')[1]))
  backend.del = async (store, key) => { data.delete(`${store}/${key}`) }
  backend.open = async () => backend
  return backend
}

describe('storage', () => {
  beforeEach(() => stubLocal())
  afterEach(() => vi.unstubAllGlobals())

  it('moves localStorage once, then never reads the old copy again', async () => {
    const local = stubLocal({ mora_items: [{ id: 'old' }] })
    const idb = fakeBackend({ mora_items: [{ id: 'half-finished move' }], mora_flags: { b: 1 } })
    await openStore(idb)
    expect(load('mora_items')).toEqual([{ id: 'old' }])
    expect(load('mora_flags')).toEqual({ b: 1 })
    expect(local.has('mora_items')).toBe(true)

    await save('mora_items', [{ id: 'new' }])
    await openStore(idb)
    expect(load('mora_items')).toEqual([{ id: 'new' }])
  })

  it('refuses to open the old copy once the archive has moved', async () => {
    stubLocal({ mora_items: [1], mora_moved: 1 })
    await expect(openStore({ open: async () => { throw new Error('no') } })).rejects.toThrow('no')
  })

  it('does not mark the move when it finishes after the timeout', async () => {
    const local = stubLocal({ mora_items: [1] })
    const idb = fakeBackend()
    const slow = () => new Promise(resolve => setTimeout(() => resolve(idb), 20))
    expect(await openStore({ open: slow, timeout: 5 })).toBe(false)
    await save('mora_items', [1, 2])
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(local.has('mora_moved')).toBe(false)
    await openStore(idb)
    expect(load('mora_items')).toEqual([1, 2])
  })

  it('sets unreadable data aside when moving', async () => {
    const local = stubLocal()
    local.set('mora_items', '[{broken')
    await openStore(fakeBackend())
    expect(local.get('mora_items_unreadable')).toBe('[{broken')
  })

  it('reports a failed write when another tab has moved the archive meanwhile', async () => {
    const local = stubLocal({ mora_items: [1] })
    await openStore({ open: async () => { throw new Error('no') } })
    local.set('mora_moved', '1')
    expect(await save('mora_items', [1, 2])).toBe(false)
    expect(local.get('mora_items')).toBe('[1]')
  })

  it('takes in what another tab stored, without writing it back', async () => {
    const idb = fakeBackend()
    await openStore(idb)
    idb.put.mockClear()
    const other = new BroadcastChannel('mora')
    const heard = new Promise(resolve => subscribeOtherTabs((key, value) => resolve(value)))
    other.postMessage({ key: 'mora_items', value: [{ id: 'theirs' }] })
    const value = await heard
    expect(load('mora_items')).toEqual([{ id: 'theirs' }])
    expect(await save('mora_items', value)).toBe(true)
    expect(idb.put).not.toHaveBeenCalled()
    await save('mora_items', [...value, { id: 'mine' }])
    expect(idb.put).toHaveBeenCalledOnce()
    other.close()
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

  it('keeps the newest five copies, one per day at boot', async () => {
    await openStore(fakeBackend())
    const day = n => new Date(2026, 0, n, 12).getTime()
    for (let n = 1; n <= 7; n++) await takeSnapshot(`p${n}`, { daily: true, now: day(n) })
    expect(await takeSnapshot('again', { daily: true, now: day(7) + 1 })).toBe(false)
    expect((await listSnapshots()).map(c => c.payload)).toEqual(['p7', 'p6', 'p5', 'p4', 'p3'])
    expect(await takeSnapshot('before import', { now: day(7) + 2 })).toBe(true)
    expect((await listSnapshots())[0].payload).toBe('before import')
  })
})
