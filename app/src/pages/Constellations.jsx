import { useMemo } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { searchItems } from '../components/MoraUI'
import { relativeTime } from '../utils/relativeTime'
import { groupItemsByTags } from '../utils/groupItems'
import { buildDisplayMemory } from '../utils/buildDisplayMemory'
import { enrichSemanticMetadata } from '../utils/enrichSemanticMetadata'

function constellationBlurb(tag, items) {
  const sourceCounts = items.reduce((acc, item) => {
    const key = (item.source || 'web').toLowerCase()
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  const dominantSource = Object.entries(sourceCounts)
    .sort((a, b) => b[1] - a[1])[0]?.[0]

  const prettySource = dominantSource
    ? dominantSource
        .split(/[\s.-]+/)
        .filter(Boolean)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')
    : null

  const recentCount = items.filter(item => {
    const createdAt = item.createdAt || 0
    return Date.now() - createdAt < 1000 * 60 * 60 * 24 * 30
  }).length

  if (prettySource && recentCount >= Math.max(2, Math.ceil(items.length / 3))) {
    return `A thread around ${tag}, with several recent keeps and a strong pull toward ${prettySource}.`
  }

  if (prettySource) {
    return `A recurring thread around ${tag}, turning up often among what you've kept from ${prettySource}.`
  }

  return `A recurring thread around ${tag}, gathered from the patterns Mora has noticed in your archive.`
}

export default function Constellations() {
  const { items, flags } = useApp()
  const navigate = useNavigate()
  const { query } = useOutletContext()

  const enrichedItems = useMemo(() =>
    items.map(item => {
      const { themes } = enrichSemanticMetadata(item)
      if (themes.length === 0) return item
      const existing = Array.isArray(item.tags) ? item.tags : []
      return { ...item, tags: [...new Set([...existing, ...themes])] }
    }),
    [items]
  )

  const groups = groupItemsByTags(enrichedItems, flags)
  const matching = new Set(searchItems(items, query).map(item => item.id))
  const groupEntries = Object.entries(groups)
    .map(([tag, grouped]) => [tag, grouped.filter(item => matching.has(item.id))])
    .filter(([, grouped]) => grouped.length > 0)
    .sort((a, b) => b[1].length - a[1].length)

  const handleItemClick = (id) => {
    navigate(`/item/${encodeURIComponent(id)}`)
  }

  return (
    <div className="m-constellations">
      <p className="m-constellations-intro">
        Patterns Mora has noticed in what you've saved. They form on their own — you don't have to tend them.
      </p>

      {groupEntries.length === 0 ? (
        <p className="m-constellations-empty">{query.trim() ? 'Nothing matches that. Try a softer search.' : 'No threads yet. They’ll appear as you keep more.'}</p>
      ) : (
        groupEntries.map(([tag, groupedItems]) => (
          <section key={tag} className="m-constellation">
            <div className="m-constellation-head">
              <h2 className="m-constellation-name">{tag}</h2>
              <span className="m-constellation-count">{groupedItems.length} saves</span>
            </div>

            <p className="m-constellation-blurb">{constellationBlurb(tag, groupedItems)}</p>

            <ul className="m-constellation-list">
              {groupedItems.map(item => (
                <li key={item.id}>
                  <span className="m-cl-time">{relativeTime(item.createdAt)}</span>
                  <button type="button" className="m-cl-title m-card-open" onClick={() => handleItemClick(item.id)}>
                    {buildDisplayMemory(item).displayTitle}
                  </button>
                  <span className="m-cl-source">{item.source || 'web'}</span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
