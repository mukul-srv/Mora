import { Buffer } from 'node:buffer'
import { Readable } from 'node:stream'
import { describe, it, expect } from 'vitest'
import { isPublicAddress, parseTarget, resolvePublic, safeFetch, MAX_BYTES } from '../../../../api/_lib/safeFetch.mjs'
import { decodeBody, decodeEntities, parsePreview } from '../../../../api/_lib/html.mjs'
import handler, { preview, rateLimited } from '../../../../api/preview.mjs'

const publicDns = async () => [{ address: '93.184.216.34', family: 4 }]
const reply = (statusCode, headers, body = '') => Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers })

describe('address checks', () => {
  it.each([
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.31.255.255', '192.168.1.1', '198.18.0.1',
    '224.0.0.1', '255.255.255.255', '168.63.129.16', '::', '::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:a9fe:a9fe',
    '64:ff9b::a00:1', 'fc00::1', 'fd00:ec2::254', 'fe80::1', 'fe80::1%eth0', 'ff02::1', '2001:db8::1', '2002:7f00:1::', '2001::1', 'nonsense',
  ])('refuses %s', address => expect(isPublicAddress(address)).toBe(false))

  it.each(['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111'])('allows %s', address => expect(isPublicAddress(address)).toBe(true))

  it.each(['ftp://a.com', 'file:///etc/passwd', 'http://u:p@a.com', 'http://a.com:8080', 'nope'])('rejects %s', url => {
    expect(parseTarget(url)).toBe(null)
  })

  it.each(['http://127.1/', 'http://2130706433/', 'http://0x7f.0.0.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/'])('refuses literal %s', async url => {
    await expect(resolvePublic(parseTarget(url), publicDns)).rejects.toThrow('blocked')
  })

  it('refuses a name with any private answer', async () => {
    const mixed = async () => [...await publicDns(), { address: '10.0.0.1', family: 4 }]
    await expect(resolvePublic(parseTarget('https://a.com'), mixed)).rejects.toThrow('blocked')
  })
})

describe('safeFetch', () => {
  const html = { 'content-type': 'text/html' }

  it.each(['http://127.0.0.1/', 'http://[::1]/', 'http://169.254.169.254/latest', 'http://internal.test/', 'ftp://a.com/', 'http://a.com:22/'])(
    'refuses a redirect to %s before sending', async location => {
      const sent = []
      const lookup = async host => host === 'internal.test' ? [{ address: '10.0.0.5', family: 4 }] : publicDns()
      const send = async url => { sent.push(url.href); return reply(302, { location }) }
      await expect(safeFetch('https://a.com/', { lookup, send })).rejects.toThrow('blocked')
      expect(sent).toEqual(['https://a.com/'])
    })

  it('hands the checked address to the connection', async () => {
    let target
    await safeFetch('https://a.com/', { lookup: publicDns, send: async (_url, t) => { target = t; return reply(200, html) } })
    expect(target.address).toBe('93.184.216.34')
  })

  it('stops after four redirects', async () => {
    let count = 0
    const send = async () => { count++; return reply(302, { location: '/again' }) }
    await expect(safeFetch('https://a.com/', { lookup: publicDns, send })).rejects.toThrow('too many')
    expect(count).toBe(5)
  })

  it('refuses other content types and caps the body', async () => {
    await expect(safeFetch('https://a.com/', { lookup: publicDns, send: async () => reply(200, { 'content-type': 'image/png' }) })).rejects.toThrow()
    const page = await safeFetch('https://a.com/', { lookup: publicDns, send: async () => reply(200, html, 'x'.repeat(MAX_BYTES + 10)) })
    expect(page.body.length).toBe(MAX_BYTES)
  })
})

describe('parsing', () => {
  it('decodes entities and charsets', () => {
    expect(decodeEntities('A &amp; B &#x2019; &eacute; &#8212; &bogus;')).toBe('A & B ’ é — &bogus;')
    expect(decodeBody(Buffer.from([0x63, 0x61, 0x66, 0xe9]), 'text/html; charset=iso-8859-1')).toBe('café')
    expect(decodeBody(Buffer.from('<meta charset="utf-8">é'), 'text/html; charset=bogus')).toContain('é')
  })

  it('reads meta tags, resolves the image and keeps it http only', () => {
    const page = `<title>Fallback</title><meta content="It's > here" property='og:title'>
      <meta name="description" content="Plain &lt;b&gt;text"><meta property="og:image" content="/a.png">`
    expect(parsePreview(page, 'https://www.a.com/x')).toEqual({
      title: "It's > here", description: 'Plain <b>text', image: 'https://www.a.com/a.png', siteName: 'a.com', url: 'https://www.a.com/x',
    })
    expect(parsePreview('<meta property="og:image" content="javascript:alert(1)">', 'https://a.com/').image).toBe('')
  })

  it('stays quick on a hostile page', () => {
    const start = Date.now()
    parsePreview('<meta "'.repeat(70000) + '<title'.repeat(20000), 'https://a.com/')
    expect(Date.now() - start).toBeLessThan(4000)
  })

  it('uses oEmbed for YouTube', async () => {
    let asked
    const result = await preview(new URL('https://youtu.be/abc'), async url => {
      asked = url
      return { body: Buffer.from(JSON.stringify({ title: 'T', author_name: 'A', thumbnail_url: 'https://i.ytimg.com/x.jpg' })) }
    })
    expect(asked).toContain('youtube.com/oembed')
    expect(result).toMatchObject({ title: 'T', description: 'Video by A', siteName: 'YouTube' })
  })
})

describe('handler', () => {
  const call = async (headers, url = '/api/preview?url=http%3A%2F%2F127.0.0.1%2F') => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(body) { this.body = JSON.parse(body) } }
    await handler({ method: 'GET', url, headers: { host: 'mora.test', ...headers } }, res)
    return res
  }

  it('refuses other origins', async () => {
    expect((await call({ origin: 'https://evil.test' })).statusCode).toBe(403)
    expect((await call({ 'sec-fetch-site': 'cross-site' })).statusCode).toBe(403)
  })

  it('says nothing about why a fetch failed', async () => {
    const res = await call({ 'sec-fetch-site': 'same-origin' })
    expect([res.statusCode, res.body, res.headers['cache-control']]).toEqual([404, { error: 'unavailable' }, 'no-store'])
  })

  it('limits one address', () => {
    const results = Array.from({ length: 31 }, () => rateLimited('1.1.1.1', 1000))
    expect([results[29], results[30], rateLimited('1.1.1.1', 70_000)]).toEqual([false, true, false])
  })
})
