import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import {
  ActiveFilters,
  Eyebrow,
  FILTER_DEFINITIONS,
  MemoryCard,
  Pill,
  Rule,
  SourceChip,
  TagFilterBar,
  mapItemToMemory,
  searchMemories,
} from '../components/MoraUI'
import { filterItemsAdvanced, getTopTags } from '../utils/filterItems'
import { buildDisplayMemory } from '../utils/buildDisplayMemory'
import { OnboardingHint } from '../components/OnboardingHint'
import { groupByMood } from '../utils/groupByMood'

export default function Moodboard() {
  const navigate = useNavigate()
  const { query } = useOutletContext()
  const { items, flags, resurfacedItems, resurfacingSignals, personalRecallMoments, addSamples, removeSamples } = useApp()
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const [activeTags, setActiveTags] = useState([])
  const [activeSource, setActiveSource] = useState(null)

  const memories = useMemo(
    () => items.map(item => mapItemToMemory(item, flags)),
    [items, flags]
  )

  const resurfaced = useMemo(
    () => resurfacedItems
      .slice(0, 3)
      .map(item => mapItemToMemory(item, flags))
      .filter(Boolean),
    [resurfacedItems, flags]
  )

  const topTags = useMemo(() => getTopTags(items, 8), [items])

  const resurfaceBlurb = useMemo(() => {
    const { recurringThemes, dormantThemes, trendCandidates } = resurfacingSignals || {}
    if (recurringThemes?.length > 0 && trendCandidates?.length > 0) {
      return `You've returned to ${recurringThemes[0].theme.toLowerCase()} often. These feel relevant again.`
    }
    if (dormantThemes?.length > 0) {
      return `You haven't revisited ${dormantThemes[0].theme.toLowerCase()} recently. These might reconnect you.`
    }
    if (recurringThemes?.length > 0) {
      return `You've returned to ${recurringThemes[0].theme.toLowerCase()} often.`
    }
    return 'A few things you kept a while ago.'
  }, [resurfacingSignals])

  // The panel above may already say this theme keeps returning.
  const panelTheme = resurfaced.length === 3 && resurfaceBlurb.startsWith("You've returned to")
    ? resurfacingSignals.recurringThemes[0].theme.toLowerCase()
    : null
  const moments = (personalRecallMoments || []).filter(m => m.toLowerCase() !== `you return to ${panelTheme} often.`)

  const filteredMemories = useMemo(() => {
    const base = filterItemsAdvanced(memories, { type: filter, tags: activeTags, source: activeSource })
    return searchMemories(base, query).sort((a, b) => (b.raw.createdAt || 0) - (a.raw.createdAt || 0))
  }, [memories, filter, activeTags, activeSource, query])

  const hasMoods = useMemo(() => items.some(item => String(item.mood || '').trim()), [items])
  const groups = hasMoods && sort === 'feeling'
    ? groupByMood(filteredMemories)
    : [{ mood: null, memories: filteredMemories }]

  const openItem = (id) => {
    navigate(`/item/${encodeURIComponent(id)}`)
  }

  const toggleTag = (tag) => {
    setActiveTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    )
  }

  return (
    <div className="m-library">
      {resurfaced.length === 3 ? (
        <section className="m-resurface">
          <div className="m-resurface-head">
            <Eyebrow color="var(--mora-ochre)">A LITTLE FROM THE PAST</Eyebrow>
            <p className="m-resurface-blurb">{resurfaceBlurb}</p>
          </div>
          <div className="m-resurface-row">
            {resurfaced.map(memory => (
              <button key={memory.id} type="button" className="m-resurface-card" onClick={() => openItem(memory.id)}>
                <span className="m-resurface-when">{memory.time}</span>
                <span className="m-resurface-title">{buildDisplayMemory(memory.raw).displayTitle}</span>
                <SourceChip source={memory.source} />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {moments.length > 0 && (
        <section className="m-familiar">
          <Eyebrow color="var(--mora-ochre)">FAMILIAR THEMES</Eyebrow>
          <div className="m-familiar-moments">
            {moments.map((moment, i) => (
              <p key={i} className="m-familiar-moment">{moment}</p>
            ))}
          </div>
        </section>
      )}

      <Rule ornament />

      <div className="m-filterbar">
        <div className="m-filters">
          {FILTER_DEFINITIONS.map(definition => (
            <Pill
              key={definition.id}
              active={filter === definition.id}
              onClick={() => setFilter(definition.id)}
            >
              {definition.label}
            </Pill>
          ))}
          <TagFilterBar topTags={topTags} activeTags={activeTags} onToggle={toggleTag} />
        </div>
        {hasMoods ? (
          <div className="m-sort">
            <span className="m-sort-label">arranged by</span>
            <button
              type="button"
              className={`m-sort-btn${sort === 'feeling' ? ' is-active' : ''}`}
              aria-pressed={sort === 'feeling'}
              onClick={() => setSort('feeling')}
            >
              feeling
            </button>
            <span className="m-sort-sep">·</span>
            <button
              type="button"
              className={`m-sort-btn${sort === 'recent' ? ' is-active' : ''}`}
              aria-pressed={sort === 'recent'}
              onClick={() => setSort('recent')}
            >
              most recent
            </button>
          </div>
        ) : null}
      </div>

      <ActiveFilters
        activeTags={activeTags}
        activeSource={activeSource}
        onRemoveTag={tag => setActiveTags(prev => prev.filter(t => t !== tag))}
        onRemoveSource={() => setActiveSource(null)}
      />

      {memories.length >= 5 && (
        <OnboardingHint hintKey="search">
          Search looks through titles, your words, private notes, collections, sources and tags.
        </OnboardingHint>
      )}

      {items.some(item => item.sample) && (
        <p className="m-form-hint" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          Some of these are samples.
          <button type="button" className="m-btn m-btn-secondary" onClick={removeSamples}>Remove samples</button>
        </p>
      )}

      {memories.length === 0 ? (
        <div className="m-empty">
          <p>Nothing here yet. When you save something — a song, a quote, a half-formed idea — it’ll find a home in this room.</p>
          <button type="button" className="m-btn m-btn-secondary" onClick={addSamples}>Explore with a sample library</button>
        </div>
      ) : filteredMemories.length === 0 ? (
        <div className="m-empty">
          <p>Nothing matches that. Try a softer search, or clear the filter.</p>
        </div>
      ) : (
        groups.map(group => (
          <section key={group.mood || 'all'}>
            {group.mood ? <h2 className="m-eyebrow">{group.mood}</h2> : null}
            <div className="m-grid">
              {group.memories.map(memory => (
                <MemoryCard key={memory.id} memory={memory} onOpen={openItem} onSource={setActiveSource} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
