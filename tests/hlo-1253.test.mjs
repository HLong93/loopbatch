// node --experimental-strip-types --test tests/hlo-1253.test.mjs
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
import mp3Content from '../content/mp3-bpm-calculator.json' with { type: 'json' }
import homeContent from '../content/home.json' with { type: 'json' }
import loopLengthContent from '../content/loop-length-calculator.json' with { type: 'json' }
import tempoChangeContent from '../content/tempo-change-calculator.json' with { type: 'json' }
import bpmToMsContent from '../content/bpm-to-ms.json' with { type: 'json' }
import delayPresetContent from '../content/bpm-to-ms-delay-calculator.json' with { type: 'json' }
import {
  calculateLoopLength,
  calculateSongSectionRows,
  formatSongLengthMmSs,
  songLengthPresets,
} from '../lib/loop-length.ts'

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

test('HLO-1253 #1: /mp3-bpm-calculator/ route, SEO metadata, JSON-LD, llms.txt, wiring, and Pro $4.99 bridge', () => {
  const routePath = '/mp3-bpm-calculator/'
  const matches = siteConfig.routes.filter((r) => r.path === routePath)
  assert.equal(matches.length, 1)
  const route = matches[0]
  assert.equal(route.canonical, routePath)
  assert.equal(route.index, true)
  assert.equal(route.contentKey, 'mp3-bpm-calculator')
  assert.equal(route.title, mp3Content.title)
  assert.equal(route.description, mp3Content.description)
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title len ${[...route.title].length}`)
  assert.ok(
    [...route.description].length >= 50 && [...route.description].length <= 165,
    `desc len ${[...route.description].length}`,
  )
  assert.notEqual(mp3Content.h1.trim().toLowerCase(), homeContent.h1.trim().toLowerCase())
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === routePath)))

  // JSON-LD structure
  const graph = mp3Content.schema['@graph']
  assert.ok(Array.isArray(graph))
  const appNode = graph.find((n) => n['@type'] === 'SoftwareApplication')
  const crumbNode = graph.find((n) => n['@type'] === 'BreadcrumbList')
  assert.ok(appNode, 'missing SoftwareApplication schema')
  assert.ok(crumbNode, 'missing BreadcrumbList schema')
  assert.equal(appNode.url, 'https://audiobpmcalculator.com/mp3-bpm-calculator/')
  assert.equal(appNode.description, route.description)
  assert.equal(/AggregateRating/i.test(JSON.stringify(mp3Content)), false)
  assert.ok(Array.isArray(mp3Content.faq) && mp3Content.faq.length >= 4)

  // App wiring & links
  const pageTsx = read('../components/native/Mp3BpmCalculatorPage.tsx')
  const pageCss = read('../components/native/Mp3BpmCalculatorPage.module.css')
  assert.ok(read('../components/native/registry.tsx').includes(`"${routePath}": Mp3BpmCalculatorPage`))
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${routePath}'`))
  assert.ok(read('../components/native/EmailReportCard.tsx').includes(`'${routePath}'`))
  assert.ok(read('../components/native/HomePage.tsx').includes(`href="${routePath}"`))
  assert.ok(read('../components/native/BatchPage.tsx').includes(`href="${routePath}"`))
  assert.ok(read('../components/native/CalculatorPage.tsx').includes(`'${routePath}'`))

  const llms = read('../app/llms.txt/guide.md')
  assert.equal(llms.split(`https://${siteConfig.domain}${routePath}`).length - 1, 1)

  // Offline local Analyzer + $4.99 Pro conversion bridge
  assert.ok(pageTsx.includes('<Analyzer'))
  assert.ok(pageTsx.includes('href="/batch/#pro"'))
  assert.ok(pageTsx.includes('$4.99 once'))
  assert.ok(pageTsx.includes('href="/batch/"'))
  assert.ok(pageTsx.includes('href="/batch/#set-flow"'))
  assert.ok(pageTsx.includes('sourcePath="/mp3-bpm-calculator/"'))
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(pageCss), false)
  assert.equal(/(?<!:global\()\.ss-primary\b/.test(pageCss), false)
})

