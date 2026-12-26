import { parseTarget, safeFetch } from './_lib/safeFetch.mjs'
import { decodeBody, imageUrl, parsePreview, plain } from './_lib/html.mjs'

// shortcut: per-instance memory only, move to a shared store (Vercel WAF or KV) if abused
const LIMIT = 30
const WINDOW_MS = 60_000
const hits = new Map()

export function rateLimited(ip, now = Date.now()) {
  const entry = hits.get(ip)
  if (!entry || now - entry.since >= WINDOW_MS) {
    if (hits.size >= 5000) hits.clear()
    hits.set(ip, { since: now, count: 1 })
    return false
  }
  return ++entry.count > LIMIT
}

// Browsers name the calling site; same-origin GETs carry Sec-Fetch-Site and no Origin
function fromElsewhere({ headers }) {
  const site = headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return true
  if (!headers.origin) return false
  try { return new URL(headers.origin).host !== headers.host } catch { return true }
}

const isYouTube = url => /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname)

export async function preview(target, fetchSafely = safeFetch) {
  if (isYouTube(target)) {
    const oembed = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(target.href)}`
    const data = JSON.parse((await fetchSafely(oembed, { types: /^application\/json\b/i })).body.toString('utf8'))
    const author = plain(data.author_name, 100)
    return {
      title: plain(data.title, 300),
      description: author ? `Video by ${author}` : '',
      image: imageUrl(data.thumbnail_url),
      siteName: 'YouTube',
      url: target.href,
    }
  }
  const page = await fetchSafely(target.href)
  return parsePreview(decodeBody(page.body, page.contentType), page.url)
}

function send(res, status, body, cache = 'no-store') {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', cache)
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method' })
  if (fromElsewhere(req)) return send(res, 403, { error: 'origin' })
  const ip = req.headers['x-real-ip'] ?? req.socket?.remoteAddress ?? ''
  if (rateLimited(ip)) return send(res, 429, { error: 'slow down' })
  const target = parseTarget(new URL(req.url, 'http://localhost').searchParams.get('url') ?? '')
  if (!target || target.href.length > 2048) return send(res, 400, { error: 'url' })
  try {
    const result = await preview(target)
    if (!result.title && !result.description && !result.image) throw new Error('empty')
    return send(res, 200, result, 'public, max-age=3600, s-maxage=86400')
  } catch {
    return send(res, 404, { error: 'unavailable' })
  }
}
