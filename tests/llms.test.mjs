import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import config from '../lib/site-config.json' with { type: 'json' }

test('AI guide covers each primary page once and cites privacy only as a policy', () => {
  const guide = readFileSync(new URL('../app/llms.txt/guide.md', import.meta.url), 'utf8')
  const links = [...guide.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1])
  const expected = config.routes.filter(r => r.index !== false || r.path === '/privacy/')
  assert.deepEqual(links.sort(), expected.map(r => `https://${config.domain}${r.path}`).sort())
  assert.match(guide, /120 BPM that is 500 ms/)
  assert.match(guide, /three loops per batch with BPM only/)
  assert.match(guide, /50 loops and 64 MB total/)
})
