// Items and the items array are replaced on every change, never mutated, so the
// reference itself is the cache key and an edit can never show stale results.
export function memoByRef(fn) {
  const cache = new WeakMap()
  return arg => {
    if (!arg || typeof arg !== 'object') return fn(arg)
    if (!cache.has(arg)) cache.set(arg, fn(arg))
    return cache.get(arg)
  }
}
