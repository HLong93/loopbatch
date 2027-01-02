// Run after npm run build:production. Inspect unhydrated HTML through the local
// Worker, never follow redirects, submit URLs or send requests to the live site.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parse } from 'parse5'
import sax from 'sax'

const origin = 'https://audiobpmcalculator.com'
const host = new URL(origin).hostname
const blocked = /\b(?:none|noindex)\b/i
const attr = (node, name) => node.attrs.find(a => a.name === name)?.value ?? ''
const clean = text => text.replace(/\s+/g, ' ').trim()

function* elements(node) {
  for (const child of node.childNodes ?? []) {
    if (child.tagName) yield child
    yield* elements(child)
  }
}
function text(node) {
  if (node.nodeName === '#text') return node.value
  if (['script', 'style', 'nav', 'footer', 'header', 'aside', 'noscript', 'svg', 'template'].includes(node.tagName)) return ''
  return (node.childNodes ?? []).map(text).join('')
}
function one(nodes, label) {
  assert(nodes.length === 1, `expected one ${label}, found ${nodes.length}`)
  return nodes[0]
}
function isValidSchemaType(type) {
  if (typeof type === 'string') return type.trim().length > 0
  return Array.isArray(type) && type.length > 0 && type.every(item => typeof item === 'string' && item.trim().length > 0)
}
function validateSchema(value) {
  assert(value != null && (typeof value !== 'string' || value.trim()), 'empty JSON-LD value')
  if (typeof value !== 'object') return
  assert(Object.keys(value).length, 'empty JSON-LD container')
  for (const [key, child] of Object.entries(value)) {
    assert(key.trim() && !/aggregateRating$/i.test(key) && !(key === '@type' && [child].flat().some(t => /AggregateRating$/i.test(t))), 'blank key or unverified rating')
    validateSchema(child)
  }
}

export function inspectPage(html, route) {
  const canonical = origin + route.path
  const nodes = Array.from(elements(parse(html)))
  const tags = tag => nodes.filter(n => n.tagName === tag)
  const head = one(tags('head'), 'head').childNodes.filter(n => n.tagName)
  const meta = name => head.filter(n => n.tagName === 'meta' && attr(n, 'name').toLowerCase() === name)
  const heading = one(tags('h1'), 'H1')
  for (let n = heading; n?.tagName; n = n.parentNode) {
    assert(!n.attrs.some(a => a.name === 'hidden') && !/^true$/i.test(attr(n, 'aria-hidden')) &&
      !/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr(n, 'style')), 'hidden H1')
  }
  const h1 = clean(text(heading)).normalize('NFKC').toLowerCase()
  assert(/[\p{L}\p{N}]/u.test(h1) && !/^(?:game name|placeholder|todo|untitled|coming soon|404|not found)\b|\{.*\}/.test(h1), 'empty or placeholder H1')
  const main = one(tags('main'), 'main')
  assert([...text(main).replace(/\s/g, '')].length >= 100, 'thin main content')
  const title = clean(text(one(head.filter(n => n.tagName === 'title'), 'title')))
  const description = clean(attr(one(meta('description'), 'description'), 'content'))
  assert([...title].length >= 15 && [...title].length <= 65, 'title outside 15–65 characters')
  assert([...description].length >= 50 && [...description].length <= 165, 'description outside 50–165 characters')
  const link = one(tags('link').filter(n => /\bcanonical\b/i.test(attr(n, 'rel'))), 'canonical')
  assert(head.includes(link) && attr(link, 'href') === canonical && !tags('base').length, `expected canonical ${canonical}`)
  const robots = meta('robots').map(n => attr(n, 'content'))
  assert(robots.length && robots.every(value => value.trim() && blocked.test(value) === (route.index === false)), 'wrong robots policy; use build:production')
  if (route.index !== false) {
    for (const bot of [...meta('googlebot'), ...meta('bingbot')]) assert(!blocked.test(attr(bot, 'content')), 'bot-specific noindex')
  }

  const schemas = tags('script').filter(n => /^application\/ld\+json(?:\s*;|$)/i.test(attr(n, 'type').trim()))
  assert(schemas.length, 'missing JSON-LD')
  for (const script of schemas) {
    let data
    try { data = JSON.parse(script.childNodes.map(n => n.value).join('')) } catch { throw Error('invalid JSON-LD syntax') }
    validateSchema(data)
    for (const root of Array.isArray(data) ? data : [data]) {
      assert(root['@context'] === 'https://schema.org', 'missing schema.org JSON-LD context')
      const graph = root['@graph'] ?? [root]
      assert(Array.isArray(graph) && graph.every(n => n && typeof n === 'object' && !Array.isArray(n) && isValidSchemaType(n['@type'])), 'invalid JSON-LD graph or type')
    }
  }
  const links = new Set()
  for (const a of tags('a')) {
    const href = attr(a, 'href')
    if (!href) continue
    const url = new URL(href, canonical)
    if (url.hostname !== host) continue
    assert(url.origin === origin && !url.username && !url.password, 'wrong internal origin')
    if (!url.pathname.startsWith('/api/')) links.add(url.pathname)
  }
  return { h1, links }
}