test('HLO-1253 #2: /loop-length-calculator/ Song Length Calculator math, first-screen UI, FAQ, and bidirectional /tempo-change-calculator/ links', () => {
  assert.equal(formatSongLengthMmSs(8), '0:08')
  assert.equal(formatSongLengthMmSs(78.75), '1:18.75')
  assert.equal(formatSongLengthMmSs(192), '3:12')
  assert.equal(formatSongLengthMmSs(300), '5:00')
  assert.equal(formatSongLengthMmSs(3665), '1:01:05')

  assert.equal(songLengthPresets.length, 4)
  for (const preset of songLengthPresets) {
    const res = calculateLoopLength({
      mode: 'forward',
      meter: preset.meter,
      bars: preset.bars,
      bpm: preset.bpm,
      seconds: '8',
    })
    assert.ok(res, `preset ${preset.id} must compute valid result`)
    assert.ok(res.songLengthText.includes(':'))
  }

  const pop96 = calculateLoopLength({ mode: 'forward', meter: '4', bars: '96', bpm: '120', seconds: '8' })
  assert.equal(pop96?.songLengthText, '3:12')
  const club160 = calculateLoopLength({ mode: 'forward', meter: '4', bars: '160', bpm: '128', seconds: '8' })
  assert.equal(club160?.songLengthText, '5:00')

  const sections128 = calculateSongSectionRows(128, '4')
  assert.equal(sections128.length, 4)
  assert.equal(sections128.find((r) => r.id === 'club')?.mmSsText, '5:00')
  assert.equal(sections128.find((r) => r.id === 'radio')?.mmSsText, '3:00')

  const loopComp = read('../components/native/LoopLengthCalculator.tsx')
  assert.ok(loopComp.includes('id="song-length-calculator"'))
  assert.ok(loopComp.includes('SONG LENGTH CALCULATOR'))
  assert.ok(loopComp.includes('Song length (m:ss)'))
  assert.ok(loopComp.includes('href="/tempo-change-calculator/"'))
  assert.ok(loopComp.includes('href="/mp3-bpm-calculator/"'))

  const loopJsonStr = JSON.stringify(loopLengthContent)
  assert.match(loopJsonStr, /Song Length Calculator/i)
  assert.ok(loopJsonStr.includes('/tempo-change-calculator/'))
  assert.ok(loopLengthContent.faq.length >= 4)

  // Bidirectional links from /tempo-change-calculator/ -> /loop-length-calculator/
  const musicCalc = read('../components/native/MusicCalculator.tsx')
  assert.ok(musicCalc.includes('href="/loop-length-calculator/"'))
  assert.ok(musicCalc.includes('href="/mp3-bpm-calculator/"'))
  assert.ok(JSON.stringify(tempoChangeContent).includes('/loop-length-calculator/'))
})

test('HLO-1253 #3: /bpm-to-ms/ vs /bpm-to-ms-delay-calculator/ clear division of labor & anti-cannibalization internal links', () => {
  const mainRoute = siteConfig.routes.find((r) => r.path === '/bpm-to-ms/')
  const presetRoute = siteConfig.routes.find((r) => r.path === '/bpm-to-ms-delay-calculator/')
  assert.ok(mainRoute && presetRoute)

  // Distinct H1 and Title to prevent cannibalization
  assert.notEqual(bpmToMsContent.h1.trim().toLowerCase(), delayPresetContent.h1.trim().toLowerCase())
  assert.notEqual(mainRoute.title.trim().toLowerCase(), presetRoute.title.trim().toLowerCase())
  assert.equal(presetRoute.title, delayPresetContent.title)
  assert.equal(presetRoute.description, delayPresetContent.description)
  assert.equal(delayPresetContent.schema.name, presetRoute.title)
  assert.equal(delayPresetContent.schema.description, presetRoute.description)
  assert.ok([...presetRoute.title].length >= 15 && [...presetRoute.title].length <= 65)
  assert.ok([...presetRoute.description].length >= 50 && [...presetRoute.description].length <= 165)

  // Bidirectional scope cross-links
  assert.ok(JSON.stringify(bpmToMsContent).includes('/bpm-to-ms-delay-calculator/'))
  assert.ok(JSON.stringify(delayPresetContent).includes('/bpm-to-ms/'))
  const mixToolsSrc = read('../components/native/MixTools.tsx')
  assert.ok(mixToolsSrc.includes('href="/bpm-to-ms/"'))
  assert.ok(mixToolsSrc.includes('href="/mp3-bpm-calculator/"'))
  assert.ok(mixToolsSrc.includes('href="/batch/#pro"'))
})

