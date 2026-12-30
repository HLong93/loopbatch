// node --experimental-strip-types --test tests/tempo-change.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateTempoChange,
  tempoChangeDefaults,
  validateTempoChangeField,
} from '../lib/tempo-change.ts'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import tempoContent from '../content/tempo-change-calculator.json' with { type: 'json' }
import loopLengthContent from '../content/loop-length-calculator.json' with { type: 'json' }

test('100 -> 120 BPM for 30 s produces exact playback rate, speed change, length and duration', () => {
  const res = calculateTempoChange(tempoChangeDefaults)
  assert.ok(res)
  assert.equal(res.playbackRatePercent, '120%')
  assert.equal(res.playbackRateMultiplier, '1.2x')
  assert.equal(res.speedChange, '+20%')
  assert.equal(res.lengthPercent, '83.33%')
  assert.equal(res.newDuration, '25 s')
  assert.deepEqual(
    res.rows.map(r => [r.id, r.value, r.secondary ?? null]),
    [
      ['playback-rate', '120%', '1.2x'],
      ['speed-change', '+20%', null],
      ['length', '83.33%', null],
      ['new-duration', '25 s', null],
    ],
  )
})

test('pitch shift is hidden in pitch-preserving mode and shown (+3.16 st) only in varispeed mode', () => {
  const preserving = calculateTempoChange({ ...tempoChangeDefaults, stretchMode: 'pitch-preserving' })
  assert.ok(preserving)
  assert.equal(preserving.pitchShift, null)
  assert.equal(preserving.rows.some(r => r.id === 'pitch'), false)
  assert.equal(preserving.rows.some(r => r.value.includes('st') || r.label.toLowerCase().includes('pitch')), false)

  const varispeed = calculateTempoChange({ ...tempoChangeDefaults, stretchMode: 'varispeed' })
  assert.ok(varispeed)
  assert.equal(varispeed.pitchShift, '+3.16 st')
  const pitchRow = varispeed.rows.find(r => r.id === 'pitch')
  assert.deepEqual(pitchRow, {
    id: 'pitch',
    label: 'Pitch (varispeed only)',
    value: '+3.16 st',
    highlighted: false,
  })
})

test('editor-field selector highlights exactly one matching output row', () => {
  for (const editorField of ['playback-rate', 'speed-change', 'length']) {
    const res = calculateTempoChange({ ...tempoChangeDefaults, editorField })
    assert.ok(res)
    const highlighted = res.rows.filter(r => r.highlighted)
    assert.equal(highlighted.length, 1)
    assert.equal(highlighted[0].id, editorField)
    assert.equal(res.highlightedRow.id, editorField)
  }
})

test('BPM <= 0, duration <= 0, or malformed inputs yield no result and report field errors', () => {
  for (const bad of ['0', '0.0', '-1', '-120', '', ' ', 'abc', 'NaN', 'Infinity', '1e2']) {
    assert.ok(validateTempoChangeField('source', bad))
    assert.ok(validateTempoChangeField('target', bad))
    assert.ok(validateTempoChangeField('duration', bad))
    assert.equal(calculateTempoChange({ ...tempoChangeDefaults, source: bad }), null)
    assert.equal(calculateTempoChange({ ...tempoChangeDefaults, target: bad }), null)
    assert.equal(calculateTempoChange({ ...tempoChangeDefaults, duration: bad }), null)
  }
})

test('slower and unchanged tempos format signed speed and varispeed pitch without -0', () => {
  const slower = calculateTempoChange({
    source: '120',
    target: '100',
    duration: '30',
    editorField: 'speed-change',
    stretchMode: 'varispeed',
  })
  assert.ok(slower)
  assert.equal(slower.playbackRatePercent, '83.33%')
  assert.equal(slower.speedChange, '-16.67%')
  assert.equal(slower.lengthPercent, '120%')
  assert.equal(slower.newDuration, '36 s')
  assert.equal(slower.pitchShift, '-3.16 st')

  const same = calculateTempoChange({
    source: '120',
    target: '120',
    duration: '30',
    editorField: 'length',
    stretchMode: 'varispeed',
  })
  assert.ok(same)
  assert.equal(same.playbackRatePercent, '100%')
  assert.equal(same.playbackRateMultiplier, '1x')
  assert.equal(same.speedChange, '0%')
  assert.equal(same.lengthPercent, '100%')
  assert.equal(same.newDuration, '30 s')
  assert.equal(same.pitchShift, '0 st')
})

test('HLO-600 metadata updated on /tempo-change-calculator/ while /loop-length-calculator/ stays unchanged', () => {
  const tempoRoute = siteConfig.routes.find(r => r.path === '/tempo-change-calculator/')
  assert.equal(tempoRoute.title, 'Tempo Change Calculator: BPM to Speed % & Duration')
  assert.equal(
    tempoRoute.description,
    'Enter the original BPM, target BPM and clip length. See the playback rate, speed change and new duration, plus the pitch shift for varispeed.',
  )
  assert.equal(tempoContent.title, tempoRoute.title)
  assert.equal(tempoContent.description, tempoRoute.description)
  assert.equal(tempoContent.h1, 'Calculate Speed and Duration from Two BPM Values')
  assert.equal(tempoContent.schema.name, tempoRoute.title)
  assert.equal(tempoContent.schema.description, tempoRoute.description)

  const loopRoute = siteConfig.routes.find(r => r.path === '/loop-length-calculator/')
  assert.equal(loopRoute.title, 'Loop Length Calculator | LoopBatch')
  assert.equal(
    loopRoute.description,
    'Calculate seconds from bars and tempo in 4/4, 3/4 or 6/8, or find the BPM from a measured loop length.',
  )
  assert.equal(loopLengthContent.title, 'Loop Length Calculator | LoopBatch')
  assert.equal(loopLengthContent.h1, 'Loop Length Calculator')
})
