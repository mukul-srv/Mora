import { load, save } from '../utils/storage.js'
import { useState, useCallback } from 'react'

function loadDismissed() {
  return load('mora_dismissed_hints', {})
}

export function useOnboarding() {
  const [dismissed, setDismissed] = useState(loadDismissed)

  const dismissHint = useCallback((key) => {
    setDismissed(prev => {
      const next = { ...prev, [key]: true }
      save('mora_dismissed_hints', next)
      return next
    })
  }, [])

  const isVisible = useCallback((key) => !dismissed[key], [dismissed])

  return { dismissHint, isVisible }
}
