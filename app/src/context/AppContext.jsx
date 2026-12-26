import { createContext, useContext, useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react'
import { migrateItem, dedupeIds } from '../utils/migrateItem'
import { initBridge } from '../utils/moraBridge'
import { buildInterestClusters } from '../utils/buildInterestClusters'
import { buildTimelineGroups } from '../utils/buildTimelineGroups'
import { buildBehaviorSignals } from '../utils/buildBehaviorSignals'
import { getRecentlyRelevantItems } from '../utils/getRecentlyRelevantItems'
import { buildResurfacedItems } from '../utils/buildResurfacedItems'
import { buildResurfacingSignals } from '../utils/buildResurfacingSignals'
import { buildMemoryInsights } from '../utils/buildMemoryInsights'
import { getUpcomingMemoryEvents } from '../utils/getUpcomingMemoryEvents'
import { getRecentReflections } from '../utils/getRecentReflections'
import { buildFamiliarMemorySignals } from '../utils/buildFamiliarMemorySignals'
import { buildPersonalRecallMoments } from '../utils/buildPersonalRecallMoments'
import { buildMemoryStats } from '../utils/buildMemoryStats'
import { enrichCapturedItem, applyPreview } from '../utils/enrichCapturedItem'
import { deduplicateCapture } from '../utils/deduplicateCapture'
import { load, save, hasStorageError, subscribeStorage, subscribeOtherTabs } from '../utils/storage'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [items, setItems] = useState(() => {
    const loaded = load('mora_items', [])
    const arr = Array.isArray(loaded) ? loaded : []
    return dedupeIds(arr.map(migrateItem).filter(Boolean))
  })
  const [selectedItemId, setSelectedItemId] = useState(() => load('mora_selectedItemId', null))
  const [flags, setFlags] = useState(() => {
    const loaded = load('mora_flags', {})
    return loaded && typeof loaded === 'object' && !Array.isArray(loaded) ? loaded : {}
  })

  const storageError = useSyncExternalStore(subscribeStorage, hasStorageError)

  useEffect(() => initBridge(setItems), [])

  useEffect(() => {
    const setters = { mora_items: setItems, mora_flags: setFlags }
    return subscribeOtherTabs((key, value) => setters[key]?.(value))
  }, [])

  // Stored first, shown second. `add` builds on the newest list so nothing else is dropped.
  const keepItem = useCallback(async (id, add) => {
    const current = () => {
      const stored = load('mora_items', [])
      return Array.isArray(stored) ? stored : []
    }
    const ok = await save('mora_items', add(current()))
    if (ok) setItems(add)
    else save('mora_items', current().filter(item => ![].concat(id).includes(item?.id)))
    return ok
  }, [])

  // Called after the save, never awaited by it
  const enrichLater = useCallback((saved) => {
    if (!saved.url) return
    enrichCapturedItem(saved.url, saved).then(update => {
      if (update) setItems(prev => prev.map(item => applyPreview(item, saved, update)))
    }).catch(() => {})
  }, [])

  const addSamples = useCallback(async () => {
    const { buildSampleItems } = await import('../data/sampleLibrary')
    const samples = buildSampleItems()
    return keepItem(samples.map(item => item.id), list => list.some(item => item?.sample) ? list : [...samples, ...list])
  }, [keepItem])

  const removeSamples = () => {
    const ids = new Set(items.filter(item => item.sample).map(item => item.id))
    setItems(prev => prev.filter(item => !item.sample))
    setFlags(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => !ids.has(id))))
  }

  useEffect(() => {
    if (typeof window === 'undefined' || !window.__moraNativeAndroid) return

    async function onMobileShareItem(moraItem) {
      try {
        const add = list => deduplicateCapture(list, moraItem).isDuplicate ? list : [...list, moraItem]
        if (deduplicateCapture(load('mora_items', []), moraItem).isDuplicate) return { status: 'duplicate' }
        // Report saved only once stored: the share queue drops the entry on 'saved'
        if (!await keepItem(moraItem.id, add)) return { status: 'failed' }

        enrichLater(moraItem)

        return { status: 'saved' }
      } catch {
        return { status: 'failed' }
      }
    }

    import('../../../mobile/src/services/capacitorShareBridge.js')
      .then(({ initCapacitorBridge, exposeNativeBridge }) => {
        exposeNativeBridge()
        initCapacitorBridge(onMobileShareItem)
      })
      .catch(() => {})
  }, [keepItem, enrichLater])
  useEffect(() => { save('mora_items', items) }, [items])
  useEffect(() => { save('mora_selectedItemId', selectedItemId) }, [selectedItemId])
  useEffect(() => { save('mora_flags', flags) }, [flags])

  const toggleFlag = (id, key) => {
    setFlags(prev => ({
      ...prev,
      [id]: { ...prev[id], [key]: !prev[id]?.[key] }
    }))
  }

  const updateItem = (id, data) => {
    setItems(prev => prev.map(item =>
      // A sample the user changes is theirs: Remove samples leaves it
      item.id === id ? { ...item, ...data, ...(item.sample && { sample: false }) } : item
    ))
  }

  const deleteItem = (id) => {
    setItems(prev => {
      const toDelete = prev.find(item => item.id === id)
      if (toDelete?.url) {
        // Signal extension to remove this URL from the capture queue (Bug 3)
        window.postMessage({ source: 'mora-app', type: 'ITEM_DELETED', url: toDelete.url }, window.location.origin)
      }
      return prev.filter(item => item.id !== id)
    })
  }

  const interestClusters = useMemo(() => buildInterestClusters(items), [items])
  const timelineGroups = useMemo(() => buildTimelineGroups(items), [items])
  const behaviorSignals = useMemo(() => buildBehaviorSignals(items), [items])
  const recentlyRelevant = useMemo(() => getRecentlyRelevantItems(items), [items])
  const resurfacingSignals = useMemo(() => buildResurfacingSignals(items), [items])
  const resurfacedItems = useMemo(() => {
    const candidates = resurfacingSignals.revisitCandidates
    return candidates.length > 0 ? candidates : buildResurfacedItems(items, behaviorSignals)
  }, [items, behaviorSignals, resurfacingSignals])
  const memoryStats = useMemo(() => buildMemoryStats(items), [items])
  const memoryInsights = useMemo(
    () => buildMemoryInsights(items, behaviorSignals, interestClusters, flags),
    [items, behaviorSignals, interestClusters, flags]
  )
  const upcomingMemoryEvents = useMemo(() => getUpcomingMemoryEvents(items), [items])
  const recentReflections = useMemo(() => getRecentReflections(items), [items])
  const familiarMemorySignals = useMemo(
    () => buildFamiliarMemorySignals(items, behaviorSignals, recentReflections),
    [items, behaviorSignals, recentReflections]
  )
  const personalRecallMoments = useMemo(
    () => buildPersonalRecallMoments(items),
    [items]
  )

  return (
    <AppContext.Provider value={{ storageError, items, setItems, keepItem, enrichLater, addSamples, removeSamples, selectedItemId, setSelectedItemId, flags, setFlags, toggleFlag, updateItem, deleteItem, interestClusters, timelineGroups, behaviorSignals, recentlyRelevant, resurfacedItems, resurfacingSignals, memoryStats, memoryInsights, upcomingMemoryEvents, recentReflections, familiarMemorySignals, personalRecallMoments }}>
      {children}
    </AppContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives beside its provider
export function useApp() {
  return useContext(AppContext)
}
