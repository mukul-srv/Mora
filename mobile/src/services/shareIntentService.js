import { routeSharedContent } from '../utils/routeSharedContent.js'
import { normalizeMobileCapture } from '../utils/normalizeMobileCapture.js'

const QUEUE_KEY = '__mora_share_queue__'
const LEGACY_SEEN_KEY = '__mora_share_seen__'
const DOUBLE_DELIVERY_MS = 10_000

// --- persistence shim (replace with AsyncStorage on native) ---
const store = {
  get: key => {
    try { return JSON.parse(globalThis.localStorage?.getItem(key) ?? 'null') } catch { return null }
  },
  set: (key, val) => {
    try { globalThis.localStorage?.setItem(key, JSON.stringify(val)) } catch {}
  },
}

function loadQueue() {
  return store.get(QUEUE_KEY) ?? []
}

function saveQueue(q) {
  store.set(QUEUE_KEY, q)
}

// fingerprint that is stable across duplicate share events
function fingerprint(payload) {
  const { url, text, title } = payload
  return [url ?? '', text?.slice(0, 60) ?? '', title ?? ''].join('|')
}

// --- state ---
let ready = false
let drainCallback = null  // async (moraItem) => void — wired by app on launch
const memQueue = []       // in-memory staging before drain
const recent = new Map()  // fingerprint -> time, only to absorb double intent delivery
let draining = Promise.resolve()

function enqueue(payload) {
  const fp  = fingerprint(payload)
  const now = Date.now()
  if (now - (recent.get(fp) ?? -Infinity) < DOUBLE_DELIVERY_MS) {
    return { status: 'ignored', reason: 'double_delivery', fp }
  }
  recent.set(fp, now)

  // Duplicates of stored items are the app's call: it knows what still exists
  const entry = { payload, fp, queuedAt: now }
  saveQueue([...loadQueue().filter(e => e.fp !== fp), entry])
  memQueue.push(entry)

  return { status: 'queued', fp }
}

function processEntry(entry) {
  const routed    = routeSharedContent(entry.payload)
  const moraItem  = normalizeMobileCapture({
    ...entry.payload,
    source: routed.platform !== 'generic' ? routed.platform : undefined,
    ...routed.extracted,
  })
  return moraItem
}

// one drain at a time, so overlapping calls never process an entry twice
function drain() {
  draining = draining.then(drainOnce).catch(() => ({ succeeded: 0, failed: 0 }))
  return draining
}

async function drainOnce() {
  if (!ready || typeof drainCallback !== 'function') return

  // memQueue covers entries that could not be persisted
  const persisted = loadQueue()
  const toProcess = [...persisted, ...memQueue.filter(m => !persisted.some(p => p.fp === m.fp))]

  const done = []
  let failed = 0

  for (const entry of toProcess) {
    try {
      await drainCallback(processEntry(entry))
      done.push(entry)
    } catch {
      failed++
    }
  }

  // an entry leaves the queue only after the callback reports it stored;
  // re-read the queue, shares may have arrived while we waited
  const pending = e => !done.some(d => d.fp === e.fp && d.queuedAt === e.queuedAt)
  saveQueue(loadQueue().filter(pending))
  const waiting = memQueue.filter(pending)
  memQueue.length = 0
  memQueue.push(...waiting)

  return { succeeded: done.length, failed }
}

// --- public API ---

/**
 * Called by the OS share handler (intent/share extension) with raw payload.
 * Safe to call before app is ready — captures are queued and replayed on init.
 */
export function handleShareIntent(payload = {}) {
  const { mediaType, ...rest } = payload ?? {}
  // With media attached, only a web link or text is worth keeping
  if (mediaType && !/^https?:/i.test(rest.url ?? '')) delete rest.url
  if (!rest.url && !rest.text) {
    return mediaType ? { status: 'unsupported' } : { status: 'ignored', reason: 'empty_payload' }
  }
  const result = enqueue(rest)
  if (result.status === 'queued' && ready) drain()
  return result
}

/**
 * Call once on app launch, passing the function that writes a Mora item.
 * Replays any pending captures from previous sessions.
 */
export function initShareService(onItem) {
  if (typeof onItem !== 'function') throw new Error('initShareService: onItem must be a function')
  try { globalThis.localStorage?.removeItem(LEGACY_SEEN_KEY) } catch {}
  drainCallback = onItem
  ready = true
  return drain()
}

/**
 * Returns pending capture count (persisted + in-memory).
 */
export function getPendingCount() {
  const persisted = loadQueue()
  return persisted.length || memQueue.length
}

/**
 * Hard-reset — clears queue and double-delivery guard. For testing / sign-out.
 */
export function resetShareService() {
  saveQueue([])
  recent.clear()
  memQueue.length = 0
  draining = Promise.resolve()
  ready = false
  drainCallback = null
}