test('HLO-1253 #4: /batch/ initial SSR HTML includes id="pro" (without premature buy button) and #set-flow + #ai-set-flow anchors', () => {
  const load = createTsxLoader({
    '@/lib/billing': { useBilling: () => ({ loaded: false, ready: false, products: [], grants: [], returning: false }), checkout: async () => 'ok' },
    '@/lib/shipsite-events': { mayReport: () => false, track: () => {} },
  })
  const { BatchPro } = load(path.join(repoRoot, 'components/native/ProOffer.tsx'))

  const ssrHtml = renderToStaticMarkup(
    React.createElement(BatchPro, {
      billing: { loaded: false, ready: false, products: [], grants: [], returning: false, account: null, receiptStatus: null },
      demo: false,
    }),
  )
  assert.match(ssrHtml, /\bid="pro"/, 'BatchPro SSR HTML must render id="pro"')
  assert.match(ssrHtml, /\$4\.99/)
  assert.match(ssrHtml, /50 loops/)
  assert.match(ssrHtml, /mapping\.csv/)
  assert.equal(ssrHtml.includes('data-pro-action="buy"'), false, 'SSR loading state must not expose premature buy CTA')
  assert.equal(ssrHtml.includes('id="batch-pro-heading"'), false, 'SSR loading state must defer #batch-pro-heading until billing resolves')
  assert.equal(/\$12\b/.test(ssrHtml), false)

  const batchPageSrc = read('../components/native/BatchPage.tsx')
  assert.match(batchPageSrc, /id="ai-set-flow"/)
  assert.match(batchPageSrc, /id="set-flow"/)
  const keyPageSrc = read('../components/native/KeyBpmDetectorPage.tsx')
  assert.match(keyPageSrc, /id="ai-set-flow"/)
  assert.match(keyPageSrc, /id="set-flow"/)
})

test('HLO-1253 #5: redundant public/indexnow-key.txt removed while live 7c9e2a4f8b1d6e30a5c8f2b4d9e17a63.txt preserved', () => {
  assert.equal(existsSync(path.join(repoRoot, 'public/indexnow-key.txt')), false, 'public/indexnow-key.txt must be deleted')
  const liveKeyPath = path.join(repoRoot, 'public/7c9e2a4f8b1d6e30a5c8f2b4d9e17a63.txt')
  assert.equal(existsSync(liveKeyPath), true, 'live IndexNow key file must remain')
  assert.equal(readFileSync(liveKeyPath, 'utf8').trim(), '7c9e2a4f8b1d6e30a5c8f2b4d9e17a63')

  const seoGateSrc = read('../scripts/seo-gate.mjs')
  assert.ok(seoGateSrc.includes('7c9e2a4f8b1d6e30a5c8f2b4d9e17a63'))
  assert.ok(seoGateSrc.includes("get('/indexnow-key.txt', 404)"))
})

test('HLO-1253 pricing redline (zero $12) and anti-AI-cliche copy guard across all touched files', () => {
  const bannedAiRe = /\b(?:delve|revolutionize|unlock the power|game[- ]changer|seamless(?:ly)?|elevate|supercharge|streamline|effortless(?:ly)?|unleash)\b/i
  const files = [
    '../content/mp3-bpm-calculator.json',
    '../content/loop-length-calculator.json',
    '../content/tempo-change-calculator.json',
    '../content/bpm-to-ms.json',
    '../content/bpm-to-ms-delay-calculator.json',
    '../components/native/Mp3BpmCalculatorPage.tsx',
    '../components/native/LoopLengthCalculator.tsx',
    '../components/native/MusicCalculator.tsx',
    '../components/native/MixTools.tsx',
    '../components/native/ProOffer.tsx',
    '../components/native/BatchPage.tsx',
    '../app/llms.txt/guide.md',
  ]
  for (const rel of files) {
    const text = read(rel)
    assert.equal(/\$\s*12(?:\.00)?\b/.test(text), false, `${rel} must never contain $12`)
    assert.equal(bannedAiRe.test(text), false, `${rel} contains banned AI cliché wording`)
  }
})
