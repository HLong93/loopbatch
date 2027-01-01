import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import pageContent from '../content/audio-batch-splitter.json' with { type: 'json' }
import {
  FREE_MAX_LOOPS,
  MAX_LOOP_DURATION_TOLERANCE_SEC,
  PLANNER_FIXTURES,
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
  buildBatchPlanCsv,
  buildBatchPlanText,
  classifyPackItem,
  csvQuote,
  formatCompactSplitPattern,
  inspectAudioHeaderBytes,
  parseWavHeaderMetadata,
  planAudioBatches,
} from '../lib/audio-batch-splitter.ts'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function makeSynthWav({ sampleRate = 44100, channels = 2, bitsPerSample = 16, seconds = 4, extraJunk = false } = {}) {
  const bytesPerSample = bitsPerSample / 8
  const byteRate = sampleRate * channels * bytesPerSample
  const dataSize = Math.round(byteRate * seconds)
  const junkSize = extraJunk ? 10 : 0 // test padded/even chunk traversal
  const junkBlock = extraJunk ? 8 + junkSize + (junkSize % 2) : 0
  const headerOnlySize = 12 + 24 + junkBlock + 8
  const buffer = new ArrayBuffer(headerOnlySize + dataSize)
  const view = new DataView(buffer)
  const writeAscii = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, buffer.byteLength - 8, true)
  writeAscii(8, 'WAVE')

  let offset = 12
  writeAscii(offset, 'fmt ')
  view.setUint32(offset + 4, 16, true)
  view.setUint16(offset + 8, 1, true) // PCM
  view.setUint16(offset + 10, channels, true)
  view.setUint32(offset + 12, sampleRate, true)
  view.setUint32(offset + 16, byteRate, true)
  view.setUint16(offset + 20, channels * bytesPerSample, true)
  view.setUint16(offset + 22, bitsPerSample, true)
  offset += 24

  if (extraJunk) {
    writeAscii(offset, 'JUNK')
    view.setUint32(offset + 4, junkSize, true)
    offset += junkBlock
  }

  writeAscii(offset, 'data')
  view.setUint32(offset + 4, dataSize, true)
  return new Uint8Array(buffer)
}

test('starter-7 fixture splits strictly 3+3+1 on Free and 7 in 1 batch on Pro in original order', () => {
  const starter = PLANNER_FIXTURES.find((f) => f.id === 'starter-7')
  assert.ok(starter)
  const plan = planAudioBatches(starter.items)

  assert.equal(plan.eligible.length, 7)
  assert.equal(plan.excluded.length, 0)
  assert.equal(plan.freeBatches.length, 3)
  assert.equal(plan.freeSplitPattern, '3 + 3 + 1')
  assert.deepEqual(
    plan.freeBatches.map((b) => b.items.map((i) => i.order)),
    [[1, 2, 3], [4, 5, 6], [7]],
  )
  assert.equal(plan.freeBatches[0].splitReason, 'initial')
  assert.equal(plan.freeBatches[1].splitReason, 'free_count_cap')
  assert.equal(plan.freeBatches[2].splitReason, 'free_count_cap')

  assert.equal(plan.proBatches.length, 1)
  assert.equal(plan.proSplitPattern, '7')
  assert.equal(plan.recommendation, 'compare_free_vs_pro')
})

test('sample-28 fixture excludes 3 invalid files and splits Pro early at 64 MB cap', () => {
  const sample28 = PLANNER_FIXTURES.find((f) => f.id === 'sample-28')
  assert.ok(sample28)
  const plan = planAudioBatches(sample28.items)

  assert.equal(plan.items.length, 28)
  assert.equal(plan.eligible.length, 25)
  assert.equal(plan.excluded.length, 3)
  assert.equal(plan.freeBatches.length, 9) // 8*3 + 1
  assert.equal(plan.proBatches.length, 2)
  assert.equal(plan.proBatches[1].splitReason, 'pro_size_cap')
  assert.ok(plan.proBatches[0].totalBytes <= PRO_MAX_TOTAL_BYTES)
  assert.ok(plan.proBatches[0].items.length < PRO_MAX_LOOPS)

  const codes = plan.excluded.flatMap((i) => i.reasons.map((r) => r.code)).sort()
  assert.deepEqual(codes, ['too_large', 'too_long', 'unsupported_format'])
})

