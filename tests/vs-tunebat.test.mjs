import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  FREE_PREVIEW_MAX_LOOPS,
  PREVIEW_TEMPLATES,
  TUNEBAT_WORKFLOW_PRESETS,
  applyOctaveStep,
  buildZipPreview,
  csvQuote,
  sanitizePreviewStem,
} from '../lib/vs-tunebat-preview.ts'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import tunebatContent from '../content/vs-tunebat.json' with { type: 'json' }
import mikContent from '../content/vs-mixed-in-key.json' with { type: 'json' }

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('TUNEBAT_WORKFLOW_PRESETS includes half-time, double-time, and duplicate collision scenarios', () => {
  assert.equal(TUNEBAT_WORKFLOW_PRESETS.length, 3)
  assert.ok(PREVIEW_TEMPLATES.some((t) => t.id === 'bpm_only' && !t.proOnly))
  assert.ok(PREVIEW_TEMPLATES.some((t) => t.id === 'bpm_camelot_key' && t.proOnly))

  const allLoops = TUNEBAT_WORKFLOW_PRESETS.flatMap((p) => p.loops)
  assert.ok(allLoops.some((l) => l.flagReason === 'half-time'))
  assert.ok(allLoops.some((l) => l.flagReason === 'double-time'))

  const dupPreset = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'duplicate-handoff')
  assert.ok(dupPreset)
  const names = dupPreset.loops.map((l) => l.filename)
  assert.ok(names.filter((n) => n === 'break_chop.wav').length >= 2)
})

test('applyOctaveStep and sanitizePreviewStem handle clamping and unsafe filenames', () => {
  assert.equal(applyOctaveStep(70, 2), 140)
  assert.equal(applyOctaveStep(180, 0.5), 90)
  assert.equal(applyOctaveStep(200, 2), 300)
  assert.equal(applyOctaveStep(30, 0.5), 20)
  assert.equal(applyOctaveStep(NaN, 2), 20)

  assert.equal(sanitizePreviewStem('CON.wav'), '_CON')
  assert.equal(sanitizePreviewStem('my:weird/loop?.wav'), 'my_weird_loop')
  assert.equal(sanitizePreviewStem('   .wav'), 'loop')
})

test('buildZipPreview enforces Free 3-loop BPM-only cap vs Pro collision-safe ZIP + CSV', () => {
  const trap = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'trap-half-time')
  const freeSummary = buildZipPreview(trap.loops, {
    tier: 'free',
    templateId: 'bpm_camelot_key',
    bpmById: { 'trap-1': 140 },
  })
  assert.equal(freeSummary.archiveName, 'LoopBatch.zip')
  assert.equal(freeSummary.appliedTemplateId, 'bpm_only')
  assert.equal(freeSummary.includedCount, FREE_PREVIEW_MAX_LOOPS)
  assert.equal(freeSummary.excludedCount, trap.loops.length - FREE_PREVIEW_MAX_LOOPS)
  assert.equal(freeSummary.correctedCount, 1)
  assert.equal(freeSummary.mappingCsv, null)
  assert.equal(freeSummary.rows[0].exportedFilename, '808_slide_loop_140BPM.wav')
  assert.equal(freeSummary.rows[3].excludedByFreeCap, true)

  const dup = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'duplicate-handoff')
  const proSummary = buildZipPreview(dup.loops, {
    tier: 'pro',
    templateId: 'bpm_camelot_key',
    bpmById: { 'dup-3': 90 },
  })
  assert.equal(proSummary.archiveName, 'LoopBatch-Pro.zip')
  assert.equal(proSummary.includedCount, dup.loops.length)
  assert.equal(proSummary.excludedCount, 0)
  assert.equal(proSummary.collisionCount, 1)
  assert.equal(proSummary.rows[0].exportedFilename, 'break_chop_92BPM.wav')
  assert.equal(proSummary.rows[1].exportedFilename, 'break_chop_92BPM_2.wav')
  assert.equal(proSummary.rows[1].collisionSuffix, 2)
  assert.equal(proSummary.rows[2].exportedFilename, 'boom_bap_kit_90BPM_7A_Dm.wav')
  assert.ok(proSummary.mappingCsv)
  assert.match(proSummary.mappingCsv, /^Original,Exported,BPM,Key,Camelot\n/)
  assert.match(proSummary.mappingCsv, /"break_chop\.wav","break_chop_92BPM_2\.wav",92,"",""/)

  assert.equal(csvQuote('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`)
  assert.equal(csvQuote('+cmd'), `"'+cmd"`)
  assert.equal(csvQuote('normal.wav'), `"normal.wav"`)
})

