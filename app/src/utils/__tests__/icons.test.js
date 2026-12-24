/* global process */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const src = join(process.cwd(), 'src')
const sources = readdirSync(src, { recursive: true })
  .filter(f => /\.jsx?$/.test(f) && !/design-kit|__tests__/.test(f))
  .map(f => readFileSync(join(src, f), 'utf8'))
  .join('\n')
const css = readFileSync(join(src, 'assets/fonts/fonts.css'), 'utf8')
const names = pattern => [...new Set([...sources.matchAll(pattern)].map(m => m[1]))]

describe('icon subset', () => {
  it('has a rule for every icon used, including names built from icon fields', () => {
    const used = [...names(/(?<![\w-])ph-([a-z][a-z0-9-]*)/g), ...names(/\bicon:\s*'([a-z0-9-]+)'/g)].filter(n => n !== 'fill')
    expect(used.length).toBeGreaterThan(10)
    expect(used.filter(n => !css.includes(`.ph.ph-${n}:before`))).toEqual([])
  })

  it('has a rule for every filled icon', () => {
    expect(names(/ph-fill ph-([a-z0-9-]+)/g).filter(n => !css.includes(`.ph-fill.ph-${n}:before`))).toEqual([])
  })
})
