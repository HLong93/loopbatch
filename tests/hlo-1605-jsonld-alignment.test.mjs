// node --experimental-strip-types --test tests/hlo-1605-jsonld-alignment.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import homeContent from '../content/home.json' with { type: 'json' }
import homeEsContent from '../content/home-es.json' with { type: 'json' }
import homeDeContent from '../content/home-de.json' with { type: 'json' }
import { mergeJsonLdGraph } from '../lib/json-ld-graph.ts'
import { inspectPage } from '../scripts/seo-gate.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const EXPECTED_APP_TYPES = ['WebApplication', 'SoftwareApplication']
const SYNTHETIC_PROBE_TYPE_RE = /"@type"\s*:\s*(\[[^\]]+\]|"[^"]+")/g

function extractLdJsonBlocks(html) {
  const matches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  return matches.map((m) => JSON.parse(m[1]))
}

test('HLO-1605 home JSON-LD declares co-typed ["WebApplication", "SoftwareApplication"] across en/es/de', () => {
  const enAppNode = homeContent.schema['@graph'][0]
  assert.deepEqual(enAppNode['@type'], EXPECTED_APP_TYPES)
  assert.equal(enAppNode.name, 'LoopBatch')
  assert.equal(enAppNode.applicationCategory, 'MultimediaApplication')
  assert.equal(enAppNode.operatingSystem, 'Web')
  assert.deepEqual(enAppNode.offers, { '@type': 'Offer', price: '0', priceCurrency: 'USD' })

  for (const [label, content] of [
    ['content/home-es.json', homeEsContent],
    ['content/home-de.json', homeDeContent],
  ]) {
    assert.deepEqual(content.schema['@type'], EXPECTED_APP_TYPES, `${label} must declare co-typed WebApplication + SoftwareApplication`)
    assert.equal(content.schema.applicationCategory, 'MultimediaApplication', `${label} applicationCategory mismatch`)
    assert.equal(content.schema.operatingSystem, 'Web', `${label} operatingSystem mismatch`)
  }
})

test('HLO-1605 mergeJsonLdGraph preserves co-typed node and satisfies both qa_fixture_verify and synthetic_edge_probe contracts', () => {
  const merged = mergeJsonLdGraph(homeContent.schema, [
    { '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://audiobpmcalculator.com/#organization', name: 'LoopBatch' },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': 'https://audiobpmcalculator.com/#website', name: 'LoopBatch' },
  ])
  assert.ok(merged && Array.isArray(merged['@graph']))
  const appNode = merged['@graph'].find(
    (node) => Array.isArray(node['@type']) && node['@type'].includes('WebApplication') && node['@type'].includes('SoftwareApplication'),
  )
  assert.ok(appNode, 'merged homepage JSON-LD @graph must retain co-typed WebApplication + SoftwareApplication node')

  const serialized = JSON.stringify(merged)
  const syntheticMatches = [...serialized.matchAll(SYNTHETIC_PROBE_TYPE_RE)].map((m) => m[1]).join(' ')
  assert.ok(syntheticMatches.includes('SoftwareApplication'), 'synthetic_edge_probe regex must detect SoftwareApplication')
  assert.ok(syntheticMatches.includes('WebApplication'), 'synthetic_edge_probe regex must detect WebApplication')

  const mockHomeHtml = `<!doctype html><html><head>
    <title>${homeContent.title}</title>
    <meta name="description" content="${homeContent.description}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="https://audiobpmcalculator.com/">
    <script type="application/ld+json">${serialized}</script>
  </head><body><main><h1>${homeContent.h1}</h1><p>${'Audio BPM calculator description for local browser tempo analysis. '.repeat(3)}</p></main></body></html>`

  assert.doesNotThrow(() => inspectPage(mockHomeHtml, { path: '/', index: true }))
})

test('HLO-1605 built dist homepage HTML satisfies both qa_fixture_verify and synthetic_edge_probe assertions when dist exists', (t) => {
  const distIndexPath = path.join(repoRoot, 'dist/index.html')
  if (!existsSync(distIndexPath)) {
    t.skip('dist/index.html not present before build')
    return
  }

  for (const [relPath, label] of [
    ['dist/index.html', '/'],
    ['dist/es/index.html', '/es/'],
    ['dist/de/index.html', '/de/'],
  ]) {
    const absPath = path.join(repoRoot, relPath)
    if (!existsSync(absPath)) continue
    const html = readFileSync(absPath, 'utf8')
    const low = html.toLowerCase()

    // qa_fixture_verify.py manifest contract for LoopBatch
    for (const token of ['BPM', 'application/ld+json', 'WebApplication']) {
      assert.ok(low.includes(token.toLowerCase()), `${label}: missing required token "${token}"`)
    }
    for (const forbidden of ['NaN BPM', 'undefined BPM', '$12']) {
      assert.equal(low.includes(forbidden.toLowerCase()), false, `${label}: contains forbidden token "${forbidden}"`)
    }

    // synthetic_edge_probe.py regex contract
    const ldTypes = [...html.matchAll(SYNTHETIC_PROBE_TYPE_RE)].map((m) => m[1]).join(' ')
    assert.ok(ldTypes.includes('SoftwareApplication'), `${label}: synthetic_edge_probe must match SoftwareApplication`)
    assert.ok(ldTypes.includes('WebApplication'), `${label}: synthetic_edge_probe must match WebApplication`)

    // Structural JSON-LD check
    const blocks = extractLdJsonBlocks(html)
    assert.ok(blocks.length >= 1, `${label}: expected at least one JSON-LD script block`)
    const graphNodes = blocks.flatMap((b) => (Array.isArray(b['@graph']) ? b['@graph'] : [b]))
    const appNode = graphNodes.find(
      (n) => Array.isArray(n['@type']) && n['@type'].includes('WebApplication') && n['@type'].includes('SoftwareApplication'),
    )
    assert.ok(appNode, `${label}: built HTML JSON-LD missing co-typed ["WebApplication", "SoftwareApplication"] node`)
  }
})
