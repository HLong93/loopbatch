import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pricingContent from '../content/pricing.json' with { type: 'json' }
import batchContent from '../content/batch.json' with { type: 'json' }
import { prices } from '../billing/catalog.mjs'
import {
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
  checkPack,
} from '../lib/pro-pack.ts'
import {
  assessBatchAttempt,
  describeBatchProOffer,
  describeFreeLimitNotice,
  formatBatchSize,
} from '../lib/batch-offer.ts'

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8')
const wav = (size, name = 'loop.wav') => ({ name, size })
const wavs = (count, size = 100_000) => Array.from({ length: count }, (_, i) => wav(size, `loop_${i + 1}.wav`))

test('HLO-613 pricing stays strictly $4.99 once with zero $12 regressions across batch & pricing surfaces', () => {
  assert.equal(prices.pro, 499)
  const sources = [
    read('../components/native/ProOffer.tsx'),
    read('../components/native/PricingPage.tsx'),
    read('../components/native/BatchTool.tsx'),
    read('../components/native/BatchPage.tsx'),
    read('../components/native/ProCard.tsx'),
    read('../lib/pro-pack.ts'),
    read('../lib/batch-offer.ts'),
    JSON.stringify(pricingContent),
    JSON.stringify(batchContent),
  ]
  for (const text of sources) {
    assert.equal(/\$12\b/.test(text), false, 'must never display $12 price')
  }
  assert.match(pricingContent.heroText, /\$4\.99 once/)
  assert.match(pricingContent.description, /\$4\.99 once/)
})

