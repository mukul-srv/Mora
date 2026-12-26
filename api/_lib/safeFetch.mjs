// Fetching a stranger's URL: every hop is resolved, checked and connected by the checked address.
import dns from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import zlib from 'node:zlib'

export const MAX_BYTES = 512 * 1024
const MAX_REDIRECTS = 4
const TIMEOUT_MS = 6000

const blocked = new net.BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  ['168.63.129.16', 32], // cloud metadata on a public-looking address
]) blocked.addSubnet(address, prefix, 'ipv4')
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) {
  blocked.addSubnet(address, prefix, 'ipv6')
}
// IPv6 is allow-listed: only global unicast, which leaves out loopback, link-local, ULA, multicast, NAT64 and mapped IPv4
const globalV6 = new net.BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')

export function isPublicAddress(address) {
  const family = net.isIP(address)
  if (family === 4) return !blocked.check(address, 'ipv4')
  return family === 6 && !address.includes('%') && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

export function parseTarget(value) {
  let url
  try { url = new URL(value) } catch { return null }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (url.port && url.port !== '80' && url.port !== '443') return null
  return url
}

export async function resolvePublic(url, lookup = dns.lookup) {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = net.isIP(host)
    ? [{ address: host, family: net.isIP(host) }]
    : await lookup(host, { all: true, verbatim: true })
  if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) throw new Error('blocked address')
  return addresses[0]
}

function request(url, { address, family }, signal) {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).request(url, {
      signal,
      agent: false,
      // The socket goes to the address just checked, so a second DNS answer cannot redirect it
      lookup: (_host, options, done) => options.all ? done(null, [{ address, family }]) : done(null, address, family),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; MoraLinkPreview/1.0)',
        accept: 'text/html,application/xhtml+xml,application/json;q=0.9',
        'accept-language': 'en',
        'accept-encoding': 'gzip, br',
      },
    }, resolve)
    req.on('error', reject)
    req.end()
  })
}

async function readCapped(res, signal) {
  const encoding = res.headers['content-encoding']
  let stream = res
  if (encoding === 'gzip') stream = res.pipe(zlib.createGunzip())
  else if (encoding === 'br') stream = res.pipe(zlib.createBrotliDecompress())
  if (stream !== res) res.on('error', error => stream.destroy(error))
  const abort = () => stream.destroy(new Error('timeout'))
  signal.addEventListener('abort', abort, { once: true })
  const chunks = []
  let size = 0
  try {
    for await (const chunk of stream) {
      chunks.push(chunk)
      size += chunk.length
      if (size >= MAX_BYTES) break
    }
  } finally {
    signal.removeEventListener('abort', abort)
  }
  return Buffer.concat(chunks).subarray(0, MAX_BYTES)
}

export async function safeFetch(value, { types = /^(text\/html|application\/xhtml\+xml)\b/i, lookup, send = request } = {}) {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const timedOut = new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true }))
  timedOut.catch(() => {})
  let url = parseTarget(value)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!url) throw new Error('blocked url')
    const target = await Promise.race([resolvePublic(url, lookup), timedOut])
    const res = await send(url, target, signal)
    try {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        url = parseTarget(new URL(res.headers.location, url).href)
        continue
      }
      const contentType = res.headers['content-type'] ?? ''
      if (res.statusCode !== 200 || !types.test(contentType)) throw new Error('no preview')
      return { url: url.href, contentType, body: await readCapped(res, signal) }
    } finally {
      res.destroy()
    }
  }
  throw new Error('too many redirects')
}
