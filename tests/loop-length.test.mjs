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
  transitionLoopLengthMode,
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
  assert.equal(roundTrip.bars, '42')
  assert.equal(calculateLoopLength(roundTrip)?.durationText, '78.75 s')

  const editedBpm = { ...roundTrip, bpm: '129' }
  const editedResult = calculateLoopLength(editedBpm)
  assert.ok(editedResult)
  assert.equal(editedResult.bars, 42)
  assert.equal(editedResult.beats, 168)
  assert.equal(editedResult.durationText, '78.139535 s')
  assert.equal(editedResult.batchEligible, false)
  assert.equal(editedResult.eligibility, 'too_long')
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
  assert.equal(isBatchShortLoop(29.999), true)
  assert.equal(isBatchShortLoop(30), true)
  assert.equal(isBatchShortLoop(30.000000001), false)
  assert.equal(isBatchShortLoop(30.000001), false)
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

test('HLO-742: 30.000001 s stays over limit after switching direction and 29.999/30/30.001 regress cleanly', () => {
  const cases = [
    { seconds: '29.999', expectedEligible: true },
    { seconds: '30', expectedEligible: true },
    { seconds: '30.000001', expectedEligible: false },
    { seconds: '30.001', expectedEligible: false },
  ]
  const setups = [
    { meter: '4', bars: '1' },
    { meter: '3', bars: '1' },
    { meter: '2', bars: '1' },
    { meter: '4', bars: '4' },
    { meter: '4', bars: '15' },
  ]

  for (const { meter, bars } of setups) {
    for (const { seconds, expectedEligible } of cases) {
      const reverseInput = {
        mode: 'reverse',
        meter,
        bars,
        bpm: '120',
        seconds,
      }
      const reverseResult = calculateLoopLength(reverseInput)
      assert.ok(reverseResult, `reverse result missing for ${meter} ${bars} bars ${seconds}s`)
      assert.equal(
        reverseResult.batchEligible,
        expectedEligible,
        `reverse eligibility wrong for meter=${meter} bars=${bars} seconds=${seconds}`,
      )

      const { nextInput: forwardInput, carryOverNotice } = transitionLoopLengthMode(reverseInput, 'forward')
      assert.equal(carryOverNotice, null)
      assert.equal(forwardInput.mode, 'forward')
      assert.equal(forwardInput.bars, bars)

      const forwardResult = calculateLoopLength(forwardInput)
      assert.ok(forwardResult, `forward result missing after switch for ${meter} ${bars} bars ${seconds}s`)
      assert.equal(
        forwardResult.batchEligible,
        expectedEligible,
        `forward eligibility flipped after switch for meter=${meter} bars=${bars} seconds=${seconds} (bpm=${forwardInput.bpm}, dur=${forwardResult.durationValue})`,
      )
      assert.equal(forwardResult.eligibility, expectedEligible ? 'eligible' : 'too_long')

      const roundTripReverse = switchLoopLengthMode(forwardInput, 'reverse')
      const roundTripResult = calculateLoopLength(roundTripReverse)
      assert.ok(roundTripResult)
      assert.equal(
        roundTripResult.batchEligible,
        expectedEligible,
        `round-trip reverse eligibility flipped for meter=${meter} bars=${bars} seconds=${seconds}`,
      )
    }
  }

  // Forward just below 2*beats (duration > 30 s even when 6-decimal rounding would say 30 s) stays too_long on switch.
  const forwardTinyOver = {
    mode: 'forward',
    meter: '4',
    bars: '1',
    bpm: '7.9999999',
    seconds: '8',
  }
  const tinyOverResult = calculateLoopLength(forwardTinyOver)
  assert.ok(tinyOverResult)
  assert.equal(tinyOverResult.batchEligible, false)
  assert.notEqual(tinyOverResult.durationValue, '30')

  const switchedToReverse = switchLoopLengthMode(forwardTinyOver, 'reverse')
  const reverseTinyOverResult = calculateLoopLength(switchedToReverse)
  assert.ok(reverseTinyOverResult)
  assert.equal(reverseTinyOverResult.batchEligible, false)
})

