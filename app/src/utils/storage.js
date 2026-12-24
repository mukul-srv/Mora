// localStorage writes that remember which keys failed (quota, private mode)
const failed = new Set()
const listeners = new Set()

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    failed.delete(key)
  } catch {
    failed.add(key) // data survives in memory for the session
  }
  listeners.forEach(notify => notify())
  return !failed.has(key)
}

export const hasStorageError = () => failed.size > 0

export function subscribeStorage(notify) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}
