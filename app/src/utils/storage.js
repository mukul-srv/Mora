// Stored values: IndexedDB read through an in-memory cache, localStorage when IndexedDB is unavailable.
// Remembers which keys failed to write (quota, private mode).
const KEYS = ['mora_items', 'mora_sources', 'mora_selectedItemId', 'mora_flags', 'mora_events', 'mora_dismissed_hints']
const KV = 'kv'
const SNAPSHOTS = 'snapshots' // keyed by the time taken
const KEPT_SNAPSHOTS = 5
const MOVED = 'mora_moved' // localStorage mark: the archive now lives in IndexedDB
const SHARED = ['mora_items', 'mora_flags', 'mora_events', 'mora_dismissed_hints'] // kept in step between open tabs
const cache = new Map()
const failed = new Set()
const listeners = new Set()
const tabListeners = new Set()
const fromOtherTab = new Map()
let db = null
let channel = null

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
        tx.commit?.() // lands even if the page closes right after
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

// Unreadable words are set aside before anything is written over them
function setAsideUnreadable(key) {
  const raw = globalThis.localStorage.getItem(key)
  if (raw && raw !== 'null' && readLocal(key) === undefined) globalThis.localStorage.setItem(`${key}_unreadable`, raw)
}

function writeLocal(key, value) {
  setAsideUnreadable(key)
  globalThis.localStorage.setItem(key, JSON.stringify(value))
}

function hasMoved() {
  try {
    return globalThis.localStorage.getItem(MOVED) !== null
  } catch {
    return false
  }
}

function markMoved() {
  try {
    globalThis.localStorage.setItem(MOVED, '1')
  } catch {
    globalThis.localStorage.removeItem('mora_events') // full: make room, these are already copied
    globalThis.localStorage.setItem(MOVED, '1')
  }
}

// Until the move is marked, localStorage is the archive; afterwards IndexedDB is, and the old copy is never read again.
async function loadAll(open, moved, attempt) {
  const backend = await open()
  const values = new Map()
  for (const key of KEYS) {
    let value = moved ? undefined : readLocal(key)
    if (value !== undefined) {
      await backend.put(KV, key, value)
    } else {
      if (!moved) setAsideUnreadable(key)
      value = await backend.get(KV, key)
    }
    if (value !== undefined) values.set(key, value)
  }
  if (attempt.over) throw new Error('timeout')
  if (!moved) markMoved()
  return { backend, values }
}

function listenToOtherTabs() {
  channel?.close()
  channel = globalThis.BroadcastChannel ? new BroadcastChannel('mora') : null
  if (!channel) return
  channel.unref?.() // Node only: do not hold the test process open
  channel.onmessage = ({ data: { key, value } }) => {
    cache.set(key, value)
    fromOtherTab.set(key, value)
    tabListeners.forEach(notify => notify(key, value))
  }
}

// Resolves false when this session stays on localStorage.
// Rejects when the archive is in IndexedDB but cannot be opened: showing the old copy would look like lost memories.
export async function openStore({ open = openIdb, timeout } = {}) {
  db = null
  cache.clear()
  fromOtherTab.clear()
  const moved = hasMoved()
  const attempt = { over: false }
  let timer
  try {
    listenToOtherTabs()
    const { backend, values } = await Promise.race([
      loadAll(open, moved, attempt),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeout ?? (moved ? 10000 : 3000)) }),
    ])
    values.forEach((value, key) => { if (!cache.has(key)) cache.set(key, value) })
    db = backend
    return true
  } catch (error) {
    attempt.over = true
    if (moved) throw error
    return false
  } finally {
    clearTimeout(timer)
  }
}

export function load(key, fallback) {
  return (db ? cache.get(key) : readLocal(key)) ?? fallback
}

// Resolves true only once the write has landed. The write is issued before the first await, so calls land in order.
export async function save(key, value) {
  if (fromOtherTab.has(key) && fromOtherTab.get(key) === value) return true // already stored by the tab that sent it
  fromOtherTab.delete(key)
  let ok = true
  try {
    if (db) {
      cache.set(key, value) // data survives in memory for the session
      await db.put(KV, key, value)
      if (SHARED.includes(key)) channel?.postMessage({ key, value })
    } else if (hasMoved()) {
      ok = false // another tab moved the archive after this one fell back; the old copy is never read again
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
// Resolves null when there is nowhere to keep copies, false when the copy was not made.
export async function takeSnapshot(payload, { daily = false, now = Date.now() } = {}) {
  if (!db) return null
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

// Calls back with (key, value) when another open tab has stored something newer.
export function subscribeOtherTabs(notify) {
  tabListeners.add(notify)
  return () => tabListeners.delete(notify)
}
