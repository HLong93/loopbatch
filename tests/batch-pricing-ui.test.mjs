import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pricingContent from '../content/pricing.json' with { type: 'json' }
import batchContent from '../content/batch.json' with { type: 'json' }
import { prices } from '../billing/catalog.mjs'

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('HLO-613 pricing stays strictly $4.99 once with zero $12 regressions across batch & pricing surfaces', () => {
  assert.equal(prices.pro, 499)
  const sources = [
    read('../components/native/ProOffer.tsx'),
    read('../components/native/PricingPage.tsx'),
    read('../components/native/BatchTool.tsx'),
    read('../components/native/BatchPage.tsx'),
    read('../components/native/ProCard.tsx'),
    JSON.stringify(pricingContent),
    JSON.stringify(batchContent),
  ]
  for (const text of sources) {
    assert.equal(/\$12\b/.test(text), false, 'must never display $12 price')
  }
  assert.match(pricingContent.heroText, /\$4\.99 once/)
  assert.match(pricingContent.description, /\$4\.99 once/)
})

test('HLO-613 /batch/ and /pricing/ highlight 3 vs 50 batch scale, Key/Camelot, CSV manifest, and trust anchors', () => {
  const proOffer = read('../components/native/ProOffer.tsx')
  const pricingPage = read('../components/native/PricingPage.tsx')
  const batchTool = read('../components/native/BatchTool.tsx')

  // Capacity & feature contrast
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

  // Limit trigger & post-export warm upsell on /batch/ bridge cleanly into Pro without duplicate CTAs
  assert.match(batchTool, /bp-limit/)
  assert.match(batchTool, /!rows\.length&&!drawer&&<RenameExample/)
  assert.match(batchTool, /exported=\{exported\}/)
  assert.match(batchTool, /CapacityMeter/)
  assert.match(batchTool, /Keep working with 3/)
  assert.match(proOffer, /ZIP downloaded\. Ready for 50-loop packs with Key & CSV\?/)

  // CSS regressions guarded: spec table clears zebra stripes, mobile /pricing/ surfaces Pro first, ProCard clears pill collision
  const css = read('../components/native/batch-pricing.css')
  assert.match(css, /table\.bp-spec-table tr:nth-child\(even\)\s*\{\s*background:\s*transparent/)
  assert.match(css, /\.bp-bay-pro\s*\{\s*order:\s*-1/)
  assert.match(css, /\[data-shipsite-paywall\]\.bp-procard \.bp-procard-head strong/)
  assert.equal(pricingContent.sections[1].table.rows[0].cells[1], '3 loops')
  assert.equal(pricingContent.sections[1].table.rows[0].cells[2], '50 loops (16× Free)')

  // Audited Pro funnel attributes stay intact (never double-instrumented with data-shipsite-paywall on ProOffer)
  assert.match(proOffer, /data-pro-action="nav"/)
  assert.match(proOffer, /data-pro-action="buy"/)
  assert.match(proOffer, /data-product="pro"/)
  assert.match(proOffer, /pricing_to_batch_v1/)
  assert.match(proOffer, /batch_buy_v1/)
  assert.match(proOffer, /data-shipsite-google-login="true"/)
  assert.equal(/data-shipsite-paywall/.test(proOffer), false)
})
