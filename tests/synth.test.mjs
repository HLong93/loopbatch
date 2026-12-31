import test from 'node:test'
import assert from 'node:assert/strict'
import {syncGrid, cueSheet, timestamp, vinyl} from '../lib/synth.ts'

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`)
test('one LFO cycle per subdivision; decay excludes pre-delay', () => {
  const rows = syncGrid(120, 0.125)
  const quarter = rows.find(r=>r.beats===1)
  assert.equal(quarter.hz,2)
  assert.equal(quarter.ms,500)
  assert.equal(quarter.decay,437.5)
  assert.equal(rows.find(r=>r.beats===0.125).decay,null)
  for (const row of rows) near(row.hz * row.ms,1000)
  assert.equal(syncGrid(0,0),null)
  assert.equal(syncGrid(401,0),null)
})
test('cue boundaries accumulate unrounded quarter-note durations across meters',()=>{
  const rows=cueSheet([[8,120,4],[4,90,3],[1,120,3]])
  assert.deepEqual(rows.map(r=>[r.start,r.end]),[[0,16],[16,24],[24,25.5]])
  near(cueSheet(Array(137).fill([1,137,4])).at(-1).end,240)
  assert.equal(timestamp(59.9999),'01:00.000')
  assert.equal(timestamp(3601.005),'60:01.005')
  for(const data of [[],[[0,90,4]],[[1.2,90,4]],[[1,NaN,4]],[[1,90,0]]]) assert.equal(cueSheet(data),null)
})
test('33⅓ is exact; both RPM directions and inverse fader modes agree',()=>{
  near(vinyl(100,100/3,45,'percent',0).bpm,135)
  near(vinyl(135,45,100/3,'percent',0).bpm,100)
  for(const range of [8,16,50]) for(const percent of [-range,range]) {
    const r=vinyl(120,45,100/3,'percent',percent)
    near(vinyl(120,45,100/3,'bpm',r.bpm).percent,percent)
    near(vinyl(120,45,100/3,'semitones',r.semitones).percent,percent)
  }
  near(vinyl(120,45,45,'percent',-50).semitones,-12)
  assert.equal(vinyl(0,45,45,'percent',0),null)
  assert.equal(vinyl(120,45,45,'bpm',0),null)
  assert.equal(vinyl(120,45,45,'percent',-100),null)
})
