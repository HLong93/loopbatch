import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pricing from '../content/pricing.json' with { type: 'json' }
import mik from '../content/vs-mixed-in-key.json' with { type: 'json' }
import beatmakers from '../content/for-beatmakers.json' with { type: 'json' }
import tunebat from '../content/vs-tunebat.json' with { type: 'json' }
import tunebatVsMik from '../content/tunebat-vs-mixed-in-key.json' with { type: 'json' }
import siteConfig from '../lib/site-config.json' with { type: 'json' }

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('HLO-1218 site-config routes match content JSON verbatim and stay within SEO limits', () => {
  const checks = [
    ['/pricing/', pricing],
    ['/vs-mixed-in-key/', mik],
    ['/for-beatmakers/', beatmakers],
    ['/tunebat-vs-mixed-in-key/', tunebatVsMik],
  ]
  for (const [path, content] of checks) {
    const route = siteConfig.routes.find((r) => r.path === path)
    assert.ok(route, `missing route ${path}`)
    assert.equal(route.title, content.title, `${path} title mismatch`)
    assert.equal(route.description, content.description, `${path} description mismatch`)
    assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `${path} title length`)
    assert.ok([...route.description].length >= 50 && [...route.description].length <= 165, `${path} description length`)
  }
})

const stalePriceRe = new RegExp(`\\${String.fromCharCode(36)}12(?:\\.00)?\\b`)

test('HLO-1218 zero stale-price regressions and hesitant copy removed across all edited surfaces', () => {
  const texts = [
    JSON.stringify(pricing),
    JSON.stringify(mik),
    JSON.stringify(beatmakers),
    JSON.stringify(tunebatVsMik),
    read('../components/native/PricingPage.tsx'),
    read('../components/native/ProOffer.tsx'),
    read('../components/native/MixedInKeyComparison.tsx'),
    read('../components/native/TunebatVsMixedInKeyPage.tsx'),
    read('../components/native/BeatmakersPage.tsx'),
  ]
  for (const text of texts) {
    assert.equal(stalePriceRe.test(text), false, 'must never contain stale legacy price')
    assert.equal(/Check Batch Rename for Pro availability/i.test(text), false, 'stale availability copy')
    assert.equal(/Where available/i.test(text), false, 'stale hesitant copy')
    assert.equal(/return to the same browser/i.test(text), false, 'stale browser-lock anxiety copy')
  }
})

test('HLO-1218 unique H1s, PricingPro CTA/funnel hooks, and MixedInKey ExampleSheet Camelot rows', () => {
  const h1s = [pricing.h1, mik.h1, beatmakers.h1, tunebat.h1, tunebatVsMik.h1].map((s) => s.trim().toLowerCase())
  assert.equal(new Set(h1s).size, h1s.length, 'H1s must be unique across BOFU pages')

  const proOffer = read('../components/native/ProOffer.tsx')
  assert.match(proOffer, /Unlock 50-Loop Pro — \$4\.99 once/)
  assert.match(proOffer, /data-pro-action="nav"/)
  assert.match(proOffer, /data-product="pro"/)
  assert.match(proOffer, /proOfferTags/)

  const mikComp = read('../components/native/MixedInKeyComparison.tsx')
  assert.match(mikComp, /Key \/ Camelot/)
  assert.match(mikComp, /8A · Am/)
  assert.match(mikComp, /4A · Fm/)
  assert.match(mikComp, /11A · F#m/)
})