test('route config, registry, footer, PrivacyChoices, llms.txt, and inbound links include /vs-tunebat/', () => {
  const path = '/vs-tunebat/'
  const matches = siteConfig.routes.filter((r) => r.path === path)
  assert.equal(matches.length, 1)
  const route = matches[0]
  assert.equal(route.canonical, path)
  assert.equal(route.index, true)
  assert.equal(route.contentKey, 'vs-tunebat')
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title length ${[...route.title].length}`)
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165, `desc length ${[...route.description].length}`)
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)))

  assert.ok(read('../components/native/registry.tsx').includes(`"${path}": TunebatComparison`))
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${path}'`))
  assert.ok(read('../components/native/BatchPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/KeyBpmDetectorPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/MixedInKeyComparison.tsx').includes(`href="${path}"`))

  const llms = read('../app/llms.txt/guide.md')
  const expectedUrl = `https://${siteConfig.domain}${path}`
  assert.equal(llms.split(expectedUrl).length - 1, 1)
})

test('vs-tunebat content respects Battlecard 06 honesty, pricing truth, unique H1, and JSON-LD rules', () => {
  assert.notEqual(tunebatContent.h1.trim().toLowerCase(), mikContent.h1.trim().toLowerCase())
  assert.ok([...tunebatContent.title].length >= 15 && [...tunebatContent.title].length <= 65)
  assert.ok([...tunebatContent.description].length >= 50 && [...tunebatContent.description].length <= 165)

  const raw = JSON.stringify(tunebatContent)
  assert.ok(raw.includes('$4.99 once'), 'must state real $4.99 once Pro price')
  assert.equal(/\$12\b/.test(raw), false, 'must never contain stale $12 pricing')
  assert.ok(raw.includes('$7.99'), 'must mention Tunebat Analyzer Pro monthly price')
  assert.ok(raw.includes('$35.88'), 'must mention Tunebat Analyzer Pro annual price')
  assert.ok(raw.includes('$19.99'), 'must mention full Tunebat Toolkit price')
  assert.match(raw, /Standard.*locally in your browser/i, 'must credit Tunebat Standard local mode')
  assert.match(raw, /High Accuracy/i, 'must distinguish High Accuracy server mode')
  assert.equal(/AggregateRating/i.test(raw), false, 'must not contain unverified AggregateRating')

  const graph = tunebatContent.schema['@graph']
  assert.ok(Array.isArray(graph))
  assert.ok(graph.some((n) => n['@type'] === 'Article' && n.url === 'https://audiobpmcalculator.com/vs-tunebat/'))
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'))
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage')
  assert.ok(faqNode)
  assert.equal(faqNode.mainEntity.length, tunebatContent.faq.length)

  const css = read('../components/native/TunebatComparison.module.css')
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(css), false, 'must avoid purple/indigo gradients')
  assert.equal(
    /(?<!:global\()\.ss-primary\b/.test(css),
    false,
    'TunebatComparison.module.css must wrap .ss-primary in :global(.ss-primary)',
  )
  assert.ok(css.includes(':not(:global(.ss-primary))'), 'must exclude :global(.ss-primary) from .article a')
  assert.ok(css.includes('.heroActions :global(.ss-primary)'), 'must style .heroActions :global(.ss-primary)')
  assert.ok(css.includes('.honestyActions :global(.ss-primary)'), 'must style .honestyActions :global(.ss-primary)')

  const pageTsx = read('../components/native/TunebatComparison.tsx')
  assert.equal(/Battlecard\s*06/i.test(pageTsx), false, 'must not expose internal Battlecard 06 label')
})
