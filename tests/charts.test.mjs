import test from 'node:test'
import assert from 'node:assert/strict'
import {audioSize, convertAudioUnit, delayRows, noteRows, nearestNote} from '../lib/charts.ts'

const pcm = {format:'WAV', rate:48000, bits:24, channels:2}
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-7, `${a} != ${b}`)

test('WAV and AIFF sizes are whole PCM frames; MB and GB are decimal', () => {
  for (const format of ['WAV','AIFF']) for (const bits of [16,24,32]) {
    const spec = {...pcm,format,bits}
    const result = audioSize(spec,3,'min')
    assert.equal(result.bytes,180*48000*2*bits/8)
    assert.equal(result.estimate,false)
    assert.equal(audioSize(spec,result.bytes/1e6,'MB').seconds,180)
    assert.equal(audioSize(spec,result.bytes/1e9,'GB').seconds,180)
  }
  assert.equal(audioSize({...pcm,rate:44100,channels:1,bits:16},1,'s').bytes,88200)
  assert.equal(audioSize(pcm,0.000011,'MB').bytes,6)
  assert.equal(audioSize(pcm,0.0000119,'MB').bytes,6)
  assert.equal(audioSize(pcm,0.000000012,'GB').bytes,12)
  assert.equal(audioSize(pcm,0.000012,'s').bytes,6)
})

test('MP3 uses total stream kbps; FLAC uses a user-supplied share of PCM', () => {
  const mp3 = {format:'MP3',kbps:320}
  assert.deepEqual(audioSize(mp3,180,'s'),{bytes:7200000,seconds:180,estimate:true})
  assert.equal(audioSize({...mp3,kbps:128},0.00096,'GB').seconds,60)
  const flac = {...pcm,format:'FLAC',percent:60}
  assert.deepEqual(audioSize(flac,60,'s'),{bytes:10368000,seconds:60,estimate:true})
  assert.equal(audioSize(flac,10.368,'MB').seconds,60)
})

test('FLAC inverse keeps complete frames at exact percentage boundaries', () => {
  for (const percent of [80,55,62.5,99,1,100]) {
    const spec = {...pcm,format:'FLAC',percent}
    const expected = audioSize(spec,180,'s')
    assert.deepEqual(audioSize(spec,expected.bytes/1e6,'MB'),expected)
    assert.ok(audioSize(spec,(expected.bytes-1)/1e6,'MB').seconds<180)
  }
})

test('switching units preserves the original budget or duration, not the snapped frame count', () => {
  assert.equal(convertAudioUnit(pcm,1,'GB','MB'),1000)
  assert.equal(convertAudioUnit(pcm,1000,'MB','GB'),1)
  assert.equal(convertAudioUnit(pcm,0.000012,'s','min'),0.000012/60)
  assert.equal(convertAudioUnit(pcm,3,'min','MB'),51.84)
  assert.equal(convertAudioUnit(pcm,0.05184,'GB','s'),180)
  assert.equal(convertAudioUnit(pcm,0,'s','MB'),null)
})

test('bad input, sub-frame budgets and unsafe sizes never produce a result', () => {
  for (const value of [NaN,Infinity,0,-1,1e18,1e-14]) assert.equal(audioSize(pcm,value,'MB'),null)
  for (const spec of [{...pcm,rate:0},{...pcm,bits:20},{...pcm,channels:-1},{format:'MP3',kbps:0},
    {...pcm,format:'FLAC',percent:0.5},{...pcm,format:'FLAC',percent:101},{...pcm,format:'FLAC',percent:0}]) assert.equal(audioSize(spec,10,'s'),null)
})

test('all 141 tempos agree with 60000/BPM across straight, dotted and triplet divisions', () => {
  for (const den of [1,2,4,8,16,32,64]) {
    const rows = delayRows(60,200,den)
    assert.equal(rows.length,141)
    rows.forEach(({bpm,times},i)=>{
      assert.equal(bpm,i+60)
      assert.equal(times.length,3)
      ;[1,1.5,2/3].forEach((factor,j)=>assert.ok(Math.abs(+times[j]-240000/bpm/den*factor)<=0.00500001))
    })
  }
  assert.deepEqual(delayRows(120,120,8),[{bpm:120,times:['250','375','166.67']}])
  for (const args of [[59,60,4],[70,201,4],[70,69,4],[60.5,70,4],[60,70,3],[NaN,90,4]]) assert.equal(delayRows(...args),null)
})

test('C0–B8 round trips in both tunings, including enharmonics and the 808 range', () => {
  for (const a4 of [440,432]) {
    const notes = noteRows(a4)
    assert.equal(notes.length,108)
    assert.equal(notes[0].name,'C0')
    assert.equal(notes.at(-1).name,'B8')
    assert.equal(notes[57].hz,a4)
    assert.equal(notes[21].hz,a4/8)
    assert.equal(notes[13].name,'C♯1 / D♭1')
    for (const note of notes) {
      const match = nearestNote(note.hz,a4)
      assert.equal(match.name,note.name)
      close(match.cents,0)
      assert.equal(note.sub,note.hz>=20 && note.hz<=80)
    }
  }
  close(noteRows(440)[0].hz,16.3515978313)
  close(noteRows(440).at(-1).hz,7902.132820098)
})

test('frequency lookup reports signed detuning, rejects invalid and out-of-chart pitches', () => {
  for (const cents of [-23,17]) {
    const match = nearestNote(55*2**(cents/1200),440)
    assert.equal(match.name,'A1')
    close(match.cents,cents)
  }
  for (const hz of [0,-1,NaN,Infinity,10,9000]) assert.equal(nearestNote(hz,440),null)
})
