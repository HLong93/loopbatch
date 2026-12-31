// node --experimental-strip-types --test tests/confirm-batch-handoff.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PRO_MAX_FILE_BYTES } from '../lib/pro-pack.ts'
import {
  CONFIRM_BATCH_HREF,
  CONFIRM_BATCH_LINK_TEXT,
  CONFIRM_BATCH_MAX_FILE_BYTES,
  CONFIRM_BATCH_MAX_SECONDS,
  CONFIRM_BATCH_NOTE_TEXT,
  isEligibleForConfirmBatchHandoff,
} from '../lib/confirm-batch-handoff.ts'

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8')

const validConfirmedOwnLoop = {
  confirmed: true,
  isSample: false,
  hasResult: true,
  working: false,
  hasError: false,
  bpm: 120,
  fileName: 'own_8s_loop.wav',
  fileSizeBytes: 352_844,
  durationSeconds: 8,
}

test('HLO-771: confirmed own short WAV/MP3/M4A within 30s and 8 MB qualifies for free batch handoff', () => {
  assert.equal(isEligibleForConfirmBatchHandoff(validConfirmedOwnLoop), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileName: 'CLIP.WAV' }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileName: 'clip.mp3' }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileName: 'clip.m4a' }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, bpm: 128.5 }), true)
})

test('HLO-771: 30s duration and 8 MB size boundaries accept exact equality and reject over-limit', () => {
  assert.equal(CONFIRM_BATCH_MAX_SECONDS, 30)
  assert.equal(CONFIRM_BATCH_MAX_FILE_BYTES, PRO_MAX_FILE_BYTES)
  assert.equal(CONFIRM_BATCH_MAX_FILE_BYTES, 8_000_000)

  // Duration boundary: <= 30s eligible, > 30s rejected
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 29.999 }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30 }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30.000001 }), false)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30.001 }), false)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30.1 }), false)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 31 }), false)

  // Size boundary: <= 8,000,000 B eligible, > 8,000,000 B rejected
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes: 1 }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes: 7_999_999 }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes: 8_000_000 }), true)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes: 8_000_001 }), false)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes: 8 * 1024 * 1024 }), false)

  // Combined exact boundary passes; exceeding either limit rejects
  assert.equal(
    isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30, fileSizeBytes: 8_000_000 }),
    true,
  )
  assert.equal(
    isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30, fileSizeBytes: 8_000_001 }),
    false,
  )
  assert.equal(
    isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds: 30.001, fileSizeBytes: 8_000_000 }),
    false,
  )
})

test('HLO-771: unconfirmed, sample, manual-only, error, unknown duration/size, and bad format never show handoff', () => {
  // Unconfirmed / after editing BPM
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, confirmed: false }), false)

  // Demo / sample loops (House 124, Trap 140, Funkorama)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, isSample: true }), false)

  // Pure manual entry (no analyzed file result)
  assert.equal(
    isEligibleForConfirmBatchHandoff({
      ...validConfirmedOwnLoop,
      hasResult: false,
      fileName: null,
      fileSizeBytes: null,
      durationSeconds: null,
    }),
    false,
  )

  // Working / error / invalid BPM
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, working: true }), false)
  assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, hasError: true }), false)
  for (const bpm of [0, -120, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, bpm }), false)
  }

  // Unknown or non-positive duration
  for (const durationSeconds of [undefined, null, 0, -0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, durationSeconds }), false)
  }

  // Unknown or non-positive size
  for (const fileSizeBytes of [undefined, null, 0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileSizeBytes }), false)
  }

  // Unsupported or missing filename
  for (const fileName of [undefined, null, '', 'loop.ogg', 'loop.flac', 'loop.txt']) {
    assert.equal(isEligibleForConfirmBatchHandoff({ ...validConfirmedOwnLoop, fileName }), false)
  }
})

test('HLO-771: exact copy, /batch/ target without #pro or transfer, priority order, and redline invariants hold', () => {
  assert.equal(CONFIRM_BATCH_HREF, '/batch/')
  assert.equal(CONFIRM_BATCH_LINK_TEXT, 'More loops? Rename up to 3 free per batch')
  assert.equal(CONFIRM_BATCH_NOTE_TEXT, 'Choose files again. Up to 30 seconds and 8 MB each.')
  assert.equal(CONFIRM_BATCH_HREF.includes('#pro'), false)
  assert.equal(CONFIRM_BATCH_HREF.includes('?'), false)

  const analyzer = read('../components/native/Analyzer.tsx')
  const handoffCss = read('../components/native/analyzer-handoff.css')
  const homePage = read('../components/native/HomePage.tsx')
  const localizedAnalyzer = read('../components/native/LocalizedAnalyzer.tsx')

  // Copy filename & Download remain before the contextual batch handoff in DOM order
  const copyIdx = analyzer.indexOf('Copy filename')
  const downloadIdx = analyzer.indexOf('download-btn')
  const handoffIdx = analyzer.indexOf('data-confirm-batch-handoff')
  assert.ok(copyIdx > 0 && downloadIdx > copyIdx && handoffIdx > downloadIdx)

  // Contextual link renders at most once, strictly gated on showBatchHandoff, with no #pro, no transfer, no new tracking
  assert.equal((analyzer.match(/data-confirm-batch-handoff/g) || []).length, 1)
  assert.equal(analyzer.includes('showBatchHandoff&&<div className="confirm-batch-handoff"'), true)
  assert.equal(/#pro|\$12|localStorage|sessionStorage|document\.cookie|indexedDB|window\.location/i.test(analyzer), false)
  assert.equal(/batch_open|data-shipsite-cta|data-pro-action/i.test(analyzer), false)

  // Scoped CSS keeps focus-visible keyboard indicator and never touches other tools
  assert.match(handoffCss, /\.confirm-batch-link:focus-visible/)
  assert.equal(/\$12/.test(handoffCss), false)

  // Existing general free batch entry remains intact on English homepage; localized analyzer untouched
  assert.equal(homePage.includes('Batch rename 3 loops free'), true)
  assert.equal(localizedAnalyzer.includes('confirm-batch-handoff'), false)
})
