import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as tap from '../lib/tap-tempo.ts'
import * as mix from '../lib/mix-tools.ts'
import * as pack from '../lib/pack-audit.ts'
const {audit, maxNames} = pack
import config from '../lib/site-config.json' with {type:'json'}

test('four steady taps give simultaneous scale readings and quarter-note delay', () => {
  const round = [0,500,1000,1500].reduce(tap.advance,tap.emptyRound)
  const reading = tap.estimate(round.intervals)
  assert.equal(reading.stability,'Steady beat')
  assert.deepEqual(tap.tempoScales(reading.bpm),[
    {bpm:60,ms:1000},{bpm:120,ms:500},{bpm:240,ms:250},
  ])
  assert.equal(tap.tempoScales(null),null)
  assert.equal(tap.tempoScales(120.35)[1].bpm,120.4)
  assert.deepEqual(tap.tempoScales(87.25)[2],{bpm:174.5,ms:344})
})

test('ignore contact bounce, flag missed beats, reset on a four-second gap', () => {
  const round = [0,500,1500,2000].reduce(tap.advance,tap.emptyRound)
  assert.equal(tap.advance(round,2124),round)
  assert.equal(tap.estimate(round.intervals).bpm,120)
  assert.match(tap.estimate(round.intervals).stability,/Uneven/)
  assert.deepEqual(tap.advance(round,6000),{count:1,last:6000,intervals:[]})
  assert.equal(tap.estimate([125,125,900,900]).bpm,null)
})

test('match B to the playing deck A, or ride A to B; the two percentages are not inverses by sign', () => {
  const plan = mix.transition(120,'8A',126,'9A')
  assert.equal(plan.pitchB,-4.76)
  assert.equal(plan.pitchA,5)
  assert.equal(plan.energy,'Lift')
  assert.equal(mix.transition(126,'9A',120,'8A').energy,'Ease down')
  assert.equal(mix.transition(120,'8A',120,'8A').energy,'Hold')
  assert.equal(mix.transition(125.5,'8A',125.5,'8A').pitchB,0)
})

test('Camelot wraps on each ring; diagonal steps are not relative keys', () => {
  for (const [a,b,match] of [['12A','1A','Neighbors'],['1B','12B','Neighbors'],['9A','9B','Relative keys'],['1A','1A','Same key'],['2B','3A','Check by ear'],['7A','10A','Check by ear']]) {
    assert.equal(mix.transition(120,a,125,b).match,match)
  }
  for (const bad of ['13A','0B','1D','08A','8','']) assert.equal(mix.transition(120,bad,120,'8A'),null)
  for (const bad of [0,-1,401,NaN,Infinity]) {
    assert.equal(mix.transition(bad,'8A',120,'9A'),null)
    assert.equal(mix.transition(120,'8A',bad,'9A'),null)
  }
})

test('each pack style previews the parsed tags without changing default audit output', () => {
  const names = ['Bass_123.5BPM_8A.wav']
  for (const [style,tags] of [['Live','Am'],['FL','Am_8A'],['Rekordbox','8A'],[undefined,'8A_Am']]) {
    const {rows} = audit(names,true,style)
    assert.equal(rows[0].suggested,`Bass_123.5BPM_${tags}.wav`)
    assert.equal(audit([rows[0].suggested],true,style).rows[0].suggested,rows[0].suggested)
  }
})

test('flag conflicting and missing tags, preserve line numbers and detect collisions after formatting', () => {
  const {rows,counts} = audit(['','Sub_120BPM_Am.wav','Sub_120BPM_8A.wav','Kit_01.wav','Pad_95BPM.wav','Lead_120BPM_8A_C.wav'],true,'Live')
  assert.equal(rows[0].row,2)
  assert.equal(counts.collisionGroups,1)
  assert.equal(rows[1].suggested,'Sub_120BPM_Am_2.wav')
  assert.ok(rows[2].issues.includes('missing_bpm'))
  assert.ok(rows[3].issues.includes('missing_key'))
  assert.ok(rows[4].issues.includes('key_conflict'))
  assert.equal(rows[4].suggested,null)
  assert.throws(()=>audit(Array(maxNames+1).fill('Kit.wav'),true,'FL'),RangeError)
})

test('text preview handles mixed line endings, blank lines and oversized lists without partial results', () => {
  assert.equal(pack.previewNames('', 'Live').rows.length,0)
  const {rows} = pack.previewNames('Kit.wav\r\n\r\nPad_120BPM_Cm.wav\rBass_101BPM_8A.wav','Rekordbox')
  assert.deepEqual(rows.map(r=>r.row),[1,3,4])
  assert.equal(rows[2].suggested,'Bass_101BPM_8A.wav')
  assert.equal(pack.previewNames('a'.repeat(300001),'FL'),null)
  assert.equal(pack.previewNames('Kick.wav\n'.repeat(501),'Live'),null)
  assert.equal(pack.previewNames('Kick.wav\n'.repeat(500),'Live').rows.length,500)
})

for (const slug of ['tap-tempo','dj-transition-planner','sample-pack-naming-validator',
  'audio-file-size-calculator','bpm-delay-chart','note-to-frequency-chart']) {
  test(`${slug} has one indexed canonical, matching WebApplication and discoverable guide URL`, () => {
    const path = `/${slug}/`
    const routes = config.routes.filter(r => r.path === path)
    assert.equal(routes.length,1)
    const [route] = routes
    assert.equal(route.index,true)
    assert.equal(route.canonical,path)
    const page = JSON.parse(readFileSync(new URL(`../content/${route.contentKey}.json`,import.meta.url),'utf8'))
    assert.equal(page.title,route.title)
    assert.equal(page.description,route.description)
    assert.equal(page.schema['@type'],'WebApplication')
    const url = `https://${config.domain}${path}`
    assert.equal(page.schema.url,url)
    assert.equal(readFileSync(new URL('../app/llms.txt/guide.md',import.meta.url),'utf8').split(`](${url})`).length,2)
  })
}
