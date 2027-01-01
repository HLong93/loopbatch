// node --experimental-strip-types --test tests/samples-to-ms.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  SAMPLE_RATES,
  SAMPLE_SCENARIO_PRESETS,
  buildFrameReferenceTable,
  buildMsReferenceTable,
  calculateDawLatency,
  calculateSamplesConversion,
  dawLatencyDefaults,
  samplesDefaults,
  transitionSamplesMode,
  validateSamplesField,
} from '../lib/samples-to-ms.ts'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import samplesContent from '../content/samples-to-ms.json' with { type: 'json' }

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('forward and reverse conversions match exact formulas across 44.1–192 kHz', () => {
  // 480 frames @ 48 kHz = exactly 10 ms
  const f48 = calculateSamplesConversion({ mode: 'forward', rate: 48000, frames: '480', ms: '10' })
  assert.ok(f48 && f48.mode === 'forward')
  assert.equal(f48.durationMs, 10)
  assert.equal(f48.durationMsText, '10 ms')
  assert.equal(f48.durationSeconds, 0.01)
  assert.equal(f48.crossRateRows.length, 3)

  // All 5 sample rates produce valid results for 1024 frames
  for (const rate of SAMPLE_RATES) {
    const res = calculateSamplesConversion({ mode: 'forward', rate, frames: '1024', ms: '0' })
    assert.ok(res && res.mode === 'forward')
    assert.equal(res.durationMs, (1024 * 1000) / rate)
  }

  // Late mic example: 1 ms @ 44.1 kHz = 44.1 exact -> 44 nearest, -0.1 fr, -0.00227 ms
  const r44 = calculateSamplesConversion({ mode: 'reverse', rate: 44100, frames: '44', ms: '1' })
  assert.ok(r44 && r44.mode === 'reverse')
  assert.equal(r44.exactFrames, 44.1)
  assert.equal(r44.nearestFrame, 44)
  assert.ok(Math.abs(r44.roundingErrorFrames - -0.1) < 1e-12)
  assert.equal(r44.timingErrorMsText, '-0.00227 ms')
  assert.equal(r44.crossRateRows.length, 3)

  // Exact integer hit: 10 ms @ 48 kHz = 480 frames, 0 error
  const r48 = calculateSamplesConversion({ mode: 'reverse', rate: 48000, frames: '0', ms: '10' })
  assert.ok(r48 && r48.mode === 'reverse')
  assert.equal(r48.nearestFrame, 480)
  assert.equal(r48.roundingErrorFrames, 0)
  assert.equal(r48.timingErrorMs, 0)
})

test('validation rejects invalid numeric inputs and mode transitions carry values safely', () => {
  for (const bad of ['', ' ', '-1', '1.5', 'abc', '10000000001']) {
    assert.ok(validateSamplesField('frames', bad))
    assert.equal(calculateSamplesConversion({ mode: 'forward', rate: 48000, frames: bad, ms: '1' }), null)
  }
  for (const bad of ['', '-5', '1e3', '100000001']) {
    assert.ok(validateSamplesField('ms', bad))
    assert.equal(calculateSamplesConversion({ mode: 'reverse', rate: 48000, frames: '1', ms: bad }), null)
  }

  const toReverse = transitionSamplesMode(samplesDefaults, 'reverse')
  assert.equal(toReverse.mode, 'reverse')
  assert.equal(toReverse.ms, '10')

  const backToForward = transitionSamplesMode(toReverse, 'forward')
  assert.equal(backToForward.mode, 'forward')
  assert.equal(backToForward.frames, '480')

  const fromInvalid = transitionSamplesMode({ mode: 'forward', rate: 48000, frames: 'bad', ms: '99' }, 'reverse')
  assert.equal(fromInvalid.mode, 'reverse')
  assert.equal(fromInvalid.ms, '')
})

