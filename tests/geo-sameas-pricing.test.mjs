import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const EXPECTED_FOUNDER_SAME_AS = [
  'https://www.youtube.com/@jamiehubuilds',
  'https://bsky.app/profile/jamiehubuilds.bsky.social',
  'https://x.com/jamiehubuilds',
  'https://dev.to/jamiehubuilds',
  'https://www.pinterest.com/jamiehubuilds/',
  'https://github.com/HLong93',
]

const EXPECTED_ORG_SAME_AS = [
  ...EXPECTED_FOUNDER_SAME_AS,
  'https://hlongstudio.hashnode.dev/',
]

test('PageRenderer defines unified Organization + Person sameAs entity chain without forbidden terms', () => {
  const src = readFileSync(new URL('../components/PageRenderer.tsx', import.meta.url), 'utf8')
  for (const url of EXPECTED_ORG_SAME_AS) {
    assert.ok(src.includes(`"${url}"`), `missing sameAs URL in PageRenderer.tsx: ${url}`)
  }
  assert.match(src, /"@type":\s*"Organization"/)
  assert.match(src, /"@type":\s*"Person"/)
  assert.match(src, /name:\s*"Jamie Hu"/)
  assert.match(src, /alternateName:\s*"@jamiehubuilds"/)
  assert.match(src, /name:\s*"HLong Studio"/)
  assert.match(src, /"@id":\s*`\$\{homeUrl\}#founder`/)
  assert.match(src, /"@id":\s*`\$\{homeUrl\}#organization`/)
  assert.doesNotMatch(src, /hlongwebstudio/i)
  assert.doesNotMatch(src, /AggregateRating/i)
  assert.doesNotMatch(src, /\$\s*12(?:\.00)?\b/)
})

test('public/pricing.md exists with verified pricing truth and zero legacy $12', () => {
  const path = new URL('../public/pricing.md', import.meta.url)
  assert.ok(existsSync(path), 'public/pricing.md missing')
  const md = readFileSync(path, 'utf8')
  assert.ok(Buffer.byteLength(md, 'utf8') >= 300, 'pricing.md too short')
  assert.ok(md.includes('$4.99 USD one-time'), 'missing $4.99 USD one-time')
  assert.ok(md.includes('3 loops/batch'), 'missing 3 loops/batch free limit')
  assert.ok(md.includes('50 loops'), 'missing 50 loops pro limit')
  assert.ok(md.includes('mapping.csv'), 'missing mapping.csv manifest mention')
  assert.doesNotMatch(md, /\$\s*12(?:\.00)?\b/)
  assert.doesNotMatch(md, /hlongwebstudio/i)
})

test('public/_headers serves /pricing.md as UTF-8 markdown', () => {
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
  assert.match(headers, /^\/pricing\.md\r?\n\s+Content-Type:\s*text\/markdown;\s*charset=utf-8/m)
})
