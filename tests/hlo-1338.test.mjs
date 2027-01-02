// node --experimental-strip-types --test tests/hlo-1338.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import offlineContent from '../content/batch-bpm-analyzer-offline.json' with { type: 'json' }
import homeContent from '../content/home.json' with { type: 'json' }
import batchContent from '../content/batch.json' with { type: 'json' }
import {
  ARCHITECTURE_COMPARISON_ROWS,
  DJ_PRESETS,
  DJ_TAGGING_EDGE_CASES,
  PRIVACY_AUDIT_STEPS,
  buildCratePreview,
  buildMappingCsvPreview,
  formatTaggedFilename,
} from '../lib/offline-batch-tagger.ts'

const require = createRequire(import.meta.url)
const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function resolveTsFile(basePath) {
  for (const candidate of [
    basePath,
    `${basePath}.tsx`,
    `${basePath}.ts`,
    `${basePath}.mjs`,
    `${basePath}.js`,
    `${basePath}.json`,
  ]) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

function createTsxLoader(stubs = {}) {
  const cache = new Map()
  function load(filePath) {
    const absPath = path.resolve(filePath)
    if (cache.has(absPath)) return cache.get(absPath).exports
    if (absPath.endsWith('.json')) {
      const json = JSON.parse(readFileSync(absPath, 'utf8'))
      const mod = { exports: Object.assign({ default: json }, json) }
      cache.set(absPath, mod)
      return mod.exports
    }
    const source = readFileSync(absPath, 'utf8')
    const { outputText } = ts.transpileModule(source, {
      fileName: path.basename(absPath),
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    })
    const mod = { exports: {} }
    cache.set(absPath, mod)
    const dir = path.dirname(absPath)
    const localRequire = (specifier) => {
      if (specifier.endsWith('.css')) return {}
      if (Object.hasOwn(stubs, specifier)) return stubs[specifier]
      if (specifier.startsWith('@/')) {
        const resolved = resolveTsFile(path.join(repoRoot, specifier.slice(2)))
        if (resolved) return load(resolved)
      }
      if (specifier.startsWith('.')) {
        const resolved = resolveTsFile(path.resolve(dir, specifier))
        if (resolved) return load(resolved)
      }
      return require(specifier)
    }
    const fn = new vm.Script(
      `(function (exports, require, module) {\n${outputText}\n})`,
      { filename: absPath },
    ).runInThisContext()
    fn(mod.exports, localRequire, mod)
    return mod.exports
  }
  return load
}

test('HLO-1338 #1: /batch-bpm-analyzer-offline/ route, SEO metadata, JSON-LD, llms.txt & internal links', () => {
  const routePath = '/batch-bpm-analyzer-offline/'
  const matches = siteConfig.routes.filter((r) => r.path === routePath)
  assert.equal(matches.length, 1)
  const route = matches[0]
  assert.equal(route.canonical, routePath)
  assert.equal(route.index, true)
  assert.equal(route.contentKey, 'batch-bpm-analyzer-offline')
  assert.equal(route.title, offlineContent.title)
  assert.equal(route.description, offlineContent.description)
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title len ${[...route.title].length}`)
  assert.ok(
    [...route.description].length >= 50 && [...route.description].length <= 165,
    `desc len ${[...route.description].length}`,
  )
  assert.notEqual(offlineContent.h1.trim().toLowerCase(), homeContent.h1.trim().toLowerCase())
  assert.notEqual(offlineContent.h1.trim().toLowerCase(), batchContent.h1.trim().toLowerCase())
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === routePath)))

  // JSON-LD structure (no AggregateRating)
  const graph = offlineContent.schema['@graph']
  assert.ok(Array.isArray(graph))
  const appNode = graph.find((n) => n['@type'] === 'SoftwareApplication')
  const crumbNode = graph.find((n) => n['@type'] === 'BreadcrumbList')
  assert.ok(appNode, 'missing SoftwareApplication schema')
  assert.ok(crumbNode, 'missing BreadcrumbList schema')
  assert.equal(appNode.url, 'https://audiobpmcalculator.com/batch-bpm-analyzer-offline/')
  assert.equal(appNode.description, route.description)
  assert.equal(/AggregateRating/i.test(JSON.stringify(offlineContent)), false)
  assert.ok(Array.isArray(offlineContent.faq) && offlineContent.faq.length >= 5)

  // Wiring checks
  const registrySrc = read('../components/native/registry.tsx')
  assert.match(registrySrc, /"\/batch-bpm-analyzer-offline\/":\s*OfflineBatchBpmPage/)
  const llmsSrc = read('../app/llms.txt/guide.md')
  assert.ok(llmsSrc.includes('](https://audiobpmcalculator.com/batch-bpm-analyzer-offline/)'))
  const calcSrc = read('../components/native/CalculatorPage.tsx')
  assert.ok(calcSrc.includes("'/batch-bpm-analyzer-offline/'"))
  const homeSrc = read('../components/native/HomePage.tsx')
  assert.ok(homeSrc.includes('/batch-bpm-analyzer-offline/'))
  const batchSrc = read('../components/native/BatchPage.tsx')
  assert.ok(batchSrc.includes('/batch-bpm-analyzer-offline/'))
  const privacySrc = read('../components/site/PrivacyChoices.tsx')
  assert.ok(privacySrc.includes("'/batch-bpm-analyzer-offline/'"))
})

test('HLO-1338 #2: deterministic DJ crate filename formatter, case-collision protection & safe mapping.csv', () => {
  assert.equal(DJ_PRESETS.length, 4)
  assert.equal(PRIVACY_AUDIT_STEPS.length, 3)
  assert.equal(ARCHITECTURE_COMPARISON_ROWS.length, 4)
  assert.equal(DJ_TAGGING_EDGE_CASES.length, 5)

  assert.equal(
    formatTaggedFilename('Promo_Acid_Tool_v3.wav', 128, 'prefix'),
    '128BPM_Promo_Acid_Tool_v3.wav',
  )
  assert.equal(
    formatTaggedFilename('Promo_Acid_Tool_v3.wav', 128, 'prefix', { camelot: '8A', musicalKey: 'Am' }),
    '128BPM_8A_Am_Promo_Acid_Tool_v3.wav',
  )
  assert.equal(
    formatTaggedFilename('LateNight_Perc_Loop.mp3', 124, 'suffix', { camelot: '11A', musicalKey: 'F#m' }),
    'LateNight_Perc_Loop_124BPM_11A_F#m.mp3',
  )
  assert.equal(
    formatTaggedFilename('Sub_Break_Take2.wav', 140, 'bracket', { camelot: '4A', musicalKey: 'Fm' }),
    '[140 4A] Sub_Break_Take2_Fm.wav',
  )

  const rows = buildCratePreview('prefix')
  assert.equal(rows.length, 4)
  assert.equal(rows[0].includedInFreeBatch, true)
  assert.equal(rows[2].includedInFreeBatch, true)
  assert.equal(rows[3].includedInFreeBatch, false, '4th track must clearly show Pro upgrade threshold')
  assert.match(rows[3].freeFilename, /_2\.wav$/, 'case-insensitive duplicate must append _2')
  assert.match(rows[3].proFilename, /_2\.wav$/, 'Pro duplicate must also append _2')

  const csv = buildMappingCsvPreview(rows)
  const lines = csv.split('\n')
  assert.equal(lines[0], 'original_filename,exported_filename,bpm,key,camelot')
  assert.equal(lines.length, 5)
  assert.match(lines[1], /"Promo_Acid_Tool_v3\.wav","128BPM_8A_Am_Promo_Acid_Tool_v3\.wav","128","Am","8A"/)
})

test('HLO-1338 #3: SSR render includes Zero-Upload telemetry, BatchTool, DJ workbench, DevTools proof & $4.99 Pro bridge', () => {
  const load = createTsxLoader({
    './BatchTool': { __esModule: true, default: () => React.createElement('div', { 'data-mock-batch': '1' }, 'BatchTool') },
    './OwnerTesting': { __esModule: true, default: () => null },
  })
  const Page = load(path.join(repoRoot, 'components/native/OfflineBatchBpmPage.tsx')).default
  const route = siteConfig.routes.find((r) => r.path === '/batch-bpm-analyzer-offline/')
  const html = renderToStaticMarkup(
    React.createElement(Page, { config: siteConfig, content: offlineContent, route }),
  )

  assert.match(html, /LOCAL DSP \/\/ 0 BYTES UPLOADED/)
  assert.match(html, /Offline Batch BPM Analyzer &amp; DJ File Tagger/)
  assert.match(html, /data-mock-batch="1"/)
  assert.match(html, /data-testid="dj-crate-workbench"/)
  assert.match(html, /Rekordbox \/ CDJ USB/)
  assert.match(html, /Serato DJ Pro/)
  assert.match(html, /mapping\.csv/)
  assert.match(html, /\$4\.99/)
  assert.match(html, /href="\/batch\/#pro"/)
  assert.match(html, /50 loops/)
  assert.equal(/\$\s*12(?:\.00)?\b/.test(html), false, 'rendered HTML must never contain $12')
})

test('HLO-1338 #4: pricing redline (zero $12) & anti-AI-cliche guard across all touched files', () => {
  const bannedAiRe =
    /\b(?:delve|revolutionize|unlock the power|game[- ]changer|seamless(?:ly)?|elevate|supercharge|streamline|effortless(?:ly)?|unleash)\b/i
  const files = [
    '../lib/offline-batch-tagger.ts',
    '../components/native/DjCrateTagWorkbench.tsx',
    '../components/native/OfflineBatchBpmPage.tsx',
    '../components/native/OfflineBatchBpmPage.module.css',
    '../content/batch-bpm-analyzer-offline.json',
    '../app/llms.txt/guide.md',
  ]
  for (const rel of files) {
    const text = read(rel)
    assert.equal(/\$\s*12(?:\.00)?\b/.test(text), false, `${rel} must never contain $12`)
    assert.equal(bannedAiRe.test(text), false, `${rel} contains banned AI cliché wording`)
  }
})