test('HLO-613 /batch/ and /pricing/ preserve 3 vs 50 scale, Key/Camelot, CSV, trust anchors, HLO-633 CSS, and audited funnel tags', () => {
  const proOffer = read('../components/native/ProOffer.tsx')
  const pricingPage = read('../components/native/PricingPage.tsx')
  const batchTool = read('../components/native/BatchTool.tsx')
  const css = read('../components/native/batch-pricing.css')

  for (const src of [proOffer, pricingPage]) {
    assert.match(src, /50/)
    assert.match(src, /Camelot/)
    assert.match(src, /mapping\.csv/)
    assert.match(src, /\$4\.99/)
  }

  // Trust anchors: browser-local zero upload + one-time no subscription + Google restore
  assert.match(proOffer, /Zero upload|browser-local/i)
  assert.match(proOffer, /no subscription|no renewal/i)
  assert.match(pricingPage, /Zero audio uploads/i)
  assert.match(pricingPage, /no subscription/i)
  assert.match(pricingPage, /Restore with Google/i)

  // Real validator wiring & inline/post-export surfaces preserved; stale over-promise & false fallback copy gone
  assert.match(batchTool, /bp-limit/)
  assert.match(batchTool, /!rows\.length&&!drawer&&<RenameExample/)
  assert.match(batchTool, /assessBatchAttempt\(/)
  assert.match(batchTool, /describeFreeLimitNotice\(/)
  assert.match(batchTool, /exported=\{exported\}/)
  assert.match(batchTool, /CapacityMeter/)
  assert.equal(/Keep working with 3/.test(batchTool), false)
  assert.equal(/Remove a row/.test(batchTool), false)
  assert.match(proOffer, /describeBatchProOffer\(/)
  assert.equal(/Tag all \$\{/.test(proOffer), false)
  assert.match(proOffer, /Up to 50 loops · 64 MB total/)

  // CSS regressions guarded: spec table clears zebra stripes, mobile /pricing/ surfaces Pro first & keeps $4.99 price single-line on 375px/360px
  assert.match(css, /table\.bp-spec-table tr:nth-child\(even\)\s*\{\s*background:\s*transparent/)
  assert.match(css, /\.bp-bay-pro\s*\{\s*order:\s*-1/)
  assert.match(css, /\.bp-bay \.bp-price-num\s*\{\s*font-size:\s*1\.95rem/)
  assert.match(css, /\.bp-bay \.bp-price-terms\s*\{\s*font-size:\s*0\.84rem/)
  assert.match(css, /\[data-shipsite-paywall\]\.bp-procard \.bp-procard-head strong/)
  assert.equal(pricingContent.sections[1].table.rows[0].cells[1], '3 loops')
  assert.equal(pricingContent.sections[1].table.rows[0].cells[2], '50 loops (16× Free)')

  // Audited Pro funnel attributes stay intact (never double-instrumented with data-shipsite-paywall on ProOffer)
  assert.match(proOffer, /data-pro-action="nav"/)
  assert.match(proOffer, /data-pro-action="buy"/)
  assert.match(proOffer, /data-product="pro"/)
  assert.match(proOffer, /PRO_ANCHOR_VARIANT/)
  assert.match(proOffer, /makeProAnchorFunnel/)
  assert.match(proOffer, /watchProVisibility/)
  assert.match(proOffer, /data-shipsite-google-login="true"/)
  assert.equal(/data-shipsite-paywall/.test(proOffer), false)
})

test('HLO-634 count boundaries (3, 4, 50, 51) match real checkPack validator and never over-promise whole-batch processing', () => {
  // 3 loops: within Free limit & valid under checkPack
  const three = wavs(3)
  assert.doesNotThrow(() => checkPack(three, true))
  const a3 = assessBatchAttempt([], three)
  assert.equal(a3.overFreeLimit, false)
  assert.equal(a3.fitsProMetadata, true)
  assert.equal(a3.totalCount, 3)

  // 4 loops: triggers Free limit, within Pro metadata caps, states real caps without guaranteeing undecoded set
  const four = wavs(4)
  assert.doesNotThrow(() => checkPack(four, true))
  const a4 = assessBatchAttempt([], four)
  assert.equal(a4.overFreeLimit, true)
  assert.equal(a4.fitsProMetadata, true)
  assert.equal(a4.overMaxLoops, false)
  assert.equal(a4.overMaxBytes, false)
  const offer4 = describeBatchProOffer(a4, false)
  assert.equal(offer4.highlighted, true)
  assert.equal(offer4.needsSplit, false)
  assert.match(offer4.heading, /50 loops.*64 MB total/i)
  assert.equal(/Tag all 4 loops in one batch/i.test(offer4.heading + offer4.body), false)

  // 50 loops: exact upper count boundary passes checkPack & fits Pro caps
  const fifty = wavs(PRO_MAX_LOOPS, 500_000)
  assert.doesNotThrow(() => checkPack(fifty, true))
  const a50 = assessBatchAttempt([], fifty)
  assert.equal(a50.overFreeLimit, true)
  assert.equal(a50.fitsProMetadata, true)
  assert.equal(a50.overMaxLoops, false)
  assert.equal(describeBatchProOffer(a50, false).needsSplit, false)

  // 51 loops: rejected by checkPack -> dual-limit split guidance, NEVER promises all 51 in one batch
  const fiftyOne = wavs(PRO_MAX_LOOPS + 1, 50_000)
  assert.throws(() => checkPack(fiftyOne, true), /Choose 1 to 50 loops\./)
  const a51 = assessBatchAttempt([], fiftyOne)
  assert.equal(a51.overFreeLimit, true)
  assert.equal(a51.fitsProMetadata, false)
  assert.equal(a51.overMaxLoops, true)
  assert.equal(a51.overMaxBytes, false)
  const offer51 = describeBatchProOffer(a51, false)
  assert.equal(offer51.needsSplit, true)
  assert.match(offer51.heading, /Split into batches/i)
  assert.match(offer51.heading, /50 loops/i)
  assert.match(offer51.heading, /64 MB total/i)
  assert.match(offer51.body, /51-loop set/i)
  assert.match(offer51.body, /Split/i)
  assert.equal(/Tag all 51/i.test(offer51.heading + offer51.body), false)
  assert.equal(/in one batch/i.test(offer51.heading + offer51.body), false)
})

test('HLO-634 total-byte boundaries (below, equal, above 64 MB, and 10×6,528,044 B = 65,280,440 B) and per-file limits match checkPack', () => {
  // Below 64 MB: 63,999,999 B (7 × 8,000,000 + 7,999,999)
  const below64 = [...wavs(7, PRO_MAX_FILE_BYTES), wav(PRO_MAX_FILE_BYTES - 1, 'loop_8.wav')]
  assert.equal(below64.reduce((n, f) => n + f.size, 0), PRO_MAX_TOTAL_BYTES - 1)
  assert.doesNotThrow(() => checkPack(below64, true))
  const aBelow = assessBatchAttempt([], below64)
  assert.equal(aBelow.fitsProMetadata, true)
  assert.equal(aBelow.overMaxBytes, false)
  assert.equal(formatBatchSize(PRO_MAX_TOTAL_BYTES - 1), '63.9 MB')
  assert.equal(describeBatchProOffer(aBelow, false).needsSplit, false)

  // Equal to 64 MB: 64,000,000 B (8 × 8,000,000 and 10 × 6,400,000)
  for (const exact of [wavs(8, PRO_MAX_FILE_BYTES), wavs(10, 6_400_000)]) {
    assert.equal(exact.reduce((n, f) => n + f.size, 0), PRO_MAX_TOTAL_BYTES)
    assert.doesNotThrow(() => checkPack(exact, true))
    const aExact = assessBatchAttempt([], exact)
    assert.equal(aExact.fitsProMetadata, true)
    assert.equal(aExact.overMaxBytes, false)
    assert.equal(describeBatchProOffer(aExact, false).needsSplit, false)
  }
  assert.equal(formatBatchSize(PRO_MAX_TOTAL_BYTES), '64 MB')

  // Above 64 MB by 1 byte: 64,000,001 B
  const above64By1 = [...wavs(8, PRO_MAX_FILE_BYTES), wav(1, 'tiny.wav')]
  assert.equal(above64By1.reduce((n, f) => n + f.size, 0), PRO_MAX_TOTAL_BYTES + 1)
  assert.throws(() => checkPack(above64By1, true), /Keep the whole batch under 64 MB\./)
  const aAbove1 = assessBatchAttempt([], above64By1)
  assert.equal(aAbove1.fitsProMetadata, false)
  assert.equal(aAbove1.overMaxBytes, true)
  assert.equal(formatBatchSize(PRO_MAX_TOTAL_BYTES + 1), 'over 64 MB')
  const offerAbove1 = describeBatchProOffer(aAbove1, false)
  assert.equal(offerAbove1.needsSplit, true)
  assert.match(offerAbove1.heading, /50 loops.*64 MB total/i)
  assert.match(offerAbove1.body, /over 64 MB/i)
  assert.match(offerAbove1.body, /Split/i)

  // Exact QA repro: 10 loops × 6,528,044 B = 65,280,440 B
  const repro65mb = wavs(10, 6_528_044)
  assert.equal(repro65mb.reduce((n, f) => n + f.size, 0), 65_280_440)
  assert.throws(() => checkPack(repro65mb, true), /Keep the whole batch under 64 MB\./)
  const a65 = assessBatchAttempt([], repro65mb)
  assert.equal(a65.overMaxLoops, false)
  assert.equal(a65.overMaxBytes, true)
  assert.equal(a65.fitsProMetadata, false)
  const offer65 = describeBatchProOffer(a65, false)
  assert.equal(offer65.needsSplit, true)
  assert.match(offer65.heading, /Split into batches/i)
  assert.match(offer65.heading, /50 loops.*64 MB total/i)
  assert.match(offer65.body, /65\.3 MB/)
  assert.match(offer65.body, /64 MB/i)
  assert.match(offer65.body, /Split/i)
  assert.equal(/Tag all 10/i.test(offer65.heading + offer65.body), false)
  assert.equal(/in one batch/i.test(offer65.heading + offer65.body), false)

  // Combined overflow: 51 loops AND > 64 MB total
  const bothOver = wavs(51, 2_000_000)
  const aBoth = assessBatchAttempt([], bothOver)
  assert.equal(aBoth.overMaxLoops, true)
  assert.equal(aBoth.overMaxBytes, true)
  assert.equal(aBoth.fitsProMetadata, false)
  const offerBoth = describeBatchProOffer(aBoth, false)
  assert.equal(offerBoth.needsSplit, true)
  assert.match(offerBoth.body, /both Pro per-batch limits/i)

  // Per-file limit: 8,000,001 B single file inside 4-file set (< 64 MB total) -> rejected & flags 8 MB per-file limit
  const overSingle = [...wavs(3, 10_000), wav(PRO_MAX_FILE_BYTES + 1, 'huge.wav')]
  assert.throws(() => checkPack(overSingle, true), /up to 8 MB each/)
  const aSingle = assessBatchAttempt([], overSingle)
  assert.equal(aSingle.overMaxLoops, false)
  assert.equal(aSingle.overMaxBytes, false)
  assert.equal(aSingle.oversizedFileCount, 1)
  assert.equal(aSingle.fitsProMetadata, false)
  const offerSingle = describeBatchProOffer(aSingle, false)
  assert.equal(offerSingle.needsSplit, false)
  assert.match(offerSingle.heading, /per-file limits/i)
  assert.match(offerSingle.body, /1 file exceeds 8 MB/i)
  assert.match(offerSingle.body, /Trim or replace/i)

  // Unsupported extension & empty file inside 4-file set -> rejected
  const badFiles = [...wavs(2, 10_000), wav(0, 'empty.wav'), wav(10_000, 'track.flac')]
  assert.throws(() => checkPack(badFiles, true), /WAV, MP3 or M4A/)
  const aBad = assessBatchAttempt([], badFiles)
  assert.equal(aBad.fitsProMetadata, false)
  assert.equal(aBad.emptyFileCount, 1)
  assert.equal(aBad.unsupportedFileCount, 1)
  const offerBad = describeBatchProOffer(aBad, false)
  assert.match(offerBad.body, /1 file is empty/i)
  assert.match(offerBad.body, /not WAV, MP3, or M4A/i)
})

test('HLO-634 existing-row appends & stateful Free fallback copy never claim 3 kept rows or advise removing a row', () => {
  // Empty + 4: 0 rows kept -> prompt re-picking up to 3, never "Keep working with 3" or "Remove a row"
  const empty4 = assessBatchAttempt([], wavs(4))
  const noticeEmpty4 = describeFreeLimitNotice(empty4, true)
  assert.match(noticeEmpty4.heading, /You selected 4 loops/i)
  assert.match(noticeEmpty4.body, /No files were added/i)
  assert.match(noticeEmpty4.body, /Choose up to 3 loops/i)
  assert.equal(noticeEmpty4.dismissLabel, 'Choose up to 3 instead')
  assert.equal(/Keep working with 3|Remove a row/i.test(noticeEmpty4.heading + noticeEmpty4.body + noticeEmpty4.dismissLabel), false)

  // 2 existing + 1 incoming = 3: stays inside Free limit
  const twoPlusOne = assessBatchAttempt(wavs(2), wavs(1))
  assert.equal(twoPlusOne.overFreeLimit, false)
  assert.equal(twoPlusOne.totalCount, 3)

  // 2 existing + 2 incoming = 4: keeps 2 loaded, 1 free slot left, dismiss says "Keep my 2 loops"
  const twoPlusTwo = assessBatchAttempt(wavs(2), wavs(2))
  assert.equal(twoPlusTwo.existingCount, 2)
  assert.equal(twoPlusTwo.remainingFreeSlots, 1)
  assert.equal(twoPlusTwo.totalCount, 4)
  assert.equal(twoPlusTwo.fitsProMetadata, true)
  const notice2p2 = describeFreeLimitNotice(twoPlusTwo, true)
  assert.match(notice2p2.heading, /Adding 2 more would make 4 loops/i)
  assert.match(notice2p2.body, /Your 2 loops stay loaded \(1 free slot left\)/i)
  assert.match(notice2p2.body, /Add up to 1 more free/i)
  assert.equal(notice2p2.dismissLabel, 'Keep my 2 loops')
  assert.equal(/Keep working with 3|Remove a row/i.test(notice2p2.heading + notice2p2.body + notice2p2.dismissLabel), false)

  // 1 existing + 3 incoming = 4: keeps 1 loaded, 2 free slots left
  const onePlusThree = assessBatchAttempt(wavs(1), wavs(3))
  const notice1p3 = describeFreeLimitNotice(onePlusThree, true)
  assert.match(notice1p3.body, /Your 1 loop stays loaded \(2 free slots left\)/i)
  assert.equal(notice1p3.dismissLabel, 'Keep my 1 loop')
  assert.equal(/Remove a row/i.test(notice1p3.body), false)

  // 3 existing + 1 dropped = 4: keeps all 3 loaded, 0 free slots left
  const threePlusOne = assessBatchAttempt(wavs(3), wavs(1))
  const notice3p1 = describeFreeLimitNotice(threePlusOne, true)
  assert.match(notice3p1.body, /Your 3 loaded loops stay intact \(0 free slots left\)/i)
  assert.equal(notice3p1.dismissLabel, 'Keep my 3 loops')
  assert.equal(/Remove a row/i.test(notice3p1.body), false)

  // 2 existing + 48 incoming = 50: fits Pro caps
  const twoPlus48 = assessBatchAttempt(wavs(2, 100_000), wavs(48, 100_000))
  assert.equal(twoPlus48.totalCount, 50)
  assert.equal(twoPlus48.fitsProMetadata, true)

  // 2 existing + 49 incoming = 51 (exact QA repro): rejected by checkPack -> split guidance + honest 2-row fallback
  const twoPlus49 = assessBatchAttempt(wavs(2, 100_000), wavs(49, 100_000))
  assert.equal(twoPlus49.totalCount, 51)
  assert.equal(twoPlus49.overMaxLoops, true)
  assert.equal(twoPlus49.fitsProMetadata, false)
  const offer2p49 = describeBatchProOffer(twoPlus49, false)
  assert.equal(offer2p49.needsSplit, true)
  assert.match(offer2p49.body, /51-loop set/i)
  assert.match(offer2p49.body, /Split/i)
  const notice2p49 = describeFreeLimitNotice(twoPlus49, true)
  assert.match(notice2p49.body, /Your 2 loops stay loaded \(1 free slot left\)/i)
  assert.match(notice2p49.body, /split into batches of up to 50 loops and 64 MB total/i)
  assert.equal(notice2p49.dismissLabel, 'Keep my 2 loops')

  // Combined bytes across existing + incoming: 2 × 6.5 MB existing + 8 × 6.5 MB incoming = 65 MB > 64 MB
  const existingBytes = wavs(2, 6_500_000)
  const incomingBytes = wavs(8, 6_500_000)
  const combined65 = assessBatchAttempt(existingBytes, incomingBytes)
  assert.equal(combined65.totalCount, 10)
  assert.equal(combined65.totalBytes, 65_000_000)
  assert.equal(combined65.overMaxLoops, false)
  assert.equal(combined65.overMaxBytes, true)
  assert.equal(combined65.fitsProMetadata, false)
  assert.equal(describeBatchProOffer(combined65, false).needsSplit, true)

  // Unavailable checkout (503) notice stays truthful & avoids pointing "below" to a missing buy panel
  const noticeOffline = describeFreeLimitNotice(twoPlusTwo, false)
  assert.equal(/below/i.test(noticeOffline.body), false)
  assert.equal(noticeOffline.dismissLabel, 'Keep my 2 loops')

  // Post-export warm prompt & default offer remain intact
  const exportedOffer = describeBatchProOffer(null, true)
  assert.equal(exportedOffer.heading, 'ZIP downloaded. Ready for 50-loop packs with Key & CSV?')
  assert.equal(exportedOffer.highlighted, true)
  const defaultOffer = describeBatchProOffer(null, false)
  assert.equal(defaultOffer.heading, 'Need full sample packs? Step up from 3 to 50 loops')
  assert.equal(defaultOffer.highlighted, false)
})