test('library-56 fixture hits 50-loop Pro cap under 64 MB and records combined exclusion reasons', () => {
  const lib56 = PLANNER_FIXTURES.find((f) => f.id === 'library-56')
  assert.ok(lib56)
  const plan = planAudioBatches(lib56.items)

  assert.equal(plan.items.length, 56)
  assert.equal(plan.eligible.length, 54)
  assert.equal(plan.excluded.length, 2)
  assert.equal(plan.eligibleBytes < PRO_MAX_TOTAL_BYTES, true)
  assert.equal(plan.proBatches.length, 2)
  assert.equal(plan.proSplitPattern, '50 + 4')
  assert.equal(plan.proBatches[1].splitReason, 'pro_count_cap')

  const bothItem = plan.excluded.find((i) => i.name === 'full_bridge_export.wav')
  assert.ok(bothItem)
  assert.deepEqual(
    bothItem.reasons.map((r) => r.code).sort(),
    ['too_large', 'too_long'],
  )
  const emptyItem = plan.excluded.find((i) => i.name === 'corrupt_empty_bounce.wav')
  assert.ok(emptyItem)
  assert.deepEqual(emptyItem.reasons.map((r) => r.code), ['empty_file'])
})

test('exact boundary enforcement matches real LoopBatch limits', () => {
  assert.equal(FREE_MAX_LOOPS, 3)
  assert.equal(PRO_MAX_LOOPS, 50)
  assert.equal(PRO_MAX_FILE_BYTES, 8_000_000)
  assert.equal(PRO_MAX_TOTAL_BYTES, 64_000_000)
  assert.equal(MAX_LOOP_DURATION_TOLERANCE_SEC, 30.001)

  assert.equal(
    classifyPackItem({ id: 'a', order: 1, name: 'ok.wav', size: 8_000_000, durationSec: 30.0 }).eligible,
    true,
  )
  assert.equal(
    classifyPackItem({ id: 'b', order: 2, name: 'big.wav', size: 8_000_001, durationSec: 12.0 }).reasons[0].code,
    'too_large',
  )
  assert.equal(
    classifyPackItem({ id: 'c', order: 3, name: 'long.mp3', size: 1_000_000, durationSec: 30.002 }).reasons[0].code,
    'too_long',
  )

  const exact64 = Array.from({ length: 8 }, (_, idx) => ({
    id: `e-${idx}`,
    order: idx + 1,
    name: `stem_${idx + 1}.wav`,
    size: 8_000_000,
    durationSec: 20,
  }))
  assert.equal(planAudioBatches(exact64).proBatches.length, 1)

  const over64 = [
    ...exact64,
    { id: 'e-9', order: 9, name: 'stem_9.wav', size: 1, durationSec: 1 },
  ]
  const overPlan = planAudioBatches(over64)
  assert.equal(overPlan.proBatches.length, 2)
  assert.equal(overPlan.proBatches[1].splitReason, 'pro_size_cap')

  const freeOnly = planAudioBatches(exact64.slice(0, 3))
  assert.equal(freeOnly.recommendation, 'free_sufficient')
  const fixFirst = planAudioBatches([
    { id: 'x', order: 1, name: 'bad.flac', size: 500_000, durationSec: 5 },
  ])
  assert.equal(fixFirst.recommendation, 'fix_files_first')
})

