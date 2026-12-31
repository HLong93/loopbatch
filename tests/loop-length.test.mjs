// node --experimental-strip-types --test tests/loop-length.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  LOOP_BATCH_MAX_FILE_MB,
  LOOP_BATCH_MAX_SECONDS,
  LOOP_FREE_MAX_LOOPS,
  LOOP_PRO_MAX_LOOPS,
  LOOP_PRO_MAX_TOTAL_MB,
  LOOP_PRO_PRICE,
  calculateLoopLength,
  fourBarExampleInput,
  getLoopMeter,
  isBatchShortLoop,
  loopLengthDefaults,
  switchLoopLengthMode,
  validateLoopLengthField,
} from '../lib/loop-length.ts'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import loopLengthContent from '../content/loop-length-calculator.json' with { type: 'json' }

test('default 4/4 4 bars @ 120 BPM equals 8 s, reverse recovers 120 BPM, and qualifies for free batch', () => {
  const forward = calculateLoopLength(loopLengthDefaults)
  assert.ok(forward)
  assert.equal(forward.beats, 16)
  assert.equal(forward.durationValue, '8')
  assert.equal(forward.durationText, '8 s')
  assert.equal(forward.primaryLabel, 'Loop length')
  assert.equal(forward.primaryValue, '8 s')
  assert.equal(forward.meter.signature, '4/4')
  assert.equal(forward.meter.beatUnit, 'Quarter note')
  assert.equal(forward.batchEligible, true)
  assert.equal(forward.eligibility, 'eligible')

  const reversedInput = switchLoopLengthMode(loopLengthDefaults, 'reverse')
  assert.equal(reversedInput.mode, 'reverse')
  assert.equal(reversedInput.seconds, '8')

  const reverse = calculateLoopLength(reversedInput)
  assert.ok(reverse)
  assert.equal(reverse.beats, 16)
  assert.equal(reverse.tempoValue, '120')
  assert.equal(reverse.tempoText, '120 BPM')
  assert.equal(reverse.primaryLabel, 'Tempo')
  assert.equal(reverse.primaryValue, '120 BPM')
  assert.equal(reverse.batchEligible, true)
})

test('4/4 42 bars @ 128 BPM equals 78.75 s, reverse recovers 128 BPM, and routes to detector instead of batch', () => {
  const forwardInput = { ...loopLengthDefaults, mode: 'forward', meter: '4', bars: '42', bpm: '128' }
  const forward = calculateLoopLength(forwardInput)
  assert.ok(forward)
  assert.equal(forward.beats, 168)
  assert.equal(forward.durationValue, '78.75')
  assert.equal(forward.durationText, '78.75 s')
  assert.equal(forward.primaryValue, '78.75 s')
  assert.equal(forward.batchEligible, false)
  assert.equal(forward.eligibility, 'too_long')

  const switched = switchLoopLengthMode(forwardInput, 'reverse')
  assert.equal(switched.mode, 'reverse')
  assert.equal(switched.seconds, '78.75')

  const reverse = calculateLoopLength(switched)
  assert.ok(reverse)
  assert.equal(reverse.beats, 168)
  assert.equal(reverse.tempoValue, '128')
  assert.equal(reverse.tempoText, '128 BPM')
  assert.equal(reverse.primaryValue, '128 BPM')
  assert.equal(reverse.durationValue, '78.75')
  assert.equal(reverse.batchEligible, false)
  assert.equal(reverse.eligibility, 'too_long')

  const roundTrip = switchLoopLengthMode(switched, 'forward')
  assert.equal(roundTrip.mode, 'forward')
  assert.equal(roundTrip.bpm, '128')
  assert.equal(calculateLoopLength(roundTrip)?.durationText, '78.75 s')
})

test('6/8 regresses to original dotted-quarter algorithm (2 beats/bar) with explicit beat unit metadata', () => {
  const meter = getLoopMeter('2')
  assert.equal(meter.signature, '6/8')
  assert.equal(meter.beatsPerBar, 2)
  assert.equal(meter.beatUnit, 'Dotted quarter')
  assert.match(meter.beatUnitDetail, /dotted quarter/i)
  assert.match(meter.tempoLabel, /dotted-quarter/i)
  assert.ok(meter.unitNote && /2 dotted-quarter beats per bar/i.test(meter.unitNote))

  const shortSixEight = calculateLoopLength({
    mode: 'forward',
    meter: '2',
    bars: '4',
    bpm: '120',
    seconds: '4',
  })
  assert.ok(shortSixEight)
  assert.equal(shortSixEight.beats, 8)
  assert.equal(shortSixEight.durationText, '4 s')
  assert.equal(shortSixEight.batchEligible, true)

  const reverseSixEight = calculateLoopLength({
    mode: 'reverse',
    meter: '2',
    bars: '4',
    bpm: '120',
    seconds: '4',
  })
  assert.ok(reverseSixEight)
  assert.equal(reverseSixEight.beats, 8)
  assert.equal(reverseSixEight.tempoText, '120 BPM')
  assert.equal(reverseSixEight.batchEligible, true)

  const longSixEight = calculateLoopLength({
    mode: 'forward',
    meter: '2',
    bars: '42',
    bpm: '128',
    seconds: '8',
  })
  assert.ok(longSixEight)
  assert.equal(longSixEight.beats, 84)
  assert.equal(longSixEight.durationText, '39.375 s')
  assert.equal(longSixEight.batchEligible, false)
})