test('HLO-742: bidirectional switch carrying out-of-range 96000 s or 1200 BPM reports explicit error without backfilling old values', () => {
  // Forward 400 bars @ 1 BPM in 4/4 = 96000 s (> 86400 s max in reverse mode).
  const longForward = {
    mode: 'forward',
    meter: '4',
    bars: '400',
    bpm: '1',
    seconds: '8',
  }
  const longForwardResult = calculateLoopLength(longForward)
  assert.ok(longForwardResult)
  assert.equal(longForwardResult.durationValue, '96000')
  assert.equal(longForwardResult.batchEligible, false)

  const toReverse = transitionLoopLengthMode(longForward, 'reverse')
  assert.equal(toReverse.nextInput.mode, 'reverse')
  assert.equal(toReverse.nextInput.bars, '400')
  assert.equal(toReverse.nextInput.seconds, '96000')
  assert.notEqual(toReverse.nextInput.seconds, '8')
  assert.ok(validateLoopLengthField('seconds', toReverse.nextInput.seconds))
  assert.equal(calculateLoopLength(toReverse.nextInput), null)
  assert.ok(toReverse.carryOverNotice)
  assert.equal(toReverse.carryOverNotice.field, 'seconds')
  assert.equal(toReverse.carryOverNotice.value, '96000')
  assert.equal(toReverse.carryOverNotice.bound, 'above')
  assert.equal(toReverse.carryOverNotice.max, 86400)
  assert.match(toReverse.carryOverNotice.shortError, /96000 s/)
  assert.match(toReverse.carryOverNotice.shortError, /86400 s/)
  assert.match(toReverse.carryOverNotice.message, /96000 s/)
  assert.match(toReverse.carryOverNotice.message, /86400 s/)

  // Reverse 4 bars in 0.8 s in 4/4 = 1200 BPM (> 1000 BPM max in forward mode).
  const fastReverse = {
    mode: 'reverse',
    meter: '4',
    bars: '4',
    bpm: '120',
    seconds: '0.8',
  }
  const fastReverseResult = calculateLoopLength(fastReverse)
  assert.ok(fastReverseResult)
  assert.equal(fastReverseResult.tempoValue, '1200')
  assert.equal(fastReverseResult.batchEligible, true)

  const toForward = transitionLoopLengthMode(fastReverse, 'forward')
  assert.equal(toForward.nextInput.mode, 'forward')
  assert.equal(toForward.nextInput.bars, '4')
  assert.equal(toForward.nextInput.bpm, '1200')
  assert.notEqual(toForward.nextInput.bpm, '120')
  assert.ok(validateLoopLengthField('bpm', toForward.nextInput.bpm))
  assert.equal(calculateLoopLength(toForward.nextInput), null)
  assert.ok(toForward.carryOverNotice)
  assert.equal(toForward.carryOverNotice.field, 'bpm')
  assert.equal(toForward.carryOverNotice.value, '1200')
  assert.equal(toForward.carryOverNotice.bound, 'above')
  assert.equal(toForward.carryOverNotice.max, 1000)
  assert.match(toForward.carryOverNotice.shortError, /1200 BPM/)
  assert.match(toForward.carryOverNotice.shortError, /1000 BPM/)
  assert.match(toForward.carryOverNotice.message, /1200 BPM/)
  assert.match(toForward.carryOverNotice.message, /1000 BPM/)

  // Switching direction from an already-invalid input clears the target field instead of reviving stale defaults.
  const invalidForward = { mode: 'forward', meter: '4', bars: '42', bpm: 'abc', seconds: '8' }
  const switchedFromInvalidForward = switchLoopLengthMode(invalidForward, 'reverse')
  assert.equal(switchedFromInvalidForward.mode, 'reverse')
  assert.equal(switchedFromInvalidForward.bars, '42')
  assert.equal(switchedFromInvalidForward.seconds, '')
  assert.equal(calculateLoopLength(switchedFromInvalidForward), null)

  const invalidReverse = { mode: 'reverse', meter: '4', bars: '42', bpm: '120', seconds: '0' }
  const switchedFromInvalidReverse = switchLoopLengthMode(invalidReverse, 'forward')
  assert.equal(switchedFromInvalidReverse.mode, 'forward')
  assert.equal(switchedFromInvalidReverse.bars, '42')
  assert.equal(switchedFromInvalidReverse.bpm, '')
  assert.equal(calculateLoopLength(switchedFromInvalidReverse), null)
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

test('HLO-719 / HLO-1464 metadata, pricing redline, limits, and privacy/tracking invariants hold', () => {
  const route = siteConfig.routes.find(r => r.path === '/loop-length-calculator/')
  assert.ok(route)
  assert.equal(route.title, 'Loop Length & Song Time Calculator by BPM | LoopBatch')
  assert.equal(loopLengthContent.title, 'Loop Length & Song Time Calculator by BPM | LoopBatch')
  assert.equal(loopLengthContent.schema.name, 'Loop Length & Song Time Calculator by BPM | LoopBatch')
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
  assert.equal(componentSource.includes('useSyncExternalStore'), true)
  assert.equal(componentSource.includes('data-calculator-ready={ready ? \'true\' : \'false\'}'), true)
  assert.equal(componentSource.includes('disabled={!ready}'), true)
  assert.equal(componentSource.includes('Static example'), true)
  assert.equal(componentSource.includes('<noscript>'), true)

  // No cookies, storage, cross-page query-param linkage, forms, or new tracking calls.
  assert.equal(/document\.cookie|localStorage|sessionStorage|track\(|count\(|<form\b|href="\/batch\/\?|href="\/bpm-key-detector\/\?|href="\/pricing\/\?/i.test(componentSource), false)
})