test('binary header inspector handles valid WAV, JUNK chunk, damaged WAV, MP3, and M4A', () => {
  const wav = makeSynthWav({ sampleRate: 44100, channels: 2, bitsPerSample: 16, seconds: 4 })
  const meta = parseWavHeaderMetadata(wav, wav.byteLength)
  assert.equal(meta.valid, true)
  assert.equal(meta.sampleRate, 44100)
  assert.equal(meta.channels, 2)
  assert.equal(meta.bitsPerSample, 16)
  assert.equal(meta.durationSec, 4)

  const wavJunk = makeSynthWav({ sampleRate: 48000, channels: 1, bitsPerSample: 24, seconds: 2, extraJunk: true })
  const metaJunk = parseWavHeaderMetadata(wavJunk.subarray(0, 128), wavJunk.byteLength)
  assert.equal(metaJunk.valid, true)
  assert.equal(metaJunk.sampleRate, 48000)
  assert.equal(metaJunk.durationSec, 2)

  const badWav = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04, 0x05])
  assert.equal(inspectAudioHeaderBytes('bad.wav', badWav).valid, false)

  const truncWav = wav.subarray(0, 100)
  assert.equal(parseWavHeaderMetadata(truncWav, 100).valid, false)

  const mp3Id3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0, 0, 0, 0, 0, 0, 0, 0])
  assert.equal(inspectAudioHeaderBytes('loop.mp3', mp3Id3).valid, true)
  const mp3Sync = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0, 0, 0, 0, 0])
  assert.equal(inspectAudioHeaderBytes('loop.mp3', mp3Sync).valid, true)
  assert.equal(inspectAudioHeaderBytes('loop.mp3', new Uint8Array(12)).valid, false)

  const m4a = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20])
  assert.equal(inspectAudioHeaderBytes('loop.m4a', m4a).valid, true)
  assert.equal(inspectAudioHeaderBytes('loop.m4a', new Uint8Array(12)).valid, false)
})

