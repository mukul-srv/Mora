import { inferTitle } from './normalizeCapture.js'

const TIMEOUT_MS = 6000
const PREVIEW_TIMEOUT_MS = 8000 // the server gives up at 6 s
const MAX_BYTES = 60 * 1024  // 60KB covers <head> for most sites

const PLACEHOLDER_TITLES = new Set([
  'Instagram Post', 'Instagram Reel', 'Instagram Story', 'Instagram Video',
  'Pinterest Pin', 'YouTube Video', 'Spotify Track',
  'X Post', 'LinkedIn Post', 'Medium Article', 'Saved Link', 'Untitled',
])

function isValidUrl(url) {
  return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

function extractMetaContent(html, property) {
  const esc = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${esc}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${esc}["']`, 'i'),
  ]
  for (const re of patterns) {
    const m = html.match(re)
    if (m?.[1]) return decodeEntities(m[1].trim())
  }
  return null
}

function parseOg(html) {
  return {
    title:
      extractMetaContent(html, 'og:title') ??
      extractMetaContent(html, 'twitter:title'),
    description:
      extractMetaContent(html, 'og:description') ??
      extractMetaContent(html, 'twitter:description'),
    thumbnail:
      extractMetaContent(html, 'og:image') ??
      extractMetaContent(html, 'twitter:image'),
  }
}

// --- Instagram-specific extraction (OG tags absent by design) ---

function isInstagramUrl(url) {
  try { return /(?:^|\.)instagram\.com$/.test(new URL(url).hostname) } catch { return false }
}

function extractInstagramType(url) {
  if (/\/reel\//i.test(url)) return 'Reel'
  if (/\/p\//i.test(url)) return 'Post'
  if (/\/stories\//i.test(url)) return 'Story'
  if (/\/tv\//i.test(url)) return 'Video'
  return 'Post'
}

function extractInstagramUsername(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    const reserved = new Set(['p', 'reel', 'tv', 'stories', 'explore', 'accounts', 'direct', 'reels'])
    if (parts.length >= 1 && !reserved.has(parts[0])) return parts[0]
  } catch { /* malformed URL: no handle */ }
  return null
}

function extractFromJsonLd(html) {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let m
  while ((m = re.exec(html)) !== null) {
    try {
      const raw = JSON.parse(m[1])
      const items = Array.isArray(raw) ? raw : [raw]
      for (const item of items) {
        const t = item['@type']
        if (t === 'VideoObject' || t === 'ImageObject' || t === 'SocialMediaPosting') {
          const img = item.thumbnailUrl ?? (typeof item.image === 'string' ? item.image : item.image?.url) ?? null
          return {
            title: item.name ?? null,
            description: item.description ?? null,
            thumbnail: isValidUrl(img) ? img : null,
          }
        }
      }
    } catch { /* best effort: keep existing metadata */ }
  }
  return null
}

function extractFromEmbeddedJson(html) {
  // Instagram embeds page data in script tags; caption and display_url sometimes appear in <head> scripts
  const captionRe = /"(?:accessibility_caption|caption_text|text)"\s*:\s*"((?:[^"\\]|\\.)*)"/
  const thumbRe = /"display_url"\s*:\s*"(https:[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/
  const cm = html.match(captionRe)
  const tm = html.match(thumbRe)
  if (!cm && !tm) return null
  const caption = cm
    ? decodeEntities(cm[1].replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\\\//g, '/').trim())
    : null
  const thumb = tm ? tm[1].replace(/\\\//g, '/') : null
  return {
    title: caption ? caption.slice(0, 120) + (caption.length > 120 ? '…' : '') : null,
    description: caption ?? null,
    thumbnail: isValidUrl(thumb) ? thumb : null,
  }
}

function extractHtmlTitle(html) {
  const m = html.match(/<title[^>]*>([^<]{3,200})<\/title>/i)
  if (!m) return null
  const title = decodeEntities(m[1].trim())
  if (/^instagram$/i.test(title)) return null
  // "@username on Instagram: \"caption...\"" → keep just the user/platform part
  const clean = title
    .replace(/\s*on\s+Instagram:\s*".*$/i, ' on Instagram')
    .replace(/\s*•\s*Instagram.*$/i, '')
    .trim()
  return clean.length >= 5 ? clean : null
}

function extractInstagramMeta(html, url) {
  const fromJsonLd = extractFromJsonLd(html)
  if (fromJsonLd) return fromJsonLd

  const fromJson = extractFromEmbeddedJson(html)
  if (fromJson) return fromJson

  const type = extractInstagramType(url)
  const username = extractInstagramUsername(url)
  const htmlTitle = extractHtmlTitle(html)
  return {
    title: htmlTitle ?? (username ? `Instagram ${type} by @${username}` : `Instagram ${type}`),
    description: null,
    thumbnail: null,
  }
}

// Native fetches the page itself; browsers are stopped by CORS and ask Mora's server.
export function usesServerPreview() {
  if (typeof window === 'undefined') return false
  return !(window.__moraNativeAndroid || window.Capacitor?.isNativePlatform?.() || window.location?.protocol === 'capacitor:')
}

async function serverMeta(url) {
  const response = await fetch(`/api/preview?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS) })
  if (!response.ok) return null
  const data = await response.json()
  return { title: data.title, description: data.description, thumbnail: data.image, siteName: data.siteName }
}

// Only fields still as they were at save time are filled, so nothing the user changed meanwhile is lost.
export function applyPreview(item, saved, update) {
  if (item.id !== saved.id || item.url !== saved.url) return item
  const next = { ...item, metadata: { ...item.metadata } }
  for (const key of ['title', 'description', 'thumbnail']) {
    if (update[key] && (item[key] ?? '') === (saved[key] ?? '')) {
      next[key] = update[key]
      if (key !== 'title') next.metadata[key] = update[key]
    }
  }
  if (update.metadata?.siteName) next.metadata.siteName = update.metadata.siteName
  return next
}

async function pageMeta(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  let response
  try {
    response = await fetch(url, { signal: controller.signal })
  } catch {
    clearTimeout(timer)
    return null
  }
  clearTimeout(timer)

  if (!response.ok) return null

  // response.text() is reliably implemented by Capacitor's fetch polyfill.
  // The streaming ReadableStream path fails on Capacitor because value chunks
  // may not be Uint8Array, causing value.byteLength to be undefined/NaN and
  // silently breaking the read loop before any HTML is collected.
  const full = await response.text()
  const headEnd = full.indexOf('</head>')
  const html = headEnd > 0 && headEnd < MAX_BYTES
    ? full.slice(0, headEnd + 7)
    : full.slice(0, MAX_BYTES)

  const og = parseOg(html)

  let meta = og
  if (!og.title && !og.description && !og.thumbnail && isInstagramUrl(url)) {
    meta = extractInstagramMeta(html, url)
  }

  return meta
}

/**
 * Fetch OG metadata for a URL, return a partial item update or null.
 * Never throws. Returns null on any failure or when nothing useful found.
 * Only overwrites fields that are currently blank/placeholder.
 *
 * @param {string} url
 * @param {{ title?: string, description?: string, thumbnail?: string }} existingItem
 * @returns {Promise<object|null>}
 */
export async function enrichCapturedItem(url, existingItem = {}) {
  if (!isValidUrl(url)) return null

  try {
    const meta = usesServerPreview() ? await serverMeta(url) : await pageMeta(url)
    if (!meta) return null

    const update = {}

    const curTitle = existingItem.title?.trim() ?? ''
    // A preview title that is only a site name says less than the placeholder
    const title = meta.title && inferTitle(url, existingItem.source, meta.title) === meta.title.trim() ? meta.title : null
    const isAuto = !curTitle || PLACEHOLDER_TITLES.has(curTitle) || curTitle === inferTitle(url, existingItem.source)
    if (title && isAuto) {
      update.title = title
    }

    if (meta.description && !existingItem.description?.trim()) {
      update.description = meta.description
    }

    if (meta.thumbnail && isValidUrl(meta.thumbnail) && !existingItem.thumbnail?.trim()) {
      update.thumbnail = meta.thumbnail
      update.metadata = { thumbnail: meta.thumbnail }
    }

    if (meta.siteName) update.metadata = { ...update.metadata, siteName: meta.siteName }

    return Object.keys(update).length > 0 ? update : null
  } catch (err) {
    console.warn('[enrich] caught error:', err?.message ?? err)
    return null
  }
}
