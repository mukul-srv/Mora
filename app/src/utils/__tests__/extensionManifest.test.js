import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL(`../../../../mora-extension/${name}`, import.meta.url), 'utf8')

describe('extension manifest', () => {
  it('matches the app origin constant in background.js', () => {
    const origin = read('background.js').match(/MORA_APP_ORIGIN = "([^"]+)"/)[1]
    const manifest = JSON.parse(read('manifest.json'))
    expect(manifest.host_permissions).toEqual([`${origin}/*`])
    expect(manifest.content_scripts[0].matches).toEqual([`${origin}/*`])
  })
})
