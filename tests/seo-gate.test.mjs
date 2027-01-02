import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkSitemap, inspectPage } from '../scripts/seo-gate.mjs'

const route = { path: '/batch/', index: true }
const url = 'https://audiobpmcalculator.com/batch/'
const html = `<!doctype html><html><head>
  <title>Batch rename audio files</title>
  <meta name="description" content="Measure the tempo of loops and download renamed files in a ZIP.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${url}">
  <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"}]}</script>
  </head><body><main><h1>Rename <em>loops</em></h1>
  <!-- <h1>Comment</h1> --><script>const example = '<h1>Text</h1>'</script>
  <p>${'A useful description of the tool. '.repeat(5)}</p>
  <a href="/pricing/?test=1#plans">Plans</a></main></body></html>`

test('checks source elements, not script or comment text; honors noindex policy', () => {
  const result = inspectPage(html, route)
  assert.equal(result.h1, 'rename loops')
  assert.deepEqual([...result.links], ['/pricing/'])
  const hidden = html.replace('index, follow', 'noindex, follow')
  assert.throws(() => inspectPage(hidden, route), /robots/)
  assert.doesNotThrow(() => inspectPage(hidden, { ...route, index: false }))
})

for (const [label, from, to, reason] of [
  ['missing H1', /<h1>.*?<\/h1>/, '', /one H1/],
  ['duplicate H1', '<main>', '<main><h1>Extra</h1>', /one H1/],
  ['hidden H1', '<main>', '<main hidden>', /hidden H1/],
  ['placeholder H1', 'Rename <em>loops</em>', 'Game Name', /placeholder H1/],
  ['no title', /<title>.*?<\/title>/, '', /one title/],
  ['short description', /Measure the tempo.*?ZIP\./, 'Too short', /description/],
  ['wrong canonical', url, url.slice(0, -1), /canonical/],
  ['thin main', /<p>.*?<\/p>/, '', /thin main/],
  ['missing JSON-LD', 'application/ld+json', 'text/plain', /missing JSON-LD/],
  ['broken JSON-LD', '"@graph":', '"@graph"', /invalid JSON-LD/],
  ['empty graph', '[{"@type":"WebPage"}]', '[]', /empty JSON-LD/],
  ['unverified rating', 'WebPage', 'AggregateRating', /rating/],
  ['unverified rating in multi-type array', '"WebPage"', '["WebApplication","AggregateRating"]', /rating/],
  ['empty @type array', '"WebPage"', '[]', /empty JSON-LD/],
  ['non-string item in @type array', '"WebPage"', '["WebApplication",123]', /invalid JSON-LD graph or type/],
  ['blank item in @type array', '"WebPage"', '["WebApplication","   "]', /empty JSON-LD/],
]) test(`gate rejects ${label}`, () => {
  assert.throws(() => inspectPage(html.replace(from, to), route), reason)
})

test('gate accepts Schema.org multi-type @type array such as ["WebApplication", "SoftwareApplication"]', () => {
  const multiTypeHtml = html.replace('"WebPage"', '["WebApplication","SoftwareApplication"]')
  const result = inspectPage(multiTypeHtml, route)
  assert.equal(result.h1, 'rename loops')
})

test('sitemap must be well formed and match the indexable route set exactly', () => {
  const wrapper = body => `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${body}</urlset>`
  const loc = `<url><loc>${url}</loc><xhtml:link rel="alternate" hreflang="en" href="${url}"/></url>`
  const expected = new Set([url])
  checkSitemap(wrapper(loc), expected)
  assert.throws(() => checkSitemap(wrapper(loc + loc), expected), /duplicate/)
  assert.throws(() => checkSitemap(wrapper(loc.replace('/batch/', '/privacy/')), expected), /unexpected/)
  assert.throws(() => checkSitemap(wrapper(loc), new Set([url, url + 'more/'])), /missing sitemap URL/)
  assert.throws(() => checkSitemap(wrapper(loc).replace('</loc>', ''), expected))
  assert.throws(() => checkSitemap(wrapper('<url/>'), expected), /missing/)
})
