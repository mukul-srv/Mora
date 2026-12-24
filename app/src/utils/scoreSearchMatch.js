import { getItemMemoryText } from './getItemMemoryText'
import { getRecencyScore } from './getRecencyScore'
import { memoByRef } from './memoByRef'

// Accents are dropped so "cafe" finds "café"; letters of every script are kept.
function normalize(str) {
  return str.toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

const searchText = memoByRef(item => ` ${normalize(getItemMemoryText(item))} `)

export function matchesSearch(query, item) {
  const text = searchText(item)
  return normalize(query).split(' ').every(word => text.includes(word))
}

export function scoreSearchMatch(query, item) {
  const q = normalize(query)
  if (!q) return 0

  const text = searchText(item)
  let score = text.includes(q) ? 5 : 0

  for (const word of q.split(' ')) {
    if (text.includes(` ${word} `)) {
      score += 3
    } else if (text.includes(word)) {
      score += 1
    }
  }

  if (score === 0) return 0

  score += getRecencyScore(item.createdAt) * 0.3
  return score
}

export function semanticSearch(query, items) {
  const q = query.trim()
  if (!q) return items

  return items
    .map(item => ({ item, score: scoreSearchMatch(query, item) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item)
}
