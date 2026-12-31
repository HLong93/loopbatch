import test from 'node:test'
import assert from 'node:assert/strict'
import { pitch, pulse, lengthAt, rates } from '../lib/loop-tools.ts'

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`)
}

test('octaves: speed follows BPM, stretch follows duration', () => {
  assert.deepEqual(pitch(90, 'semitones', 12), {semitones:12, cents:1200, target:180, speed:200, stretch:50})
  assert.deepEqual(pitch(120, 'stretch', 200), {semitones:-12, cents:-1200, target:60, speed:50, stretch:200})
  assert.equal(pitch(120, 'cents', 0).target, 120)
  near(pitch(120, 'target', 135).semitones, 2.0391000173)
  near(pitch(120, 'speed', 125).stretch, 80)
  for (const cents of [-4800,-150.5,0,50,4800]) {
    const result = pitch(123.45, 'cents', cents)
    near(result.target, 123.45 * 2 ** (cents / 1200))
    for (const [unit,value] of Object.entries(result)) near(pitch(123.45, unit, value).cents, cents)
  }
})

test('tempo candidates preserve decimals; genre ranges include both endpoints', () => {
  assert.deepEqual(pulse(87.25).map(x=>x.bpm), [43.625,87.25,174.5])
  for (const bpm of [160,174,180]) assert.ok(pulse(bpm/2)[2].genres.includes('Drum & bass'))
  assert.ok(!pulse(90.5)[2].genres.includes('Drum & bass'))
  assert.ok(pulse(62)[2].genres.includes('House'))
})

test('bars, beats, seconds, ms and samples round-trip at all rates', () => {
  assert.deepEqual(rates, [44100,48000,96000])
  for (const rate of rates) {
    for (const [unit,value] of Object.entries({bars:2,beats:6,seconds:3,ms:3000,samples:rate*3})) {
      assert.deepEqual(lengthAt(120,3,rate,unit,value), {bars:2,beats:6,seconds:3,ms:3000,samples:rate*3,frames:rate*3})
    }
  }
  const loop = lengthAt(128,4,44100,'bars',1)
  near(loop.samples,82687.5)
  assert.equal(loop.frames,82688)
  assert.equal(lengthAt(128,4,44100,'bars',2).frames,165375)
  near(lengthAt(137,4,48000,'samples',1).beats,137/2880000)
  assert.equal(lengthAt(120,4,48000,'beats',0.5).frames,12000)
})

test('decimal half frames round up without nudging values below a tie', () => {
  for (const [unit,value] of [['ms',175],['seconds',0.175],['beats',0.35],['bars',0.0875]]) {
    const result = lengthAt(120,4,44100,unit,value)
    assert.equal(result.frames,7718)
    assert.equal(result.samples,7717.5)
    assert.equal(lengthAt(120,4,44100,unit,value-1e-10).frames,7717)
  }
})

test('reject empty-equivalent, non-finite, out-of-range or fractional frame inputs', () => {
  for (const bad of [0,-1,NaN,Infinity,401]) {
    assert.equal(pulse(bad),null)
    assert.equal(pitch(bad,'target',120),null)
    assert.equal(lengthAt(bad,4,48000,'bars',1),null)
  }
  for (const bad of [0,-1,NaN,Infinity]) {
    for (const unit of ['target','stretch','speed']) assert.equal(pitch(120,unit,bad),null)
    for (const unit of ['bars','beats','seconds','ms','samples']) assert.equal(lengthAt(120,4,48000,unit,bad),null)
  }
  assert.equal(pitch(120,'cents',-4801),null)
  assert.equal(pitch(120,'semitones',49),null)
  assert.equal(lengthAt(120,4,48000,'samples',1.25),null)
  assert.equal(lengthAt(120,4,48000,'samples',Number.MAX_SAFE_INTEGER+1),null)
  assert.equal(lengthAt(120,4,32000,'bars',1),null)
  for (const meter of [0,3.5,17]) assert.equal(lengthAt(120,meter,48000,'bars',1),null)
})
