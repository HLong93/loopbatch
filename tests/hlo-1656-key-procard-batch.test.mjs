// node --experimental-strip-types --test tests/hlo-1656-key-procard-batch.test.mjs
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
import keyContent from '../content/bpm-key-detector.json' with { type: 'json' }
import batchContent from '../content/batch.json' with { type: 'json' }
import homeContent from '../content/home.json' with { type: 'json' }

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
        if (resolved) {
          const relKey = `@/${path.relative(repoRoot, resolved).replace(/\\/g, '/').replace(/\.(?:tsx?|mjs|js)$/, '')}`
          if (Object.hasOwn(stubs, relKey)) return stubs[relKey]
          return load(resolved)
        }
      }
      if (specifier.startsWith('.')) {
        const resolved = resolveTsFile(path.resolve(dir, specifier))
        if (resolved) {
          const relKey = path.relative(repoRoot, resolved).replace(/\\/g, '/').replace(/\.(?:tsx?|mjs|js)$/, '')
          if (Object.hasOwn(stubs, relKey)) return stubs[relKey]
          return load(resolved)
        }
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

function loadComponents() {
  const noop = () => null
  const load = createTsxLoader({
    'components/site/SiteChrome': {
      SiteHeader: () => React.createElement('header', null),
      SiteFooter: () => React.createElement('footer', null),
    },
    'components/native/CalculatorPage': { CalculatorLinks: noop },
    'components/native/KeyBpmDetector': {
      __esModule: true,
      default: () => React.createElement('div', { 'data-testid': 'key-bpm-detector-stub' }),
    },
    'components/native/AiDjSetFlowPanel': {
      __esModule: true,
      default: () => React.createElement('div', { 'data-testid': 'ai-set-flow-stub' }),
    },
    'components/PageIndex': { PageIndex: noop },
    'components/ShipsitePlanAction': {
      ShipsitePlanAction: ({ children }) => React.createElement(React.Fragment, null, children),
    },
    'components/SiteEvents': { SiteEvents: noop },
  })
  return {
    KeyBpmDetectorPage: load(path.join(repoRoot, 'components/native/KeyBpmDetectorPage.tsx')).default,
    ProCard: load(path.join(repoRoot, 'components/native/ProCard.tsx')).default,
  }
}

test('HLO-1656 /bpm-key-detector/ and /batch/ Titles (55/53), Descriptions (150/147), H1s (49/39), and verbatim site-config sync', () => {
  const expectedKeyTitle = 'Free BPM & Key Detector: Camelot, No Upload | LoopBatch'
  const expectedKeyDesc =
    'Find BPM, musical key, and Camelot codes for WAV, MP3, or M4A audio locally with zero uploads. Hear chords free, or batch-tag 50 loops for $4.99 once.'
  const expectedKeyH1 = 'Detect BPM, Musical Key, and Camelot Code Locally'

  const expectedBatchTitle = 'Batch Rename Audio by BPM & Key: Free ZIP | LoopBatch'
  const expectedBatchDesc =
    'Detect BPM and rename 3 WAV, MP3, or M4A loops free locally with zero uploads. Unlock 50-loop Key and Camelot ZIPs plus mapping.csv for $4.99 once.'
  const expectedBatchH1 = 'Batch Rename Audio Loops by BPM and Key'

  assert.equal([...expectedKeyTitle].length, 55)
  assert.equal([...expectedKeyDesc].length, 150)
  assert.equal([...expectedKeyH1].length, 49)
  assert.equal([...expectedBatchTitle].length, 53)
  assert.equal([...expectedBatchDesc].length, 147)
  assert.equal([...expectedBatchH1].length, 39)

  // content/bpm-key-detector.json
  assert.equal(keyContent.title, expectedKeyTitle)
  assert.equal(keyContent.description, expectedKeyDesc)
  assert.equal(keyContent.h1, expectedKeyH1)
  assert.equal(
    keyContent.heroText,
    'Drop a WAV, MP3, or M4A file to read tempo, key, and Camelot code in your browser. Check the key by ear with the built-in chord synth, then download a renamed copy free. Nothing uploads.',
  )
  assert.deepEqual(
    keyContent.sections.map((s) => s.id),
    ['outcomes', 'guide', 'batch-pack'],
  )
  assert.equal(keyContent.sections[0].items.length, 3)
  assert.equal(keyContent.faq.length, 5)
  assert.equal(keyContent.schema['@graph'][0].description, expectedKeyDesc)
  const faqSchema = keyContent.schema['@graph'][1]
  assert.equal(faqSchema['@type'], 'FAQPage')
  assert.equal(faqSchema.mainEntity.length, 5)
  keyContent.faq.forEach((item, idx) => {
    assert.equal(faqSchema.mainEntity[idx].name, item.question, `FAQ #${idx + 1} question mismatch`)
    assert.equal(faqSchema.mainEntity[idx].acceptedAnswer.text, item.answer, `FAQ #${idx + 1} answer mismatch`)
  })

  // content/batch.json
  assert.equal(batchContent.title, expectedBatchTitle)
  assert.equal(batchContent.description, expectedBatchDesc)
  assert.equal(batchContent.h1, expectedBatchH1)
  assert.equal(batchContent.schema.description, expectedBatchDesc)
  assert.deepEqual(batchContent.ctas[0], { label: 'Check one file', href: '/', primary: true })
  assert.equal(batchContent.sections[0].id, 'batch-review')
  assert.equal(batchContent.sections[0].steps.length, 3)
  assert.equal(batchContent.sections[4].id, 'export-manifest')
  assert.equal(batchContent.sections[4].title, 'Free 3-loop batches vs. 50-loop Pro')
  assert.match(batchContent.faq[3].answer, /\$4\.99 once with no subscription/)

  // lib/site-config.json verbatim sync
  const keyRoute = siteConfig.routes.find((r) => r.path === '/bpm-key-detector/')
  const batchRoute = siteConfig.routes.find((r) => r.path === '/batch/')
  const homeRoute = siteConfig.routes.find((r) => r.path === '/')
  assert.ok(keyRoute && batchRoute && homeRoute)

  assert.equal(keyRoute.title, expectedKeyTitle)
  assert.equal(keyRoute.description, expectedKeyDesc)
  assert.equal(keyRoute.lastModified, '2027-01-03')

  assert.equal(batchRoute.title, expectedBatchTitle)
  assert.equal(batchRoute.description, expectedBatchDesc)
  assert.equal(batchRoute.lastModified, '2027-01-03')

  // Homepage route title/description aligned with content/home.json (JSON-LD untouched)
  assert.equal(homeRoute.title, homeContent.title)
  assert.equal(homeRoute.description, homeContent.description)
  assert.deepEqual(homeContent.schema['@graph'][0]['@type'], ['WebApplication', 'SoftwareApplication'])
})

test('HLO-1656 zero $12, zero AI BPM key finder stuffing, zero em/en-dash, zero banned AI clichés across modified files', () => {
  const bannedAiRe = /\b(?:delve|revolutionize|unlock the power|game[- ]changer|seamless(?:ly)?|elevate|supercharge|streamline|effortless(?:ly)?|unleash)\b/i
  const files = [
    '../content/bpm-key-detector.json',
    '../components/native/KeyBpmDetectorPage.tsx',
    '../components/native/ProCard.tsx',
    '../content/batch.json',
  ]
  for (const rel of files) {
    const src = read(rel)
    assert.equal(/\$\s*12(?:\.00)?\b/.test(src), false, `${rel} must never contain $12`)
    assert.equal(/AI BPM key finder|AI song key and BPM finder/i.test(src), false, `${rel} must not contain AI key finder keyword stuffing`)
    assert.equal(/[\u2013\u2014]/.test(src), false, `${rel} must not contain em/en-dash characters`)
    assert.equal(bannedAiRe.test(src), false, `${rel} contains banned AI cliché wording`)
  }
})

test('HLO-1656 KeyBpmDetectorPage SSR renders intro below tool, preserves anchors/links, removes AI stuffing, and renders batch-pack CTAs', () => {
  const { KeyBpmDetectorPage } = loadComponents()
  const keyRoute = siteConfig.routes.find((r) => r.path === '/bpm-key-detector/')
  const html = renderToStaticMarkup(
    React.createElement(KeyBpmDetectorPage, { content: keyContent, route: keyRoute, config: siteConfig }),
  )

  assert.match(html, /<h1[^>]*>Detect BPM, Musical Key, and Camelot Code Locally<\/h1>/)
  // HeroTool purity: intro renders AFTER ss-hero-tool inside ss-hero-intro
  const toolIdx = html.indexOf('class="ss-hero-tool"')
  const introIdx = html.indexOf('class="ss-hero-intro"')
  assert.ok(toolIdx > 0 && introIdx > toolIdx, 'ss-hero-intro must render strictly after ss-hero-tool')
  assert.ok(html.includes('Check the key by ear with the built-in chord synth, then download a renamed copy free. Nothing uploads.'))

  // Preserved anchors & internal links
  assert.match(html, /id="ai-set-flow"/)
  assert.match(html, /id="set-flow"/)
  assert.match(html, /href="\/vs-tunebat\/"/)
  assert.match(html, /href="\/loop-length-calculator\/#four-bar-example"/)

  // Outcomes 3 points, lossless Download note, and batch-pack 3-button cluster + Copy markdown link
  assert.ok(html.includes('Check tempo and key by ear before a bad tag hits your DAW'))
  assert.ok(html.includes('Verify key with built-in chords and scale playback'))
  assert.ok(html.includes('Fix half-time BPM and download a renamed copy'))
  assert.ok(html.includes('Zero uploads now, 50-loop packs for $4.99 once'))
  assert.ok(html.includes('Click Copy filename to grab the text, or click Download to save a byte-identical copy under the new name.'))
  assert.match(html, /<section id="batch-pack"[\s\S]*?<a href="\/batch\/">Batch Rename<\/a>/)
  assert.match(html, /<div class="ss-cluster"[^>]*><a class="ss-primary"[^>]*href="\/batch\/#pro">Batch 50 loops · \$4\.99 once<\/a><a class="ss-secondary" href="\/batch\/">Try 3 loops free in Batch Rename<\/a><a class="ss-secondary" href="\/pricing\/">Compare Free vs Pro<\/a><\/div>/)

  // Zero AI stuffing & zero $12
  assert.equal(/AI BPM key finder|AI song key and BPM finder/i.test(html), false)
  assert.equal(/\$\s*12(?:\.00)?\b/.test(html), false)
})

test('HLO-1656 ProCard renders all 4 contextual states and preserves paywall/CTA attributes and .bp-procard* classes', () => {
  const { ProCard } = loadComponents()
  const cases = [
    {
      props: { moment: 'result', variant: 'key_detector_result' },
      body: 'One loop tagged free. Have 20 to 50 more in that folder? Batch-tag BPM, Key, and Camelot locally into one collision-safe ZIP plus mapping.csv. Pay once, zero uploads.',
      cta: 'Batch 50 loops · $4.99 once',
      href: '/batch/#pro',
      expectedVariant: 'key_detector_result',
    },
    {
      props: { moment: 'result' },
      body: 'One loop checked free. Renaming a full sample pack? Batch up to 50 loops locally with BPM, Key, Camelot tags, collision-safe ZIP, and mapping.csv. No subscription.',
      cta: 'Batch 50 loops · $4.99 once',
      href: '/batch/#pro',
      expectedVariant: 'default',
    },
    {
      props: { moment: 'limit', variant: 'default' },
      body: 'Free batches stop at 3 loops with BPM tags only. Step up to 50 loops and 64 MB per batch with editable Key and Camelot tags, custom templates, and mapping.csv. Pay once, no subscription.',
      cta: 'See 50-loop Pro · $4.99 once',
      href: '/pricing/',
      expectedVariant: 'default',
    },
    {
      props: { moment: 'export', variant: 'default' },
      body: 'Free ZIP downloaded. Ready to tag 50 loops at once with editable Key, Camelot codes, and mapping.csv? Pay $4.99 once, browser-local, no subscription.',
      cta: 'See 50-loop Pro · $4.99 once',
      href: '/pricing/',
      expectedVariant: 'default',
    },
  ]

  for (const tc of cases) {
    const html = renderToStaticMarkup(React.createElement(ProCard, tc.props))
    assert.match(html, /<aside class="bp-procard" data-shipsite-paywall=""/)
    assert.match(html, new RegExp(`data-shipsite-moment="${tc.props.moment}"`))
    assert.match(html, /data-shipsite-offer="pro"/)
    assert.match(html, new RegExp(`data-shipsite-variant="${tc.expectedVariant}"`))
    assert.match(html, /<div class="bp-procard-copy">/)
    assert.match(html, /<div class="bp-procard-head"><strong>LoopBatch Pro<\/strong><span class="bp-procard-price">\$4\.99 once<\/span><\/div>/)
    assert.ok(html.includes(tc.body), `missing expected body for ${tc.props.moment}/${tc.expectedVariant}`)
    assert.match(
      html,
      new RegExp(`<a class="ss-secondary" href="${tc.href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" data-shipsite-cta=""[^>]*data-product="pro">${tc.cta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</a>`),
    )
    assert.equal(/\$\s*12(?:\.00)?\b/.test(html), false)
  }
})

test('HLO-1656 built dist HTML for /bpm-key-detector/ and /batch/ matches frozen SERP metadata, H1, FAQPage, and zero $12 when dist exists', (t) => {
  const keyHtmlPath = path.join(repoRoot, 'dist/bpm-key-detector/index.html')
  const batchHtmlPath = path.join(repoRoot, 'dist/batch/index.html')
  if (!existsSync(keyHtmlPath) || !existsSync(batchHtmlPath)) {
    t.skip('dist HTML not present before build')
    return
  }

  const keyHtml = readFileSync(keyHtmlPath, 'utf8')
  assert.ok(keyHtml.includes(`<title>${keyContent.title}</title>`) || keyHtml.includes(`<title>${keyContent.title.replace(/&/g, '&amp;')}</title>`))
  assert.ok(keyHtml.includes(`content="${keyContent.description}"`))
  assert.match(keyHtml, /<h1[^>]*>Detect BPM, Musical Key, and Camelot Code Locally<\/h1>/)
  assert.ok(keyHtml.indexOf('class="ss-hero-intro"') > keyHtml.indexOf('class="ss-hero-tool"'))
  assert.equal(/\$\s*12(?:\.00)?\b/.test(keyHtml), false)
  assert.equal(/AI BPM key finder|AI song key and BPM finder/i.test(keyHtml), false)
  assert.ok(keyHtml.includes('Batch 50 loops · $4.99 once'))
  assert.ok(keyHtml.includes('Try 3 loops free in Batch Rename'))
  assert.ok(keyHtml.includes('Compare Free vs Pro'))

  const ldBlocks = [...keyHtml.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) =>
    JSON.parse(m[1]),
  )
  const allNodes = ldBlocks.flatMap((b) => (Array.isArray(b['@graph']) ? b['@graph'] : [b]))
  const faqNode = allNodes.find((n) => n['@type'] === 'FAQPage')
  assert.ok(faqNode, 'built /bpm-key-detector/ HTML must contain FAQPage JSON-LD')
  assert.equal(faqNode.mainEntity.length, 5)
  keyContent.faq.forEach((item, idx) => {
    assert.equal(faqNode.mainEntity[idx].name, item.question)
    assert.equal(faqNode.mainEntity[idx].acceptedAnswer.text, item.answer)
  })

  const batchHtml = readFileSync(batchHtmlPath, 'utf8')
  assert.ok(batchHtml.includes(`<title>${batchContent.title}</title>`) || batchHtml.includes(`<title>${batchContent.title.replace(/&/g, '&amp;')}</title>`))
  assert.ok(batchHtml.includes(`content="${batchContent.description}"`))
  assert.match(batchHtml, /<h1[^>]*>Batch Rename Audio Loops by BPM and Key<\/h1>/)
  assert.ok(batchHtml.includes('Free 3-loop batches vs. 50-loop Pro'))
  assert.equal(/\$\s*12(?:\.00)?\b/.test(batchHtml), false)
})