test('3/4 time signature and #four-bar-example reverse calculation match original formulas', () => {
  const threeFour = calculateLoopLength({
    mode: 'forward',
    meter: '3',
    bars: '4',
    bpm: '120',
    seconds: '6',
  })
  assert.ok(threeFour)
  assert.equal(threeFour.beats, 12)
  assert.equal(threeFour.durationText, '6 s')
  assert.equal(threeFour.meter.beatUnit, 'Quarter note')
  assert.equal(threeFour.batchEligible, true)

  const fourBar = calculateLoopLength(fourBarExampleInput)
  assert.ok(fourBar)
  assert.equal(fourBar.beats, 16)
  assert.equal(fourBar.tempoText, '127.500199 BPM')
  assert.equal(fourBar.durationText, '7.5294 s')
  assert.equal(fourBar.batchEligible, true)
})

test('30-second batch eligibility boundary treats <=30 s as eligible and >30 s as too_long', () => {
  assert.equal(isBatchShortLoop(30), true)
  assert.equal(isBatchShortLoop(30.001), false)
  assert.equal(isBatchShortLoop(0), false)
  assert.equal(isBatchShortLoop(-1), false)

  const exact30 = calculateLoopLength({
    mode: 'forward',
    meter: '4',
    bars: '15',
    bpm: '120',
    seconds: '30',
  })
  assert.ok(exact30)
  assert.equal(exact30.durationText, '30 s')
  assert.equal(exact30.batchEligible, true)

  const over30 = calculateLoopLength({
    mode: 'forward',
    meter: '4',
    bars: '16',
    bpm: '120',
    seconds: '32',
  })
  assert.ok(over30)
  assert.equal(over30.durationText, '32 s')
  assert.equal(over30.batchEligible, false)

  const reverseJustOver = calculateLoopLength({
    mode: 'reverse',
    meter: '4',
    bars: '15',
    bpm: '120',
    seconds: '30.01',
  })
  assert.ok(reverseJustOver)
  assert.equal(reverseJustOver.batchEligible, false)
})

test('invalid inputs report errors and return null without offering batch handoff', () => {
  for (const badBars of ['0', '-4', '1.5', '', ' ', 'abc', '100001', '1e2']) {
    assert.ok(validateLoopLengthField('bars', badBars))
    assert.equal(calculateLoopLength({ ...loopLengthDefaults, bars: badBars }), null)
  }
  for (const badBpm of ['0', '0.0001', '-120', '', ' ', 'abc', '1001', '1e2']) {
    assert.ok(validateLoopLengthField('bpm', badBpm))
    assert.equal(calculateLoopLength({ ...loopLengthDefaults, mode: 'forward', bpm: badBpm }), null)
  }
  for (const badSeconds of ['0', '0.0001', '-8', '', ' ', 'abc', '86401', '1e2']) {
    assert.ok(validateLoopLengthField('seconds', badSeconds))
    assert.equal(calculateLoopLength({ ...loopLengthDefaults, mode: 'reverse', seconds: badSeconds }), null)
  }
})

test('HLO-719 metadata, pricing redline, limits, and privacy/tracking invariants hold', () => {
  const route = siteConfig.routes.find(r => r.path === '/loop-length-calculator/')
  assert.ok(route)
  assert.equal(route.title, 'Bars to Seconds Calculator by BPM | LoopBatch')
  assert.equal(loopLengthContent.title, 'Bars to Seconds Calculator by BPM | LoopBatch')
  assert.equal(loopLengthContent.schema.name, 'Bars to Seconds Calculator by BPM | LoopBatch')
  assert.equal(loopLengthContent.description, route.description)
  assert.equal(loopLengthContent.schema.description, route.description)
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65)
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165)

  assert.equal(LOOP_BATCH_MAX_SECONDS, 30)
  assert.equal(LOOP_BATCH_MAX_FILE_MB, 8)
  assert.equal(LOOP_FREE_MAX_LOOPS, 3)
  assert.equal(LOOP_PRO_MAX_LOOPS, 50)
  assert.equal(LOOP_PRO_MAX_TOTAL_MB, 64)
  assert.equal(LOOP_PRO_PRICE, '$4.99')

  const componentSource = readFileSync(new URL('../components/native/LoopLengthCalculator.tsx', import.meta.url), 'utf8')
  const contentText = JSON.stringify(loopLengthContent)
  assert.equal(componentSource.includes('$12'), false)
  assert.equal(contentText.includes('$12'), false)
  assert.equal(componentSource.includes('Rename up to 3 loops free'), true)
  assert.equal(componentSource.includes('href="/batch/"'), true)
  assert.equal(componentSource.includes('href="/bpm-key-detector/"'), true)
  assert.equal(componentSource.includes('href="/pricing/"'), true)
  assert.equal(componentSource.includes('data-clarity-mask="true"'), true)

  // No cookies, storage, cross-page query-param linkage, forms, or new tracking calls.
  assert.equal(/document\.cookie|localStorage|sessionStorage|track\(|count\(|<form\b|href="\/batch\/\?|href="\/bpm-key-detector\/\?|href="\/pricing\/\?/i.test(componentSource), false)
})
