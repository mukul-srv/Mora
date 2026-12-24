// Capture rules shared by the web app and the mobile share code

// randomUUID needs a secure context; plain-HTTP LAN dev servers lack it
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export function isValidThumbnailUrl(url) {
  if (!url || typeof url !== 'string') return false
  return url.startsWith('http://') || url.startsWith('https://')
}

export function safeParseUrl(url) {
  if (!url || typeof url !== 'string') return null
  try {
    return new URL(url)
  } catch {
    return null
  }
}

// Whole domain labels only: netflix.com must not read as x.com
const PLATFORM_HOSTS = {
  youtube: /(^|\.)(youtube\.com|youtu\.be)$/,
  spotify: /(^|\.)(spotify\.com|spotify\.link)$/,
  instagram: /(^|\.)instagram\.com$/,
  pinterest: /(^|\.)(pinterest\.[a-z]{2,3}(\.[a-z]{2})?|pin\.it)$/,
  x: /(^|\.)(x\.com|twitter\.com)$/,
  linkedin: /(^|\.)linkedin\.com$/,
  medium: /(^|\.)medium\.com$/,
}

export function inferPlatform(url) {
  const hostname = safeParseUrl(url)?.hostname.toLowerCase()
  if (!hostname) return null
  return Object.keys(PLATFORM_HOSTS).find(name => PLATFORM_HOSTS[name].test(hostname)) ?? null
}

export function inferSource(url, explicitSource) {
  if (explicitSource && explicitSource !== 'web') return explicitSource
  const platform = inferPlatform(url)
  if (platform) return platform

  const hostname = safeParseUrl(url)?.hostname.toLowerCase() ?? ''
  return hostname.replace(/^www\./, '').split('.')[0] || 'manual'
}

const TYPES = {
  youtube: 'video',
  spotify: 'song',
  instagram: 'post',
  pinterest: 'image',
  x: 'post',
  linkedin: 'post',
  medium: 'article',
}

export const inferType = source => TYPES[source] || 'link'

export const PLATFORM_FALLBACKS = {
  youtube: 'YouTube Video',
  spotify: 'Spotify Track',
  instagram: 'Instagram Post',
  pinterest: 'Pinterest Pin',
  x: 'X Post',
  linkedin: 'LinkedIn Post',
  medium: 'Medium Article',
}

const STOPWORDS = new Set([
  'the','and','for','with','this','that','from','you','your','are','was',
  'its','has','had','not','but','they','will','can','all','more','have',
  'been','what','how','when','who','which','into','about','than','also',
])

export function extractTags(text) {
  if (!text || typeof text !== 'string') return []
  return [...new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !STOPWORDS.has(w))
  )].slice(0, 5)
}
