import { describe, it, expect, vi, afterEach } from 'vitest'
import { enrichCapturedItem, applyPreview } from '../enrichCapturedItem.js'
import { titleFromUrl } from '../normalizeCapture.js'
import { captureItem } from '../captureItem.js'
import { deduplicateCapture } from '../deduplicateCapture.js'
import { exportMoraData } from '../exportMoraData.js'
import { buildSampleItems } from '../../data/sampleLibrary.js'

afterEach(() => vi.unstubAllGlobals())

describe('fallback title', () => {
  it.each([
    ['https://www.example.com/blog/how-to-do-great-work.html', 'How to do great work · example.com'],
    ['https://example.com/post/dQw4w9WgXcQ', 'example.com'],
    ['https://example.com/a-title-1a2b3c4d5e', 'A title · example.com'],
    ['https://example.com/', 'example.com'],
    ['not a url', 'Saved Link'],
  ])('%s', (url, title) => expect(titleFromUrl(url)).toBe(title))
})

describe('server preview on the web', () => {
  const answer = { title: 'Real Title', description: 'Real', image: 'https://a.com/i.png', siteName: 'A', url: 'https://a.com/x' }

  it('replaces the fallback title through /api/preview', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => answer })
    vi.stubGlobal('window', {})
    vi.stubGlobal('fetch', fetch)
    const saved = captureItem({ url: 'https://a.com/some-page' })
    const update = await enrichCapturedItem(saved.url, saved)
    expect(fetch.mock.calls[0][0]).toBe('/api/preview?url=https%3A%2F%2Fa.com%2Fsome-page')
    expect(applyPreview(saved, saved, update)).toMatchObject({ title: 'Real Title', description: 'Real', thumbnail: answer.image, metadata: { siteName: 'A' } })
  })

  it('does not overwrite what the user edited meanwhile', () => {
    const saved = captureItem({ url: 'https://a.com/some-page' })
    const edited = { ...saved, title: 'Mine', description: 'My words' }
    const next = applyPreview(edited, saved, { title: 'Real', description: 'Real', thumbnail: answer.image })
    expect(next).toMatchObject({ title: 'Mine', description: 'My words', thumbnail: answer.image })
    expect(applyPreview({ ...saved, url: 'https://b.com' }, saved, { title: 'Real' }).title).toBe(saved.title)
  })
})

describe('sample library', () => {
  const samples = buildSampleItems()
  const own = captureItem({ url: 'https://a.com/mine' })

  it('is eight distinct marked links', () => {
    expect(new Set(samples.map(s => s.url)).size).toBe(8)
    expect(samples.every(s => s.sample && s.id && s.title)).toBe(true)
  })

  it('never blocks a real save', () => {
    expect(deduplicateCapture(samples, captureItem({ url: samples[0].url })).isDuplicate).toBe(false)
  })

  it('stays out of backups, with its flags and events', () => {
    const id = samples[0].id
    const backup = JSON.parse(exportMoraData({ items: [...samples, own], flags: { [id]: {}, [own.id]: {} }, events: [{ itemId: id }, { itemId: own.id }] }))
    expect(backup.items.map(i => i.id)).toEqual([own.id])
    expect(Object.keys(backup.flags)).toEqual([own.id])
    expect(backup.events).toEqual([{ itemId: own.id }])
  })
})
