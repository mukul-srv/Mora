import { describe, it, expect } from 'vitest'
import { normalizeUrl, getPlatformId, deduplicateCapture } from './deduplicateCapture'

describe('deduplicateCapture utils', () => {
  it('normalizes URLs by removing tracking and trailing slash', () => {
    const a = normalizeUrl('https://example.com/path/?utm_source=foo&b=2#frag')
    expect(a).toBe('https://example.com/path?b=2')
  })

  it('extracts platform ids for instagram and pinterest', () => {
    expect(getPlatformId({ source: 'instagram', url: 'https://instagram.com/p/AbC123/' })).toBe('AbC123')
    expect(getPlatformId({ source: 'instagram', url: 'https://instagram.com/reel/XYZ987?utm=1' })).toBe('XYZ987')
    expect(getPlatformId({ source: 'pinterest', url: 'https://www.pinterest.com/pin/123456789012345/' })).toBe('123456789012345')
  })

  it('keeps path and query case', () => {
    expect(normalizeUrl('HTTPS://Example.COM/AbC?q=XyZ')).toBe('https://example.com/AbC?q=XyZ')
  })

  it('returns youtube ids only for video urls', () => {
    const id = url => getPlatformId({ source: 'youtube', url })
    for (const url of ['https://youtube.com/watch?v=Ab1', 'https://youtu.be/Ab1', 'https://youtube.com/shorts/Ab1', 'https://youtube.com/live/Ab1', 'https://youtube.com/embed/Ab1']) {
      expect(id(url)).toBe('Ab1')
    }
    expect(id('https://youtube.com/playlist?list=PL1')).toBeNull()
    expect(id('https://youtube.com/@someone/videos')).toBeNull()
  })

  it('detects duplicates by platformId or normalized url', () => {
    const existing = [
      { id: '1', url: 'https://instagram.com/p/AbC123', source: 'instagram' }
    ]
    const candidate = { url: 'https://instagram.com/p/AbC123/?utm=1', source: 'instagram' }
    const res = deduplicateCapture(existing, candidate)
    expect(res.isDuplicate).toBe(true)
    expect(res.reason).toBeDefined()
  })
})
