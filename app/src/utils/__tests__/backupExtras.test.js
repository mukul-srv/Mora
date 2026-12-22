import { describe, it, expect, vi, afterEach } from 'vitest'
import { downloadBackup } from '../exportMoraData'
import { importMoraData } from '../importMoraData'

describe('backup events and hints', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('round-trips events and dismissed hints through a downloaded backup', async () => {
    const stored = { mora_events: '[{"itemId":"a","type":"save","ts":1}]', mora_dismissed_hints: '{"x":true}' }
    vi.stubGlobal('localStorage', { getItem: k => stored[k] ?? null })
    const link = { click: vi.fn() }
    vi.stubGlobal('document', { createElement: () => link, body: { appendChild() {}, removeChild() {} } })
    let blob
    vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b; return 'blob:x' })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    downloadBackup({ items: [], sources: [], flags: {} }, 'b.json')
    const { data } = importMoraData(await blob.text())

    expect(link.click).toHaveBeenCalled()
    expect(link.download).toBe('b.json')
    expect(data.events).toEqual([{ itemId: 'a', type: 'save', ts: 1 }])
    expect(data.dismissedHints).toEqual({ x: true })
  })

  it('leaves them unset for older backups', () => {
    const { data } = importMoraData('{"items":[]}')
    expect(data.events).toBeUndefined()
    expect(data.dismissedHints).toBeUndefined()
  })
})
