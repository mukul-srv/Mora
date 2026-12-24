import { describe, it, expect } from 'vitest'
import { arrivalsByPath } from '../waysIn'
import { items as samples } from '../../data/items'

const item = (origin, createdAt) => ({ id: origin + createdAt, title: 't', createdAt, metadata: { origin } })

describe('arrivalsByPath', () => {
  it('counts and finds the last arrival for each path', () => {
    const result = arrivalsByPath([item('mora', 1), item('manual', 5), item('extension', 3), item('extension', 2)])
    expect(result.written).toEqual({ count: 2, last: 5 })
    expect(result.extension).toEqual({ count: 2, last: 3 })
    expect(result.android).toEqual({ count: 0, last: null })
  })

  it('leaves the starter memories out', () => {
    const seeded = samples.map(s => ({ ...s, createdAt: 9, metadata: { origin: 'manual' } }))
    expect(arrivalsByPath(seeded).written).toEqual({ count: 0, last: null })
  })
})
