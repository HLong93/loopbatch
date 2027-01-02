// node --experimental-strip-types --test tests/hlo-1464-golden-ctr.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import loopContent from '../content/loop-length-calculator.json' with { type: 'json' }
import tempoContent from '../content/tempo-change-calculator.json' with { type: 'json' }
import mp3Content from '../content/mp3-bpm-calculator.json' with { type: 'json' }

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('HLO-1464 golden-keyword Titles (<= 60) and Meta Descriptions (<= 158) across the 3 LoopBatch CTR routes', () => {
  const expected = [
    [
      '/loop-length-calculator/',
      loopContent,
      'Loop Length & Song Time Calculator by BPM | LoopBatch',
      'Measure loop length in seconds or calculate full song time (m:ss) from bars and BPM in 4/4, 3/4, or 6/8. Recover BPM from trimmed clips free in your browser.',
      'Loop Length & Song Time Calculator',
    ],
    [
      '/tempo-change-calculator/',
      tempoContent,
      'Tempo Calculator: BPM to Speed %, Length & Pitch | LoopBatch',
      'Convert original and target BPM into exact playback rate, speed %, new duration, and varispeed semitones. Plan DAW stretches or DJ pitch shifts free locally.',
      'Tempo Calculator: BPM to Speed %, Duration & Pitch',
    ],
    [
      '/mp3-bpm-calculator/',
      mp3Content,
      'MP3 BPM Calculator: Find Song Tempo Locally | LoopBatch',
      'Drop an MP3, WAV, or M4A to detect BPM locally in your browser with zero uploads. Check half/double-time free, or batch-tag 50 loops ($4.99 once).',
      'MP3 BPM Calculator (Zero Uploads)',
    ],
  ]

  for (const [routePath, content, title, description, h1] of expected) {
    const route = siteConfig.routes.find((r) => r.path === routePath)
    assert.ok(route, `missing route ${routePath}`)
    assert.equal(route.title, title)
    assert.equal(route.description, description)
    assert.equal(content.title, title)
    assert.equal(content.description, description)
    assert.equal(content.h1, h1)
    assert.ok([...title].length <= 60, `${routePath} title exceeds 60 chars (${[...title].length})`)
    assert.ok([...description].length <= 158, `${routePath} desc exceeds 158 chars (${[...description].length})`)
  }
})

test('HLO-1464 worked math micro-strips, $4.99 one-time batch pain hooks, and / -> /mp3-bpm-calculator/ consolidation link', () => {
  const homeTsx = read('../components/native/HomePage.tsx')
  assert.ok(homeTsx.includes('Checking a full-length MP3 track?'))
  assert.ok(homeTsx.includes('href="/mp3-bpm-calculator/"'))

  const loopTsx = read('../components/native/LoopLengthCalculator.tsx')
  assert.ok(loopTsx.includes('352,800 frames at 44.1 kHz'))
  assert.ok(loopTsx.includes('Done measuring one loop? Stop renaming a 40-file sample pack by hand.'))
  assert.ok(loopTsx.includes('$4.99 one-time, no subscription'))
  assert.ok(loopTsx.includes('Try 3 loops free in Batch Rename'))

  const musicTsx = read('../components/native/MusicCalculator.tsx')
  assert.ok(musicTsx.includes('-7.81% speed (1.0847x length) and -1.41 semitones in varispeed'))

  const topFunnelTs = read('../lib/top-calc-pro-funnel.ts')
  assert.ok(topFunnelTs.includes('Prepping a full stem folder or DJ loop crate before loading your DAW?'))
  assert.ok(topFunnelTs.includes('Unlock 50-loop Pro ($4.99 once)'))

  const mp3Tsx = read('../components/native/Mp3BpmCalculatorPage.tsx')
  assert.ok(mp3Tsx.includes('Works on CBR and VBR MP3 files locally.'))
  assert.ok(mp3Tsx.includes('One MP3 checked free. Have a folder of 20 to 50 loops waiting for BPM and Key tags?'))
  assert.ok(mp3Tsx.includes('Free ($0, no account)'))
  assert.ok(mp3Tsx.includes('LoopBatch Pro ($4.99 one-time)'))
  assert.ok(mp3Tsx.includes('50 loops / 64 MB per batch'))

  // Strict pricing redline (zero $12) & zero banned AI clichés
  const bannedAiRe = /\b(?:delve|revolutionize|unlock the power|game[- ]changer|seamless(?:ly)?|elevate|supercharge|streamline|effortless(?:ly)?|unleash)\b/i
  for (const rel of [
    '../content/loop-length-calculator.json',
    '../content/tempo-change-calculator.json',
    '../content/mp3-bpm-calculator.json',
    '../components/native/HomePage.tsx',
    '../components/native/LoopLengthCalculator.tsx',
    '../components/native/MusicCalculator.tsx',
    '../components/native/Mp3BpmCalculatorPage.tsx',
    '../lib/top-calc-pro-funnel.ts',
  ]) {
    const src = read(rel)
    assert.equal(/\$\s*12(?:\.00)?\b/.test(src), false, `${rel} must never contain $12`)
    assert.equal(bannedAiRe.test(src), false, `${rel} contains banned AI cliché wording`)
  }
})
