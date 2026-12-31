import test from 'node:test'
import assert from 'node:assert/strict'
import { times, matches, preview } from '../lib/mix-tools.ts'
import { keys } from '../lib/key.ts'

test('120 BPM note lengths, fractional tempo and invalid input',()=>{
 assert.deepEqual(times(120,1),[2000,3000,1333.33])
 assert.deepEqual(times(120,8),[250,375,166.67])
 assert.equal(times(120,64)[0],31.25)
 assert.equal(times(122.5,4)[0],489.8)
 for(const n of [0,-1,NaN,Infinity,401]) assert.equal(times(n,4),null)
})
test('wheel wraps, relative and parallel modes differ for all 24 keys',()=>{
 for(const k of keys){
  const [down,up,relative,parallel]=matches(keys,k)
  assert.equal((up.root-k.root+12)%12,7)
  assert.equal((down.root-k.root+12)%12,5)
  assert.equal(relative.camelot,k.relativeCamelot)
  assert.equal(parallel.root,k.root); assert.notEqual(parallel.m,k.m)
 }
})
test('DAW previews preserve extensions and reject empty names or invalid tempo',()=>{
 assert.equal(preview('Live','Kit:01.Take.wav',122.5),'122.5BPM_Kit_01.Take.wav')
 assert.equal(preview('FL','Kick.aiff',90),'Kick_90BPM.aiff')
 assert.equal(preview('Logic','Room.wav',128),'Room - 128 BPM.wav')
 assert.equal(preview('FL',' ',100),''); assert.equal(preview('FL','a.wav',0),'')
})
