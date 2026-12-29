// node --experimental-strip-types --test tests/delay-studio.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, delayStudio } from '../lib/delay-studio.ts'

const calc = (bpm = '120', patch = {}) => delayStudio({ ...defaults, bpm, ...patch })
const pair = (selected, bpm) => {
  const { msText, hzText } = calc(bpm, { selected }).selected
  return [msText, hzText]
}

for (const bpm of ['20', '90', '120', '120.125', '128', '140', '174', '300']) {
  test(`${bpm} BPM: all 21 divisions match quarter-note timing and reciprocal frequency`, () => {
    const { cells } = calc(bpm)
    assert.equal(cells.length, 21)
    assert.equal(new Set(cells.map(cell => cell.id)).size, 21)
    const factors = { Straight: 1, Dotted: 1.5, Triplet: 2 / 3 }
    for (const den of [1, 2, 4, 8, 16, 32, 64]) {
      for (const [feel, factor] of Object.entries(factors)) {
        const cell = cells.find(c => c.den === den && c.feel === feel)
        const ms = 60000 / Number(bpm) * 4 / den * factor
        assert.ok(Math.abs(cell.ms - ms) < 1e-9)
        assert.ok(Math.abs(Number(cell.msText) - ms) <= 0.005000001)
        assert.ok(Math.abs(Number(cell.hzText) - 1000 / ms) <= 0.005000001)
        assert.match(cell.msText, /^\d+(?:\.\d{1,2})?$/)
        assert.match(cell.hzText, /^\d+(?:\.\d{1,2})?$/)
      }
    }
  })
}

test('120 BPM: display and clipboard values trim zeros and round exact ties up', () => {
  assert.deepEqual(pair('1-Straight'), ['2000', '0.5'])
  assert.deepEqual(pair('4-Straight'), ['500', '2'])
  assert.deepEqual(pair('8-Dotted'), ['375', '2.67'])
  assert.deepEqual(pair('8-Triplet'), ['166.67', '6'])
  assert.deepEqual(pair('64-Straight'), ['31.25', '32'])
  assert.deepEqual(pair('64-Dotted'), ['46.88', '21.33'])
  assert.deepEqual(pair('64-Triplet'), ['20.83', '48']) // rounded ms would yield 48.01
  assert.deepEqual(pair('1-Dotted', '20'), ['18000', '0.06'])
  assert.deepEqual(pair('64-Triplet', '300'), ['8.33', '120'])
})

test('half- and double-time preserve exact tempo or explain why unavailable', () => {
  const { half, double } = calc()
  assert.deepEqual(half, { bpm: '60', reason: null })
  assert.deepEqual(double, { bpm: '240', reason: null })
  assert.equal(calc(half.bpm).selected.ms, 750)
  assert.equal(calc(double.bpm).selected.ms, 187.5)
  assert.equal(calc('40').half.reason, null)
  assert.equal(calc('150').double.reason, null)
  assert.ok(calc('39.999').half.reason)
  assert.ok(calc('150.001').double.reason)
  assert.equal(calc('120.125').half.bpm, '60.0625')
  assert.ok(calc('120.125').half.reason)
  assert.equal(calc(' １２０.１２５ ').double.bpm, '240.25')
})

test('reverb budgets use unrounded times, off is zero and the range respects total', () => {
  const { reverb, suggestions, preRange } = calc()
  assert.deepEqual(reverb, { pre: '31.25', total: '1000', decay: '968.75', fraction: 1 / 32 })
  assert.deepEqual(suggestions.map(s => [s.pre, s.decay]), [['20.83', '479.17'], ['31.25', '968.75'], ['62.5', '1937.5']])
  assert.equal(calc('174').reverb.decay, '668.1') // 689.66 − 21.55 would yield 668.11
  assert.equal(calc('120', { pre: 'off' }).reverb.decay, '1000')
  assert.equal(preRange, '15.63–62.5 ms')
  assert.equal(calc('20', { total: '1-Dotted' }).preRange, null) // even 1/32 of a beat exceeds 80 ms
  assert.equal(calc('300', { total: '64-Triplet' }).preRange, null)
})

for (const pre of ['2-Straight', '1-Dotted']) {
  test(`invalid pre-delay ${pre} disables only the custom decay`, () => {
    const { reverb, cells, selected } = calc('120', { pre })
    assert.equal(reverb.decay, null)
    assert.equal(cells.length, 21)
    assert.equal(selected.msText, '375')
  })
}

test('reject unknown note or feel rather than substituting a default', () => {
  for (const patch of [{ selected: '128-Dotted' }, { pre: '2-Swing' }, { total: 'off' }]) {
    assert.throws(() => calc('120', patch), RangeError)
  }
})

for (const bpm of ['', ' ', '0', '-20', '19.999', '300.001', '999', '1e2', 'NaN', 'Infinity', '120.0001', '120,5', '120.', '+120', '120 bpm']) {
  test(`reject ${JSON.stringify(bpm)} without returning a stale grid`, () => assert.equal(calc(bpm), null))
}
