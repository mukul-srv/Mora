import { useEffect, useState } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'

// Modal dialog keyboard rules: focus moves in, Tab cycles, Escape closes, focus returns to the opener.
export function useFocusTrap(ref, onClose, initialRef) {
  const [opener] = useState(() => document.activeElement)

  useEffect(() => {
    const target = initialRef?.current || ref.current.querySelector(FOCUSABLE)
    target?.focus()
    return () => { if (opener?.isConnected) opener.focus() }
  }, [opener, ref, initialRef])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') return onClose()
      if (event.key !== 'Tab') return

      const focusable = [...ref.current.querySelectorAll(FOCUSABLE)]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const outside = !ref.current.contains(document.activeElement)

      if (event.shiftKey && (outside || document.activeElement === first)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (outside || document.activeElement === last)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, ref])
}
