// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import JournalComposeModal from '../JournalComposeModal'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const press = (key, shiftKey = false) => act(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, cancelable: true }))
})

describe('compose dialog', () => {
  it('traps focus, closes on Escape and returns focus', () => {
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const onClose = vi.fn()
    act(() => root.render(<JournalComposeModal items={[]} draft={{ text: 'a', tags: '' }} onClose={onClose} />))

    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]')
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent).toBe('A THOUGHT')
    expect(document.activeElement.tagName).toBe('TEXTAREA')

    const buttons = dialog.querySelectorAll('button')
    buttons[buttons.length - 1].focus()
    press('Tab')
    expect(document.activeElement).toBe(buttons[0])
    press('Tab', true)
    expect(document.activeElement).toBe(buttons[buttons.length - 1])

    press('Escape')
    expect(onClose).toHaveBeenCalled()
    act(() => root.unmount())
    expect(document.activeElement).toBe(opener)
  })
})