// The Next export is a single sitemap, not an index. Require exactly one
// absolute canonical loc per URL and compare both directions with the routes.
export function checkSitemap(xml, expected) {
  const parser = sax.parser(true, { strictEntities: true })
  const stack = [], found = new Set()
  let loc, roots = 0
  parser.ondoctype = () => { throw Error('unexpected sitemap doctype') }
  parser.onopentag = ({ name, attributes }) => {
    if (!stack.length) {
      assert(++roots === 1 && name === 'urlset' && attributes.xmlns === 'http://www.sitemaps.org/schemas/sitemap/0.9', 'invalid sitemap root')
    } else if (stack.length === 1) {
      assert(name === 'url', 'expected sitemap url')
      loc = undefined
    } else {
      assert(stack.length === 2 && ['loc', 'lastmod', 'priority', 'changefreq', 'xhtml:link'].includes(name), `unexpected sitemap element ${name}`)
      if (name === 'xhtml:link') {
        assert(attributes.rel === 'alternate' && attributes.hreflang && attributes.href, 'invalid xhtml:link alternate in sitemap')
      }
      if (name === 'loc') {
        assert(loc === undefined, 'multiple loc elements')
        loc = ''
      }
    }
    stack.push(name)
  }
  parser.ontext = parser.oncdata = value => {
    if (stack.at(-1) === 'loc') loc += value
    else if (stack.length < 3) assert(!value.trim(), 'stray sitemap text')
  }
  parser.onclosetag = name => {
    stack.pop()
    if (name !== 'url') return
    assert(loc && expected.has(loc), `unexpected or missing sitemap loc: ${loc}`)
    assert(!found.has(loc), `duplicate sitemap loc: ${loc}`)
    found.add(loc)
  }
  parser.write(xml).close()
  assert(roots && found.size, 'empty sitemap')
  for (const url of expected) assert(found.has(url), `missing sitemap URL: ${url}`)
}

