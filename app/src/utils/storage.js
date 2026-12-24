// Stored values: IndexedDB read through an in-memory cache, localStorage when IndexedDB is unavailable.
// Remembers which keys failed to write (quota, private mode).
const KEYS = ['mora_items', 'mora_sources', 'mora_selectedItemId', 'mora_flags', 'mora_events', 'mora_dismissed_hints']
const KV = 'kv'
const SNAPSHOTS = 'snapshots' // keyed by the time taken
const KEPT_SNAPSHOTS = 5
const STAMP = 'mora_opened_at'
const cache = new Map()
const failed = new Set()
const listeners = new Set()
let db = null

function openIdb() {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open('mora', 1)
    let gaveUp = false
    request.onupgradeneeded = () => {
      request.result.createObjectStore(KV)
      request.result.createObjectStore(SNAPSHOTS)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => { gaveUp = true; reject(new Error('blocked')) }
    request.onsuccess = () => {
      const idb = request.result
      if (gaveUp) return idb.close()
      idb.onversionchange = () => idb.close()

      const run = (store, mode, act) => new Promise((done, fail) => {
        const tx = idb.transaction(store, mode)
        const req = act(tx.objectStore(store))
        tx.oncomplete = () => done(req.result)
        tx.onabort = tx.onerror = () => fail(tx.error)
      })
      resolve({
        get: (store, key) => run(store, 'readonly', s => s.get(key)),
        put: (store, key, value) => run(store, 'readwrite', s => s.put(value, key)),
        keys: store => run(store, 'readonly', s => s.getAllKeys()),
        del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
      })
    }
  })
}

function readLocal(key) {
  try {
    return JSON.parse(globalThis.localStorage.getItem(key)) ?? undefined
  } catch {
    return undefined
  }
}

function writeLocal(key, value) {
  const raw = globalThis.localStorage.getItem(key)
  // Unreadable words are set aside before anything is written over them
  if (raw && readLocal(key) === undefined && raw !== 'null') globalThis.localStorage.setItem(`${key}_unreadable`, raw)
  globalThis.localStorage.setItem(key, JSON.stringify(value))
}

async function loadAll(open) {
  const backend = await open()
  const values = new Map()
  for (const key of KEYS) {
    let value = await backend.get(KV, key)
    if (value === undefined) {
      value = readLocal(key)
      if (value !== undefined) await backend.put(KV, key, value)
    }
    if (value !== undefined) values.set(key, value)
  }

  // Stale-copy rule: IndexedDB wins; from localStorage only take items created since it was last opened (a fallback session).
  const since = await backend.get(KV, STAMP)
  const local = readLocal('mora_items')
  const items = values.get('mora_items')
  if (since !== undefined && Array.isArray(local) && Array.isArray(items)) {
    const known = new Set(items.map(i => i?.id))
    const late = local.filter(i => i?.createdAt > since && !known.has(i.id))
    if (late.length) {
      values.set('mora_items', [...late, ...items])
      await backend.put(KV, 'mora_items', values.get('mora_items'))
    }
  }
  await backend.put(KV, STAMP, Date.now())
  return { backend, values }
}

// Never rejects. Resolves false when this session stays on localStorage.
export async function openStore({ open = openIdb, timeout = 3000 } = {}) {
  db = null
  cache.clear()
  let timer
  try {
    const { backend, values } = await Promise.race([
      loadAll(open),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeout) }),
    ])
    values.forEach((value, key) => cache.set(key, value))
    db = backend
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
  return true
}

export function load(key, fallback) {
  return (db ? cache.get(key) : readLocal(key)) ?? fallback
}

// Resolves true only once the write has landed. The write is issued before the first await, so calls land in order.
export async function save(key, value) {
  let ok = true
  try {
    if (db) {
      cache.set(key, value) // data survives in memory for the session
      await db.put(KV, key, value)
    } else {
      writeLocal(key, value)
    }
  } catch {
    ok = false
  }
  if (ok) failed.delete(key)
  else failed.add(key)
  listeners.forEach(notify => notify())
  return ok
}

// Keeps the newest few copies of a backup payload; `daily` skips a day that already has one.
export async function takeSnapshot(payload, { daily = false, now = Date.now() } = {}) {
  if (!db) return false
  try {
    const taken = await db.keys(SNAPSHOTS)
    const today = new Date(now).toDateString()
    if (daily && taken.some(at => new Date(at).toDateString() === today)) return false
    await db.put(SNAPSHOTS, now, payload)
    const all = (await db.keys(SNAPSHOTS)).sort((a, b) => b - a)
    for (const at of all.slice(KEPT_SNAPSHOTS)) await db.del(SNAPSHOTS, at)
    return true
  } catch {
    return false
  }
}

// Newest first
export async function listSnapshots() {
  if (!db) return []
  try {
    const all = (await db.keys(SNAPSHOTS)).sort((a, b) => b - a)
    return await Promise.all(all.map(async at => ({ at, payload: await db.get(SNAPSHOTS, at) })))
  } catch {
    return []
  }
}

export const hasStorageError = () => failed.size > 0

export function subscribeStorage(notify) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