test('DAW latency estimator calculates 1x/2x buffer, PDC, Track Delay nudge and all 4 feel tiers', () => {
  const base = calculateDawLatency(dawLatencyDefaults)
  assert.ok(base)
  assert.ok(Math.abs(base.oneWayBufferMs - (128 * 1000) / 48000) < 1e-9)
  assert.ok(Math.abs(base.ioBufferRoundTripMs - (256 * 1000) / 48000) < 1e-9)
  assert.equal(base.pluginPdcMs, 0)
  assert.ok(Math.abs(base.totalRoundTripMs - (base.ioBufferRoundTripMs + 1.2)) < 1e-9)
  assert.equal(base.trackDelayNudgeMs, -base.totalRoundTripMs)
  assert.equal(base.trackDelayNudgeSamples, -base.totalRoundTripSamples)
  assert.equal(base.monitoringFeel, 'playable')

  // Tight <= 5 ms
  const tight = calculateDawLatency({ rate: 96000, bufferSamples: '64', pluginPdcSamples: '0', converterMs: '0.8' })
  assert.ok(tight && tight.monitoringFeel === 'tight')

  // Noticeable 10 < x <= 20 ms
  const noticeable = calculateDawLatency({ rate: 48000, bufferSamples: '256', pluginPdcSamples: '64', converterMs: '1.2' })
  assert.ok(noticeable && noticeable.monitoringFeel === 'noticeable')

  // Mix-only / sluggish > 20 ms
  const sluggish = calculateDawLatency({ rate: 44100, bufferSamples: '256', pluginPdcSamples: '2048', converterMs: '1.2' })
  assert.ok(sluggish && sluggish.monitoringFeel === 'sluggish')
  assert.ok(sluggish.trackDelayNudgeMs < -50)

  // Invalid buffer / PDC / converter return null
  assert.equal(calculateDawLatency({ ...dawLatencyDefaults, bufferSamples: '0' }), null)
  assert.equal(calculateDawLatency({ ...dawLatencyDefaults, pluginPdcSamples: '-1' }), null)
  assert.equal(calculateDawLatency({ ...dawLatencyDefaults, converterMs: '101' }), null)
})

test('44.1 / 48 / 96 kHz reference tables and all 5 scenario presets are valid', () => {
  const framesTable = buildFrameReferenceTable()
  assert.equal(framesTable.length, 12)
  const row480 = framesTable.find(r => r.frames === 480)
  assert.ok(row480)
  assert.equal(row480.ms48Text, '10 ms')
  assert.equal(row480.ms96Text, '5 ms')

  const msTable = buildMsReferenceTable()
  assert.equal(msTable.length, 7)
  const row1ms = msTable.find(r => r.ms === 1)
  assert.ok(row1ms)
  assert.equal(row1ms.r441.nearestFrame, 44)
  assert.equal(row1ms.r48.nearestFrame, 48)
  assert.equal(row1ms.r96.nearestFrame, 96)

  assert.equal(SAMPLE_SCENARIO_PRESETS.length, 5)
  for (const preset of SAMPLE_SCENARIO_PRESETS) {
    assert.ok(calculateSamplesConversion(preset.converter), `preset converter failed: ${preset.id}`)
    assert.ok(calculateDawLatency(preset.daw), `preset daw failed: ${preset.id}`)
  }
})

test('SEO metadata, pricing redlines, privacy guards and bidirectional cross-links hold', () => {
  const route = siteConfig.routes.find(r => r.path === '/samples-to-ms/')
  assert.ok(route)
  assert.equal(route.title, samplesContent.title)
  assert.equal(route.description, samplesContent.description)
  assert.equal(samplesContent.schema.name, route.title)
  assert.equal(samplesContent.schema.description, route.description)
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65)
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165)
  assert.equal(samplesContent.sections.length, 5)
  assert.equal(samplesContent.faq.length, 6)

  const studioSrc = read('../components/native/SamplesToMsStudio.tsx')
  const studioCss = read('../components/native/SamplesToMsStudio.module.css')
  const batchPage = read('../components/native/BatchPage.tsx')
  const setFlowPanel = read('../components/native/AiDjSetFlowPanel.tsx')
  const contentJson = JSON.stringify(samplesContent)

  // No $12 regressions or purple generic styling
  assert.equal(/\$12\b/.test(studioSrc), false)
  assert.equal(/\$12\b/.test(contentJson), false)
  assert.equal(/purple|violet|indigo/i.test(studioCss), false)

  // Privacy & no forbidden APIs in client component
  assert.match(studioSrc, /data-clarity-mask="true"/)
  assert.equal(
    /document\.cookie|localStorage|sessionStorage|track\(|count\(|<form\b|href="\/batch\/\?|href="\/pricing\/\?/i.test(studioSrc),
    false,
  )

  // Bidirectional navigation between /samples-to-ms/, /batch/ and AI DJ Set-Flow
  assert.match(studioSrc, /href="\/batch\/"/)
  assert.match(studioSrc, /href="\/batch\/#ai-set-flow"/)
  assert.match(studioSrc, /href="\/bpm-key-detector\/#ai-set-flow"/)
  assert.match(studioSrc, /href="\/pricing\/"/)
  assert.match(contentJson, /\(\/batch\/\)/)
  assert.match(contentJson, /\(\/batch\/#ai-set-flow\)/)
  assert.match(batchPage, /href="\/samples-to-ms\/"/)
  assert.match(setFlowPanel, /href="\/samples-to-ms\/"/)
})