async function run() {
  const { routes, locales = [] } = JSON.parse(readFileSync(new URL('../lib/site-config.json', import.meta.url), 'utf8'))
  const localeRoutes = locales.flatMap(locale =>
    (locale.routes ?? []).map(route => ({
      ...route,
      path: route.path === '/' ? `/${locale.code}/` : `/${locale.code}${route.path}`,
    })),
  )
  const allRoutes = [...routes, ...localeRoutes]
  const paths = new Set([...allRoutes.map(r => r.path), '/embed/bpm-delay/'])
  const primaryIndexed = new Set(routes.filter(r => r.index !== false).map(r => origin + r.path))
  const indexed = new Set(allRoutes.filter(r => r.index !== false).map(r => origin + r.path))
  assert(new Set(allRoutes.map(r => r.path)).size === allRoutes.length, 'duplicate route')
  for (const path of ['/', '/batch/', '/pricing/', '/bpm-key-detector/', '/sample-pack-validator/', '/bpm-to-ms/', '/vs-mixed-in-key/', '/help/', '/for-beatmakers/', '/invoice/', '/methodology/', '/es/', '/de/', '/fr/', '/ja/', '/pt/']) {
    assert(indexed.has(origin + path), `missing required indexable route ${path}`)
  }
  const { unstable_dev } = await import('wrangler')
  const worker = await unstable_dev('worker.mjs', {
    ip: '127.0.0.1', port: 0, local: true, persist: false, logLevel: 'error',
    vars: { NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1' },
    experimental: { disableExperimentalWarning: true, forceLocal: true, watch: false },
  })
  async function get(path, status, mime) {
    const local = `http://127.0.0.1:${worker.port}`
    const url = new URL(path, local)
    assert(url.origin === local && url.pathname === path, `unsafe probe ${path}`)
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000) })
    assert.equal(res.status, status, `${path}: expected ${status}, got ${res.status}`)
    if (mime) assert.equal(res.headers.get('content-type')?.split(';')[0], mime, `${path}: wrong content type`)
    if (indexed.has(origin + path)) assert(!blocked.test(res.headers.get('x-robots-tag') ?? ''), `${path}: X-Robots-Tag noindex`)
    return res
  }
  const plain = async path => (await get(path, 200, 'text/plain')).text()
  try {
    checkSitemap(await (await get('/sitemap.xml', 200, 'application/xml')).text(), indexed)
    const robots = await plain('/robots.txt')
    assert(robots.includes(`Sitemap: ${origin}/sitemap.xml`), 'missing sitemap in robots.txt')
    // All three agents share a single policy in app/robots.ts. A named bot
    // must not lose the API exclusion or inherit an unintended tool block.
    const groups = robots.toLowerCase().split(/\r?\n\s*\r?\n/).map(group => group.split(/\r?\n/))
    for (const bot of ['*', 'oai-searchbot', 'perplexitybot']) {
      const rules = one(groups.filter(lines => lines.includes(`user-agent: ${bot}`)), `${bot} group`)
      assert(rules.includes('allow: /') && rules.includes('disallow: /api/'), `check ${bot} rules`)
      for (const rule of rules.filter(line => line.startsWith('disallow: '))) {
        const pattern = rule.slice('disallow: '.length).split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')
        const disallowed = new RegExp('^' + pattern)
        for (const url of indexed) assert(!disallowed.test(new URL(url).pathname), `${bot} blocked: ${url}`)
      }
    }
    const guide = await get('/llms.txt', 200, 'text/plain')
    assert.match(guide.headers.get('content-type'), /^text\/plain;\s*charset=utf-8$/i)
    const llms = await guide.text()
    assert.equal(llms, readFileSync(new URL('../app/llms.txt/guide.md', import.meta.url), 'utf8'))
    for (const url of primaryIndexed) assert(llms.includes(`](${url})`), `missing llms.txt entry: ${url}`)
    const indexNowKey = '7c9e2a4f8b1d6e30a5c8f2b4d9e17a63'
    assert.equal((await plain(`/${indexNowKey}.txt`)).trim(), indexNowKey, 'invalid IndexNow key file')
    await (await get('/indexnow-key.txt', 404)).body?.cancel()
    for (const [assetPath, mime] of [
      ['/brand/logo.svg', 'image/svg+xml'],
      ['/press/loopbatch-home.png', 'image/png'],
      ['/press/loopbatch-batch.png', 'image/png'],
      ['/press/loopbatch-bpm-to-ms.png', 'image/png'],
    ]) {
      await (await get(assetPath, 200, mime)).body?.cancel()
    }
    for (const suffix of ['', '/', '/nested']) await (await get(`/seo-probe-${crypto.randomUUID()}${suffix}`, 404)).body?.cancel()
    // No payment bindings: the local account route must fail closed, not cache a response.
    for (const [path, status] of [['/api/auth/config', 200], ['/api/pay/account', 503]]) {
      const res = await get(path, status)
      const cache = res.headers.get('cache-control') ?? ''
      assert(/\bno-store\b/i.test(cache) && !/\bpublic\b|(?:s-)?max-age\s*=\s*[1-9]/i.test(cache), `${path}: unsafe cache policy`)
      await res.body?.cancel()
    }
    const headings = new Map()
    const tools = [
      '/audio-file-size-calculator/', '/bpm-delay-chart/', '/note-to-frequency-chart/',
      '/bpm-to-hz-lfo-calculator/', '/tempo-map-calculator/', '/vinyl-pitch-rpm-calculator/',
      '/tap-tempo/', '/dj-transition-planner/', '/sample-pack-naming-validator/',
      '/bpm-to-ms-delay-calculator/', '/camelot-wheel-key-chart/', '/daw-bpm-batch-rename-guide/',
      '/pitch-shift-bpm-calculator/', '/half-time-double-time-bpm/', '/loop-length-samples-calculator/',
    ]
    for (const route of allRoutes) {
      try {
        const html = await (await get(route.path, 200, 'text/html')).text()
        const { h1, links } = inspectPage(html, route)
        if (route.path === '/') {
          for (const url of indexed) assert(links.has(new URL(url).pathname), `missing homepage link to ${url}`)
        }
        if (tools.includes(route.path)) {
          for (const path of tools) if (path !== route.path) assert(links.has(path), `missing related tool ${path}`)
        }
        assert(!headings.has(h1), `repeated H1 from ${headings.get(h1)}`)
        headings.set(h1, route.path)
        for (const path of links) assert(paths.has(path), `unregistered internal link ${path}`)
      } catch (error) { throw Error(`${route.path}: ${error.message}`) }
    }
    console.log(`SEO gate passed: ${allRoutes.length} HTML routes, ${indexed.size} sitemap URLs, llms.txt, robots, IndexNow, 404 and private API probes`)
  } finally {
    await worker.stop()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run()
