// Run after npm run build:production. Inspect the exported bytes, not a hydrated DOM.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const read = path => readFileSync(`dist/${path}`, 'utf8')
const url = 'https://audiobpmcalculator.com/methodology/'
const article = read('methodology/index.html')
assert.equal(article.match(/<h1\b/gi)?.length, 1)
assert.ok(article.includes(`rel="canonical" href="${url}"`))
assert.match(article, /name="robots" content="index, follow"/)
assert.doesNotMatch(article, /name="robots" content="noindex/)
const nodes = [...article.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(([, data]) => JSON.parse(data)['@graph'])
const page = nodes.find(n => n['@type'] === 'AboutPage')
const tech = nodes.find(n => n['@type'] === 'TechArticle')
assert.equal(page.url, url)
assert.equal(tech.url, url)
assert.equal(tech.mainEntityOfPage['@id'], page['@id'])
assert.equal(page.mainEntity['@id'], tech['@id'])
assert.ok(nodes.some(n => n['@type'] === 'Organization' && n['@id'] === tech.author['@id']))
const sitemap = read('sitemap.xml')
assert.ok(sitemap.includes(`<loc>${url}</loc>`))
assert.doesNotMatch(sitemap, /\/embed\//)
assert.match(read('index.html'), /<main\b[^>]*>[\s\S]*href="\/methodology\/"[\s\S]*<\/main>/)
assert.match(read('bpm-to-ms/index.html'), /<main\b[^>]*>[\s\S]*href="\/embed\/bpm-delay\/"[\s\S]*<\/main>/)

const key = '/embed/bpm-delay'
const html = read('embed/bpm-delay/index.html')
const manifest = JSON.parse(read('__shipsite/csp.json'))
assert.match(html, /name="robots" content="noindex, nofollow"/)
assert.match(html, /rel="nofollow noopener noreferrer" target="_blank">audiobpmcalculator\.com<\/a>/)
const links = html.match(/<link\b[^>]*>/gi) ?? []
assert.equal(links.length, 1)
assert.match(links[0], /^<link rel="icon" href="data:image\/svg\+xml,[^"]+">$/)
assert.doesNotMatch(html, /<script[^>]*\bsrc=|<img\b|document\.cookie|localStorage|sessionStorage|sendBeacon|\bfetch\(/i)
for (const [tag, table] of [['script', manifest.routes], ['style', manifest.styles]]) {
  const matches = [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))]
  assert.equal(matches.length, 1)
  const code = matches[0][1]
  assert.deepEqual(table[key], ['sha256-' + createHash('sha256').update(code).digest('base64')])
  if (tag === 'script') assert.ok(gzipSync(code).length <= 12 * 1024)
}
assert.ok(gzipSync(html).length <= 40 * 1024)
console.log(`Production methodology, links, sitemap, widget and CSP verified (${gzipSync(html).length} bytes gzipped).`)
