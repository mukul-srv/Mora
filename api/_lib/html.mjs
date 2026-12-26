// Latin-1 entity names in code point order from U+00A0
const LATIN1 = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', bull: '•', trade: '™', euro: '€',
  ...Object.fromEntries(LATIN1.split(' ').map((name, i) => [name, String.fromCharCode(160 + i)])),
}

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,7});/gi, (match, code) => {
    if (code[0] !== '#') return NAMED[code] ?? match
    const n = /x/i.test(code[1]) ? parseInt(code.slice(2), 16) : Number(code.slice(1))
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match
  })
}

export function decodeBody(body, contentType = '') {
  const label = /charset=["']?([\w-]+)/i.exec(contentType)?.[1]
    ?? /<meta[^>]{0,500}?charset=["']?\s{0,5}([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1]
  try {
    return new TextDecoder(label ?? 'utf-8').decode(body)
  } catch {
    return new TextDecoder().decode(body)
  }
}

export function plain(value, max) {
  if (typeof value !== 'string') return ''
  // eslint-disable-next-line no-control-regex -- control characters are what is removed
  return value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, max)
}

export function imageUrl(value, base) {
  if (!value || typeof value !== 'string') return ''
  try {
    const url = new URL(value.trim(), base)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.href.length <= 2048 ? url.href : ''
  } catch {
    return ''
  }
}

// Quantifiers are bounded: a hostile page must not make these backtrack for long
export function parsePreview(html, url) {
  const meta = {}
  for (const [, attrs] of html.matchAll(/<meta\b((?:[^>"']|"[^"]{0,4000}"|'[^']{0,4000}'){0,50}?)>/gi)) {
    const found = {}
    for (const [, name, a, b, c] of attrs.matchAll(/([\w:-]{1,40})\s{0,5}=\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
      found[name.toLowerCase()] = a ?? b ?? c
    }
    const key = (found.property ?? found.name ?? found.itemprop)?.toLowerCase()
    if (key && found.content) meta[key] ??= decodeEntities(found.content)
  }
  const pageTitle = /<title\b[^>]{0,500}>([^<]{0,1000})<\/title>/i.exec(html)?.[1]
  const host = new URL(url).hostname.replace(/^www\./, '')
  return {
    title: plain(meta['og:title'] || meta['twitter:title'] || decodeEntities(pageTitle ?? ''), 300),
    description: plain(meta['og:description'] || meta['twitter:description'] || meta.description, 600),
    image: imageUrl(meta['og:image'] || meta['og:image:url'] || meta['twitter:image'] || meta['twitter:image:src'], url),
    siteName: plain(meta['og:site_name'], 100) || host,
    url,
  }
}
