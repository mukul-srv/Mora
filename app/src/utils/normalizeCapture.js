import {
  newId, isValidThumbnailUrl, safeParseUrl, inferPlatform, inferSource, inferType, extractTags, PLATFORM_FALLBACKS,
} from '../../../shared/capture.js'
import { normalizeTag } from './filterItems'

// Site-name-only titles that carry no useful information
const SITE_NAME_TITLES = new Set([
  'youtube', 'pinterest', 'instagram', 'spotify', 'twitter', 'x',
  'tiktok', 'linkedin', 'facebook', 'reddit', 'medium', 'home', 'untitled',
])

function isSuppressedTitle(title, source, url) {
  const lower = title.toLowerCase()
  if (SITE_NAME_TITLES.has(lower)) return true
  // Pinterest search page: title is just the search query — suppress it in inferTitle fallback
  if (source === 'pinterest') {
    const parsed = safeParseUrl(url)
    if (parsed?.pathname.includes('/search/')) return true
  }
  return false
}

// --- Pinterest-specific title extraction ---

const GENERIC_PINTEREST_TITLES = new Set([
  'pinterest', 'pin', 'pinterest pin', 'image', 'photo', 'picture',
  'video', 'save', 'saved', 'discover', 'home', 'untitled', 'ideas',
])

function isGenericPinterestTitle(title) {
  if (!title || title.length < 3) return true
  const lower = title.toLowerCase().trim()
  if (GENERIC_PINTEREST_TITLES.has(lower)) return true
  // "word - Pinterest" / "word | Pinterest" suffix
  if (/[-|·]\s*pinterest\s*$/i.test(lower)) return true
  return false
}

function pinterestBoardFromUrl(url) {
  const parsed = safeParseUrl(url)
  if (!parsed) return null
  const parts = parsed.pathname.split('/').filter(Boolean)
  // /username/board-name/ — skip system paths
  const SYSTEM_PATHS = new Set(['pin', 'search', 'topic', 'ideas', 'today', 'explore', 'settings'])
  if (parts.length >= 2 && !SYSTEM_PATHS.has(parts[0])) {
    const slug = parts[1]
    if (slug && slug.length > 2 && !/^\d+$/.test(slug)) {
      return slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim()
    }
  }
  return null
}

function firstMeaningfulPhrase(text, maxWords = 8) {
  if (!text || typeof text !== 'string') return null
  const sentence = text.split(/[.!?\n]/)[0].trim()
  const words = sentence.split(/\s+/).filter(w => w.length > 1).slice(0, maxWords)
  const phrase = words.join(' ').trim()
  return phrase.length >= 8 ? phrase : null
}

function buildPinterestTitle(formData, seenTitles) {
  const url = formData.url || ''
  const isSearch = safeParseUrl(url)?.pathname.includes('/search/')

  const rawCandidates = [
    formData.metadata?.pinTitle,
    formData.metadata?.ogTitle,
    !isSearch ? formData.title : null,
    formData.metadata?.imageAlt,
    firstMeaningfulPhrase(formData.description),
    firstMeaningfulPhrase(formData.metadata?.ogDescription),
    firstMeaningfulPhrase(formData.selectedText),
    pinterestBoardFromUrl(url),
  ]

  for (const candidate of rawCandidates) {
    if (!candidate) continue
    const cleaned = candidate.trim().slice(0, 100)
    if (isGenericPinterestTitle(cleaned)) continue
    if (seenTitles.has(cleaned.toLowerCase())) continue
    return cleaned
  }

  return null
}

// --- end Pinterest ---

export function inferTitle(url, source, userTitle) {
  const cleaned = userTitle?.trim()

  if (cleaned && !isSuppressedTitle(cleaned, source, url)) {
    return cleaned
  }

  if (PLATFORM_FALLBACKS[source]) return PLATFORM_FALLBACKS[source]

  return titleFromUrl(url)
}

const GENERIC_SEGMENTS = new Set(['index', 'watch', 'item', 'view', 'page', 'status', 'reel', 'track', 'post'])

