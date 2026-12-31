import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import config from '../lib/site-config.json' with { type: 'json' }
import worker from '../worker.mjs'

const origin = `https://${config.domain}`
const cacheControl = 'public, max-age=0, must-revalidate'
const env = {
  SHIPSITE_ENVIRONMENT: 'production',
  NEXT_PUBLIC_SITE_URL: origin,
  ASSETS: {
    fetch(request) {
      return new Response(request.method === 'HEAD' ? null : 'Guide — 120 BPM', {
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': cacheControl, ETag: '"guide"' },
      })
    },
  },
}

for (const method of ['GET', 'HEAD']) {
  test(`${method} /llms.txt declares UTF-8 when ASSETS supplies bare text/plain`, async () => {
    const response = await worker.fetch(new Request(`${origin}/llms.txt`, { method }), env)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'text/plain; charset=utf-8')
    assert.equal(response.headers.get('Cache-Control'), cacheControl)
    assert.equal(response.headers.get('ETag'), '"guide"')
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'Guide — 120 BPM')
  })
}

test('guide charset override excludes other paths, methods and non-200 responses', async () => {
  for (const [path, method, status] of [
    ['/robots.txt', 'GET', 200], ['/llms.txt', 'POST', 200],
    ['/llms.txt', 'GET', 206], ['/llms.txt', 'HEAD', 304], ['/llms.txt', 'GET', 404],
  ]) {
    const response = await worker.fetch(new Request(origin + path, { method }), {
      ...env,
      ASSETS: { fetch: () => new Response(null, { status, headers: { 'Content-Type': 'text/plain' } }) },
    })
    assert.equal(response.status, status)
    assert.equal(response.headers.get('Content-Type'), 'text/plain')
  }
})

test('AI guide covers each primary page once and cites privacy only as a policy', () => {
  const guide = readFileSync(new URL('../app/llms.txt/guide.md', import.meta.url), 'utf8')
  const links = [...guide.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1])
  const expected = config.routes.filter(r => r.index !== false || r.path === '/privacy/')
  assert.deepEqual(links.sort(), expected.map(r => `https://${config.domain}${r.path}`).sort())
  assert.match(guide, /120 BPM that is 500 ms/)
  assert.match(guide, /three loops per batch with BPM only/)
  assert.match(guide, /50 loops and 64 MB total/)
})
