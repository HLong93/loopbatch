// npm run build:production, then run wrangler dev --local --env preview in another terminal.
// node checks/verify-locales.mjs [local port] — only contact the local Worker, never follow redirects.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const port = Number(process.argv[2] ?? 8787)
const { domain } = JSON.parse(readFileSync('lib/site-config.json', 'utf8'))
const site = `https://${domain}`
const homes = { en: '/', es: '/es/', de: '/de/', fr: '/fr/', ja: '/ja/', pt: '/pt/' }
const producerLocales = new Set(['fr', 'ja', 'pt'])
const fullToolLocales = new Set(['es', 'de'])
const expected = Object.entries({ ...homes, 'x-default': '/' }).map(([lang, path]) => `${lang}:${site}${path}`).sort()

async function get(path, lang = 'en', status = 200) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    headers: { 'Accept-Language': lang }, redirect: 'manual',
  })
  assert.equal(response.status, status, `${path} (${lang}) returned ${response.status}`)
  return response.text()
}

// Inspect the initial HTML, not the DOM after hydration.
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1]
const locations = [...(await get('/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])
for (const [lang, path] of Object.entries({ ...homes, batch: '/batch/', pricing: '/pricing/' })) {
  const home = Object.hasOwn(homes, lang)
  assert.equal(locations.filter(url => url === site + path).length, 1, `sitemap ${path}`)
  // Preview deliberately injects noindex. Check indexability on the unmodified export.
  const exported = readFileSync(`dist${path}index.html`, 'utf8')
  assert.ok(!/<meta\b[^>]*noindex/i.test(exported), `noindex in export: ${path}`)
  if (lang === 'de') {
    assert.doesNotMatch(exported, /fonts\.googleapis\.com|fonts\.gstatic\.com/i, 'external Google Fonts on /de/')
  }
  for (const preference of ['en-US', 'es-ES', 'de-DE', 'fr-FR', 'ja-JP', 'pt-BR']) {
    const html = await get(path, preference)
    assert.equal(attr(html.match(/<html\b[^>]*>/i)?.[0] ?? '', 'lang'), home ? lang : 'en', path)
    assert.equal(html.match(/<h1\b/gi)?.length, 1, path)
    assert.ok(/<meta\b[^>]*noindex/i.test(html), `missing preview noindex: ${path}`)
    const links = html.match(/<link\b[^>]*>/gi) ?? []
    const byRel = rel => links.filter(tag => attr(tag, 'rel') === rel)
    assert.deepEqual(byRel('canonical').map(tag => attr(tag, 'href')), [site + path], path)
    const alternates = byRel('alternate').filter(tag => attr(tag, 'hreflang'))
    assert.deepEqual(alternates.map(tag => `${attr(tag, 'hreflang')}:${attr(tag, 'href')}`).sort(), home ? expected : [], path)
    if (lang === 'en' || fullToolLocales.has(lang)) assert.match(html, /id="tool"/)
    if (producerLocales.has(lang)) {
      const main = html.match(/<main\b[^>]*>(.*?)<\/main>/s)?.[1] ?? ''
      assert.match(main, /href="\/#tool"/)
      assert.match(main, /href="\/batch\/"/)
      assert.equal(main.match(/<li\b/g)?.length, 3, path)
    }
    if (fullToolLocales.has(lang)) {
      const main = html.match(/<main\b[^>]*>(.*?)<\/main>/s)?.[1] ?? ''
      assert.match(main, /href="\/batch\/"/)
    }
  }
  if (home) {
    for (const suffix of ['nonexistent', 'nonexistent/']) {
      assert.match(await get(path + suffix, lang, 404), /<h1\b[^>]*>Page not found<\/h1>/i)
    }
  }
  console.log('OK', path)
}