// The path's last wordy segment plus the host; ids are not words
export function titleFromUrl(url) {
  const parsed = safeParseUrl(url)
  if (!parsed?.hostname) return 'Saved Link'
  const host = parsed.hostname.replace(/^www\./, '')
  for (const segment of parsed.pathname.split('/').filter(Boolean).reverse()) {
    let text = segment
    try { text = decodeURIComponent(segment) } catch { /* keep it encoded */ }
    const words = text.replace(/\.[a-z0-9]{2,5}$/i, '').split(/[-_+\s]+/).filter(Boolean)
    while (words.length > 1 && /\d/.test(words.at(-1)) && words.at(-1).length >= 6) words.pop()
    const single = words.length === 1
    if (single && (!/^\p{Lu}?\p{Ll}{2,}$/u.test(words[0]) || GENERIC_SEGMENTS.has(words[0].toLowerCase()))) continue
    if (!words.some(word => /\p{L}{2,}/u.test(word))) continue
    const phrase = words.join(' ').slice(0, 80)
    return `${phrase[0].toUpperCase()}${phrase.slice(1)} · ${host}`
  }
  return host
}

export function normalizeTags(tagsInput) {
  if (Array.isArray(tagsInput)) {
    return tagsInput
      .map(normalizeTag)
      .filter(Boolean)
      .filter((t, i, a) => a.indexOf(t) === i)
  }
  if (!tagsInput || typeof tagsInput !== 'string') return []

  return tagsInput
    .split(',')
    .map(normalizeTag)
    .filter(tag => tag.length > 0)
    .filter((tag, index, arr) => arr.indexOf(tag) === index)
}

export function normalizeItem(formData, existingItem = null, seenTitles = new Set()) {
  const isEditing = !!existingItem
  const now = Date.now()

  const explicitSource = formData.source?.trim()
  const urlSource = inferSource(formData.url)
  // Prefer URL-inferred platform over a generic 'web' from the extension
  const source = (explicitSource && explicitSource !== 'web') ? explicitSource : (urlSource || explicitSource || 'web')

  // Pinterest: extract best available title from all metadata fields; bypass inferTitle
  const pinterestTitle = source === 'pinterest' ? buildPinterestTitle(formData, seenTitles) : null
  const title = pinterestTitle ?? inferTitle(formData.url, source, formData.title)
  const type = formData.type || formData.filterKey || existingItem?.type || inferType(source)
  // An explicitly emptied image field while editing removes the thumbnail
  const imageFields = [formData.thumbnail, formData.imageUrl]
  const clearThumbnail = isEditing && imageFields.includes('') && !imageFields.some(Boolean)
  const manualTags = normalizeTags(formData.tags)
  const textBlob = [formData.title, formData.description, formData.source, formData.selectedText]
    .filter(Boolean).join(' ')
  const autoTags = extractTags(textBlob)
  // Editing keeps exactly the tags in the field; only new captures get auto-tags
  const tags = isEditing
    ? (formData.tags === undefined ? existingItem.tags || [] : manualTags)
    : [...new Set([...manualTags, ...autoTags])].slice(0, 8)

  return {
    id: isEditing ? existingItem.id : newId(),
    title,
    url: formData.url || null,
    source: source || 'web',
    type,
    thumbnail: (!clearThumbnail && [formData.thumbnail, formData.imageUrl, formData.metadata?.thumbnail, existingItem?.thumbnail].find(isValidThumbnailUrl)) || "",
    description: (isEditing ? formData.description ?? existingItem.description : formData.description) || "",
    tags,
    mood: formData.mood?.trim() || null,
    body: (isEditing ? formData.body ?? existingItem.body : formData.body) || '',
    createdAt: isEditing ? existingItem.createdAt : now,
    updatedAt: isEditing ? now : null,
    externalId: formData.externalId ?? null,
    memoryDate: formData.memoryDate ?? existingItem?.memoryDate ?? null,
    memoryType: formData.memoryType ?? existingItem?.memoryType ?? null,
    privateNote: formData.privateNote ?? existingItem?.privateNote ?? null,
    schemaVersion: existingItem?.schemaVersion || 1,
    metadata: {
      ...(existingItem?.metadata || {}),
      thumbnail: (!clearThumbnail && [formData.thumbnail, formData.imageUrl, formData.metadata?.thumbnail, existingItem?.metadata?.thumbnail].find(isValidThumbnailUrl)) || null,
      description: (isEditing ? formData.description ?? existingItem.metadata?.description : formData.description) || "",
      source: source || existingItem?.metadata?.source || "",
      type: type || existingItem?.metadata?.type || "",
      platform: inferPlatform(formData.url) || existingItem?.metadata?.platform || null,
      hostname: safeParseUrl(formData.url)?.hostname || existingItem?.metadata?.hostname || null,
      canonicalUrl: formData.url || existingItem?.metadata?.canonicalUrl || null,
      origin: formData.origin || existingItem?.metadata?.origin || 'manual',
      capturedAt: isEditing ? existingItem.metadata?.capturedAt : now,
    },
    raw: isEditing ? (existingItem?.raw || {}) : (formData.raw || {}),
  }
}
