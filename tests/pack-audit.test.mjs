import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audit, auditCsv, severity } from '../lib/pack-audit.ts'

const one = name => audit([name]).rows[0]

test('reads explicit tempo and consistent key tags, not prefixes or takes', () => {
  const row = one('Velvet_96BPM_8A_Am.wav')
  assert.deepEqual([row.bpm, row.key, row.camelot, row.openKey, row.issues], [96, 'Am', '8A', '1m', []])
  assert.equal(row.suggested, row.original)
  assert.equal(one('A_03_96BPM_1d_C_major.mp3').suggested, 'A_03_96BPM_8B_C.mp3')
  assert.equal(one('Air_89.125bpm_E♭minor.wav').suggested, 'Air_89.125BPM_2A_Ebm.wav')
  assert.equal(one('Air_1BPM_AM.wav').key, 'A')
  assert.equal(one('Pad-999BPM-12m.wav').key, 'Dm')
  assert.equal(one('Bass_120BPM_8B.wav').key, 'C')
  assert.equal(one('A_120BPM_Bass.wav').suggested, 'A_Bass_120BPM.wav')
  assert.ok(one('A_120BPM_Bass.wav').issues.includes('unknown_tag'))
})

test('round-trips all Open Key and Camelot pairs', () => {
  const wheel = new Set()
  for (let n = 1; n <= 12; n++) for (const mode of ['d', 'm']) {
    const key = n + mode
    const row = one(`Pad_100BPM_${key}.wav`)
    wheel.add(row.camelot)
    assert.equal(one(`Pad_100BPM_${row.camelot}.wav`).openKey, key)
    assert.equal(one(`Pad_100BPM_${row.key}.wav`).openKey, key)
  }
  assert.equal(wheel.size, 24)
})

for (const [code, names] of Object.entries({
  missing_bpm: ['Kit_03.wav', 'Take_120.wav'],
  bad_bpm: ['Kit_0BPM.wav', 'A_999.001BPM.wav', 'A_12.1234BPM.wav', 'A_-120BPM.wav', 'A_- 120BPM.wav'],
  bpm_range: ['K_90-110BPM.wav', 'Kit_90–110BPM_Am.wav'],
  multi_bpm: ['Kit_90BPM_91BPM.wav'],
  bad_wheel: ['A_99BPM_13A.wav', 'A_99BPM_0m.wav'],
  multi_key: ['K_90BPM_Am_Am.wav', 'Pad_80BPM_8A_8A.mp3'],
  key_conflict: ['Bass_120BPM_8B_Am.wav', 'K_100BPM_8A_1d.wav'],
  bad_ext: ['Pad_120BPM_C.flac', 'NoExtension'],
  missing_name: ['.wav', '120BPM_Am.wav'],
  unsafe_char: ['Kit:Pad_120BPM_C.wav', 'K_120BPM_C.wav.', 'A?B.wav', 'A\x00.wav', 'A\u202e.wav'],
  path: ['../X.wav', 'Folder\\Kick.wav'],
  reserved_device: ['CON.wav', 'Lpt¹.wav', 'aux.part.mp3'],
  mac_metadata: ['._Bass_120BPM_C.wav', '.DS_Store', 'Icon\r'],
  too_long: ['x'.repeat(54) + '_120BPM_Am.wav'],
  bad_length: ['x'.repeat(256) + '.wav'],
})) test(`blocks ${code} without inventing a rename`, () => {
  for (const name of names) {
    const row = one(name)
    assert.ok(row.issues.includes(code), `${name}: ${row.issues}`)
    assert.equal(severity(row), 'error')
    assert.equal(row.suggested, null)
  }
})

test('normalizes whitespace and case, flags M4A and protects device names', () => {
  const row = one('Pad  120bpm am.M4A')
  assert.deepEqual(row.issues.sort(), ['casing', 'check_export', 'spacing'])
  assert.equal(row.suggested, 'Pad_120BPM_8A_Am.m4a')
  assert.equal(one('LPT¹_120BPM_Am.wav').suggested, '_LPT1_120BPM_8A_Am.wav')
  assert.deepEqual(one('Kick_120BPM.wav').issues, ['missing_key'])
  assert.equal(audit(['Kick_120BPM.wav'], false).counts.pass, 1)
})

test('uses original line numbers, Unicode and case folding but distinguishes extensions', () => {
  const names = ['', 'Kick_120BPM.wav', 'KICK_120bpm.WAV', 'Kick_120BPM.mp3', 'Cafe\u0301_120BPM_Am.wav', 'Café_120BPM_Am.wav']
  const { rows, counts } = audit(names)
  assert.deepEqual(rows.map(row => row.group), [2, 2, null, 5, 5])
  assert.deepEqual(counts, { pass: 0, warn: 5, error: 0, collisionGroups: 2 })
  assert.equal(one(names[2]).suggested, 'KICK_120BPM.wav')
  const invalid = audit(['Kick_120BPM.wav', 'Kick_120BPM.wav. '])
  assert.equal(invalid.counts.collisionGroups, 1)
  assert.equal(invalid.counts.error, 1)
})

test('equivalent keys collide; filters or previous runs cannot affect suffixes', () => {
  const names = ['Pad_120BPM_Dbmaj.mp3', 'Pad_120BPM_C#maj.mp3']
  assert.deepEqual(audit(names).rows.map(row => [row.group, row.suggested]), [
    [1, 'Pad_120BPM_3B_Db.mp3'], [1, 'Pad_120BPM_3B_Db_2.mp3'],
  ])
  assert.equal(one(names[1]).suggested, 'Pad_120BPM_3B_Db.mp3')
})

test('does not overwrite another original or a reserved numbered target', () => {
  const rows = audit(['Pad_120BPM_C.wav', 'Pad_120BPM_8B_C.wav', 'Pad_120BPM_8B_C_2.wav']).rows
  assert.equal(rows[0].suggested, 'Pad_120BPM_8B_C_3.wav')
  assert.equal(rows[1].suggested, rows[1].original)
  assert.deepEqual(rows.slice(0, 2).map(row => row.group), [1, 1])
})

test('CSV quotes punctuation and neutralizes formula prefixes including full-width variants', () => {
  const csv = auditCsv(audit(['＝1_120BPM_Am.wav', ' \t+2.wav', 'a,"quote".mp3', '@X.wav']).rows)
  assert.ok(csv.startsWith('\uFEFFrow,original,bpm,key,camelot,issues,suggested\r\n'))
  for (const expected of ["'＝1", "' \t+2", '"a,""quote"".mp3"', "'@X"]) assert.ok(csv.includes(expected))
})

test('500 duplicates are unique; reject 501 as a whole, ignoring pasted blank lines', () => {
  const names = Array(500).fill('Kit_120BPM_Am.wav')
  assert.equal(new Set(audit(['', ...names]).rows.map(row => row.suggested)).size, 500)
  assert.throws(() => audit([...names, 'Kit.wav']), /batch_size/)
  assert.deepEqual(audit([' ', '']).rows, [])
})