test('CSV and plain-text exporters protect against formula injection and list exclusions honestly', () => {
  assert.equal(csvQuote('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`)
  assert.equal(csvQuote('+cmd'), `"'+cmd"`)
  assert.equal(csvQuote('-1'), `"'-1"`)
  assert.equal(csvQuote('@evil'), `"'@evil"`)
  assert.equal(csvQuote('kick.wav'), `"kick.wav"`)

  const plan = planAudioBatches([
    { id: '1', order: 1, name: '=evil.wav', size: 1_500_000, durationSec: 8 },
    { id: '2', order: 2, name: 'too_big.flac', size: 9_500_000, durationSec: 45 },
  ])
  const csv = buildBatchPlanCsv(plan)
  assert.match(csv, /^Order,Filename,Format,SizeBytes,SizeLabel,DurationSec,Status,FreeBatch,ProBatch,ExclusionReasons\r\n/)
  assert.match(csv, /"'=evil\.wav"/)
  assert.match(csv, /Free Batch 1/)
  assert.match(csv, /Pro Batch 1/)
  assert.match(csv, /Unsupported format/)
  assert.match(csv, /Over 8 MB/)
  assert.match(csv, /Over 30s/)

  const txt = buildBatchPlanText(plan, 'both')
  assert.match(txt, /never uploaded, trimmed, compressed, or converted/i)
  assert.match(txt, /EXCLUDED \/ NEEDS LOCAL PREP \(1 file\(s\)\)/)
  assert.match(txt, /\$4\.99 once/)
})

test('formatCompactSplitPattern summarizes long batch splits without losing short patterns', () => {
  assert.equal(formatCompactSplitPattern([]), '0')

  const starter = planAudioBatches(PLANNER_FIXTURES.find((f) => f.id === 'starter-7').items)
  assert.equal(formatCompactSplitPattern(starter.freeBatches), '3 + 3 + 1')
  assert.equal(formatCompactSplitPattern(starter.proBatches), '7')

  const sample28 = planAudioBatches(PLANNER_FIXTURES.find((f) => f.id === 'sample-28').items)
  assert.equal(formatCompactSplitPattern(sample28.freeBatches), '8×3 + 1')

  const lib56 = planAudioBatches(PLANNER_FIXTURES.find((f) => f.id === 'library-56').items)
  assert.equal(formatCompactSplitPattern(lib56.freeBatches), '18×3')
  assert.equal(formatCompactSplitPattern(lib56.proBatches), '50 + 4')

  const heterogeneous = [3, 2, 1, 3, 2, 3, 1, 2].map((count, idx) => ({
    index: idx + 1,
    tier: 'free',
    items: Array.from({ length: count }, (_, j) => ({ id: `${idx}-${j}` })),
    totalBytes: count * 1000,
    bytePct: 10,
    countPct: 50,
    splitReason: idx === 0 ? 'initial' : 'free_count_cap',
  }))
  assert.equal(formatCompactSplitPattern(heterogeneous), '3 + 2 + 1 + … + 2 (8 batches)')
})

test('route, registry, PrivacyChoices, inbound links, llms.txt, pricing truth, and CSS guards hold', () => {
  const path = '/audio-batch-splitter/'
  const matches = siteConfig.routes.filter((r) => r.path === path)
  assert.equal(matches.length, 1)
  const route = matches[0]
  assert.equal(route.canonical, path)
  assert.equal(route.index, true)
  assert.equal(route.contentKey, 'audio-batch-splitter')
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title len ${[...route.title].length}`)
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165, `desc len ${[...route.description].length}`)
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)))

  assert.ok(read('../components/native/registry.tsx').includes(`"${path}": AudioBatchSplitterPage`))
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${path}'`))
  assert.ok(read('../components/native/BatchPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/PackValidatorPage.tsx').includes(`href="${path}"`))

  const llms = read('../app/llms.txt/guide.md')
  const expectedUrl = `https://${siteConfig.domain}${path}`
  assert.equal(llms.split(expectedUrl).length - 1, 1)

  const rawContent = JSON.stringify(pageContent)
  assert.ok(rawContent.includes('$4.99 once'))
  assert.equal(/\$12\b/.test(rawContent), false, 'must never contain stale $12 price')
  assert.equal(/AggregateRating/i.test(rawContent), false, 'must never contain unverified AggregateRating')

  const graph = pageContent.schema['@graph']
  assert.ok(Array.isArray(graph))
  assert.ok(graph.some((n) => n['@type'] === 'SoftwareApplication' && n.url === expectedUrl))
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'))
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage')
  assert.ok(faqNode)
  assert.equal(faqNode.mainEntity.length, pageContent.faq.length)

  const css = read('../components/native/AudioBatchSplitter.module.css')
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(css), false, 'no purple/indigo gradients')
  assert.equal(/(?<!:global\()\.ss-primary\b/.test(css), false, 'wrap .ss-primary in :global(.ss-primary)')
  assert.ok(css.includes(':not(:global(.ss-primary))'))
  assert.ok(css.includes('.heroActions :global(.ss-primary)'))
  assert.ok(css.includes('.ctaRow :global(.ss-primary)'))

  // HLO-1163 layout guards: prevent .patternBadge overflow and keep mobile remove button in row 1
  const columnHeadBlock = css.match(/\.columnHead\s*\{[^}]*\}/)?.[0] ?? ''
  assert.match(columnHeadBlock, /flex-wrap:\s*wrap;/)
  const patternBadgeBlock = css.match(/\.patternBadge\s*\{[^}]*\}/)?.[0] ?? ''
  assert.match(patternBadgeBlock, /flex:\s*0 1 auto;/)
  assert.match(patternBadgeBlock, /max-width:\s*100%;/)
  assert.match(patternBadgeBlock, /overflow-wrap:\s*anywhere;/)
  assert.doesNotMatch(patternBadgeBlock, /flex:\s*none;/)

  const mobileBlock = css.slice(css.indexOf('@media (max-width: 640px)'))
  assert.match(mobileBlock, /\.itemSpecs\s*\{[^}]*grid-column:\s*2\s*\/\s*3;/)
  assert.match(mobileBlock, /\.itemRow\s+\.removeBtn\s*\{[^}]*grid-column:\s*3;[^}]*grid-row:\s*1;/)
})
