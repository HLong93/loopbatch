import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pricing from '../content/pricing.json' with { type: 'json' }
import mik from '../content/vs-mixed-in-key.json' with { type: 'json' }
import beatmakers from '../content/for-beatmakers.json' with { type: 'json' }
import tunebat from '../content/vs-tunebat.json' with { type: 'json' }
import tunebatVsMik from '../content/tunebat-vs-mixed-in-key.json' with { type: 'json' }
import openkeyscan from '../content/vs-openkeyscan.json' with { type: 'json' }
import siteConfig from '../lib/site-config.json' with { type: 'json' }

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('HLO-1218 site-config routes match content JSON verbatim and stay within SEO limits', () => {
  const checks = [
    ['/pricing/', pricing],
    ['/vs-mixed-in-key/', mik],
    ['/for-beatmakers/', beatmakers],
    ['/tunebat-vs-mixed-in-key/', tunebatVsMik],
    ['/vs-openkeyscan/', openkeyscan],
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
    JSON.stringify(openkeyscan),
    read('../components/native/PricingPage.tsx'),
    read('../components/native/ProOffer.tsx'),
    read('../components/native/MixedInKeyComparison.tsx'),
    read('../components/native/OpenKeyScanComparison.tsx'),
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
  const h1s = [pricing.h1, mik.h1, beatmakers.h1, tunebat.h1, tunebatVsMik.h1, openkeyscan.h1].map((s) =>
    s.trim().toLowerCase(),
  )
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

test('HLO-1560 /vs-openkeyscan/ route, JSON-LD, cross-links, zero unshipped claims & /vs-mixed-in-key/ overwrite guard', () => {
  const path = '/vs-openkeyscan/'
  assert.equal(openkeyscan.title.length, 55)
  assert.equal(openkeyscan.description.length, 152)
  assert.equal(openkeyscan.faq.length, 6)

  // Verify JSON-LD @graph matches visible 6 FAQ entries verbatim and has no AggregateRating
  const graph = openkeyscan.schema['@graph']
  assert.ok(Array.isArray(graph))
  assert.ok(graph.some((n) => n['@type'] === 'Article' && n.url === 'https://audiobpmcalculator.com/vs-openkeyscan/'))
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'))
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage')
  assert.ok(faqNode)
  assert.equal(faqNode.mainEntity.length, openkeyscan.faq.length)
  for (let i = 0; i < openkeyscan.faq.length; i++) {
    assert.equal(faqNode.mainEntity[i].name, openkeyscan.faq[i].question)
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, openkeyscan.faq[i].answer)
  }

  // Zero HOLD / unshipped HLO-1470 / HLO-1471 leaks across new and upgraded BOFU surfaces
  const holdTargets = [
    JSON.stringify(openkeyscan),
    JSON.stringify(mik),
    read('../components/native/OpenKeyScanComparison.tsx'),
    read('../components/native/MixedInKeyComparison.tsx'),
  ]
  for (const text of holdTargets) {
    assert.equal(/AggregateRating/i.test(text), false, 'must not include unverified AggregateRating')
    assert.equal(/rekordbox_crate\.xml|crate\.m3u8|ID3v2\.3|10 minutes|25 MB/i.test(text), false, 'must not publish HOLD HLO-1470/HLO-1471 copy early')
  }

  // Wiring: registry, footer, homepage, llms.txt, PrivacyChoices, and bidirectional BOFU links
  assert.ok(read('../components/native/registry.tsx').includes(`"${path}": OpenKeyScanComparison`))
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)))
  assert.ok(read('../components/native/HomePage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${path}'`))
  assert.ok(read('../components/native/MixedInKeyComparison.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/TunebatComparison.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/TunebatVsMixedInKeyPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/OfflineBatchBpmPage.tsx').includes(`href="${path}"`))
  assert.ok(JSON.stringify(pricing).includes(`(${path})`))

  const llms = read('../app/llms.txt/guide.md')
  const expectedUrl = `https://${siteConfig.domain}${path}`
  assert.equal(llms.split(expectedUrl).length - 1, 1)

  // CSS Module discipline on OpenKeyScanComparison.module.css
  const oksCss = read('../components/native/OpenKeyScanComparison.module.css')
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(oksCss), false, 'must avoid purple/indigo gradients')
  assert.equal(/(?<!:global\()\.ss-primary\b/.test(oksCss), false, 'must wrap .ss-primary in :global(.ss-primary)')

  // /vs-mixed-in-key/ Zero Hot-Cue Overwrite upgrade & 7th FAQ
  const overwriteSection = mik.sections.find((s) => s.id === 'zero-hot-cue-overwrite')
  assert.ok(overwriteSection, 'missing zero-hot-cue-overwrite section in vs-mixed-in-key.json')
  assert.equal(overwriteSection.table.rows.length, 4)
  assert.equal(overwriteSection.items.length, 2)
  assert.equal(mik.faq.length, 7)
  assert.match(mik.faq[6].question, /overwrite my Rekordbox hot cues/i)
})
