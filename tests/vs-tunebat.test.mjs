import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  FREE_PREVIEW_MAX_LOOPS,
  PREVIEW_TEMPLATES,
  TUNEBAT_WORKFLOW_PRESETS,
  applyOctaveStep,
  buildZipPreview,
  csvQuote,
  sanitizePreviewStem,
} from '../lib/vs-tunebat-preview.ts'
import siteConfig from '../lib/site-config.json' with { type: 'json' }
import tunebatContent from '../content/vs-tunebat.json' with { type: 'json' }
import mikContent from '../content/vs-mixed-in-key.json' with { type: 'json' }
import homeContent from '../content/home.json' with { type: 'json' }
import pricingContent from '../content/pricing.json' with { type: 'json' }
import { handleEmailReport } from '../worker.mjs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('TUNEBAT_WORKFLOW_PRESETS includes half-time, double-time, and duplicate collision scenarios', () => {
  assert.equal(TUNEBAT_WORKFLOW_PRESETS.length, 3)
  assert.ok(PREVIEW_TEMPLATES.some((t) => t.id === 'bpm_only' && !t.proOnly))
  assert.ok(PREVIEW_TEMPLATES.some((t) => t.id === 'bpm_camelot_key' && t.proOnly))

  const allLoops = TUNEBAT_WORKFLOW_PRESETS.flatMap((p) => p.loops)
  assert.ok(allLoops.some((l) => l.flagReason === 'half-time'))
  assert.ok(allLoops.some((l) => l.flagReason === 'double-time'))

  const dupPreset = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'duplicate-handoff')
  assert.ok(dupPreset)
  const names = dupPreset.loops.map((l) => l.filename)
  assert.ok(names.filter((n) => n === 'break_chop.wav').length >= 2)
})

test('applyOctaveStep and sanitizePreviewStem handle clamping and unsafe filenames', () => {
  assert.equal(applyOctaveStep(70, 2), 140)
  assert.equal(applyOctaveStep(180, 0.5), 90)
  assert.equal(applyOctaveStep(200, 2), 300)
  assert.equal(applyOctaveStep(30, 0.5), 20)
  assert.equal(applyOctaveStep(NaN, 2), 20)

  assert.equal(sanitizePreviewStem('CON.wav'), '_CON')
  assert.equal(sanitizePreviewStem('my:weird/loop?.wav'), 'my_weird_loop')
  assert.equal(sanitizePreviewStem('   .wav'), 'loop')
})

test('buildZipPreview enforces Free 3-loop BPM-only cap vs Pro collision-safe ZIP + CSV', () => {
  const trap = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'trap-half-time')
  const freeSummary = buildZipPreview(trap.loops, {
    tier: 'free',
    templateId: 'bpm_camelot_key',
    bpmById: { 'trap-1': 140 },
  })
  assert.equal(freeSummary.archiveName, 'LoopBatch.zip')
  assert.equal(freeSummary.appliedTemplateId, 'bpm_only')
  assert.equal(freeSummary.includedCount, FREE_PREVIEW_MAX_LOOPS)
  assert.equal(freeSummary.excludedCount, trap.loops.length - FREE_PREVIEW_MAX_LOOPS)
  assert.equal(freeSummary.correctedCount, 1)
  assert.equal(freeSummary.mappingCsv, null)
  assert.equal(freeSummary.rows[0].exportedFilename, '808_slide_loop_140BPM.wav')
  assert.equal(freeSummary.rows[3].excludedByFreeCap, true)

  const dup = TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === 'duplicate-handoff')
  const proSummary = buildZipPreview(dup.loops, {
    tier: 'pro',
    templateId: 'bpm_camelot_key',
    bpmById: { 'dup-3': 90 },
  })
  assert.equal(proSummary.archiveName, 'LoopBatch-Pro.zip')
  assert.equal(proSummary.includedCount, dup.loops.length)
  assert.equal(proSummary.excludedCount, 0)
  assert.equal(proSummary.collisionCount, 1)
  assert.equal(proSummary.rows[0].exportedFilename, 'break_chop_92BPM.wav')
  assert.equal(proSummary.rows[1].exportedFilename, 'break_chop_92BPM_2.wav')
  assert.equal(proSummary.rows[1].collisionSuffix, 2)
  assert.equal(proSummary.rows[2].exportedFilename, 'boom_bap_kit_90BPM_7A_Dm.wav')
  assert.ok(proSummary.mappingCsv)
  assert.match(proSummary.mappingCsv, /^Original,Exported,BPM,Key,Camelot\n/)
  assert.match(proSummary.mappingCsv, /"break_chop\.wav","break_chop_92BPM_2\.wav",92,"",""/)

  assert.equal(csvQuote('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`)
  assert.equal(csvQuote('+cmd'), `"'+cmd"`)
  assert.equal(csvQuote('normal.wav'), `"normal.wav"`)
})

test('route config, registry, footer, PrivacyChoices, llms.txt, and inbound links include /vs-tunebat/', () => {
  const path = '/vs-tunebat/'
  const matches = siteConfig.routes.filter((r) => r.path === path)
  assert.equal(matches.length, 1)
  const route = matches[0]
  assert.equal(route.canonical, path)
  assert.equal(route.index, true)
  assert.equal(route.contentKey, 'vs-tunebat')
  assert.equal(route.title, tunebatContent.title)
  assert.equal(route.description, tunebatContent.description)
  assert.equal(route.lastModified, '2027-01-02')
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title length ${[...route.title].length}`)
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165, `desc length ${[...route.description].length}`)
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)))

  assert.ok(read('../components/native/registry.tsx').includes(`"${path}": TunebatComparison`))
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${path}'`))
  assert.ok(read('../components/native/BatchPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/KeyBpmDetectorPage.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/MixedInKeyComparison.tsx').includes(`href="${path}"`))
  assert.ok(read('../components/native/HomePage.tsx').includes(`href="${path}"`))
  assert.ok(JSON.stringify(homeContent).includes(`(${path})`))
  assert.ok(JSON.stringify(pricingContent).includes(`(${path})`))

  const llms = read('../app/llms.txt/guide.md')
  const expectedUrl = `https://${siteConfig.domain}${path}`
  assert.equal(llms.split(expectedUrl).length - 1, 1)
})

test('vs-tunebat content respects Battlecard 06 honesty, pricing truth, unique H1, and JSON-LD rules', () => {
  assert.notEqual(tunebatContent.h1.trim().toLowerCase(), mikContent.h1.trim().toLowerCase())
  assert.ok([...tunebatContent.title].length >= 15 && [...tunebatContent.title].length <= 65)
  assert.ok([...tunebatContent.description].length >= 50 && [...tunebatContent.description].length <= 165)

  const stalePriceRe = new RegExp(`\\${String.fromCharCode(36)}12\\b`)
  const raw = JSON.stringify(tunebatContent)
  assert.ok(raw.includes('$4.99 once'), 'must state real $4.99 once Pro price')
  assert.match(raw, /Rekordbox/i, 'must mention Rekordbox-ready workflow')
  assert.match(raw, /Serato/i, 'must mention Serato-ready workflow')
  assert.match(raw, /mapping\.csv/i, 'must mention mapping.csv manifest')
  assert.equal(stalePriceRe.test(raw), false, 'must never contain stale $12 pricing')
  assert.ok(raw.includes('$7.99'), 'must mention Tunebat Analyzer Pro monthly price')
  assert.ok(raw.includes('$35.88'), 'must mention Tunebat Analyzer Pro annual price')
  assert.ok(raw.includes('$19.99'), 'must mention full Tunebat Toolkit price')
  assert.match(raw, /Standard.*locally in your browser/i, 'must credit Tunebat Standard local mode')
  assert.match(raw, /High Accuracy/i, 'must distinguish High Accuracy server mode')
  assert.equal(/AggregateRating/i.test(raw), false, 'must not contain unverified AggregateRating')

  const graph = tunebatContent.schema['@graph']
  assert.ok(Array.isArray(graph))
  assert.ok(graph.every((n) => typeof n['@type'] === 'string'), 'all JSON-LD @graph nodes must use string @type')
  assert.ok(graph.some((n) => n['@type'] === 'WebPage' && n.url === 'https://audiobpmcalculator.com/vs-tunebat/'))
  assert.ok(graph.some((n) => n['@type'] === 'Article' && n.url === 'https://audiobpmcalculator.com/vs-tunebat/'))
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'))
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage')
  assert.ok(faqNode)
  assert.equal(faqNode.mainEntity.length, tunebatContent.faq.length)
  for (let i = 0; i < tunebatContent.faq.length; i++) {
    assert.equal(faqNode.mainEntity[i].name, tunebatContent.faq[i].question)
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, tunebatContent.faq[i].answer)
  }

  const css = read('../components/native/TunebatComparison.module.css')
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(css), false, 'must avoid purple/indigo gradients')
  assert.equal(
    /(?<!:global\()\.ss-primary\b/.test(css),
    false,
    'TunebatComparison.module.css must wrap .ss-primary in :global(.ss-primary)',
  )
  assert.ok(css.includes(':not(:global(.ss-primary))'), 'must exclude :global(.ss-primary) from .article a')
  assert.ok(css.includes('.heroActions :global(.ss-primary)'), 'must style .heroActions :global(.ss-primary)')
  assert.ok(css.includes('.honestyActions :global(.ss-primary)'), 'must style .honestyActions :global(.ss-primary)')
  assert.ok(css.includes('.proBridgeActions :global(.ss-primary)'), 'must style .proBridgeActions :global(.ss-primary)')

  const pageTsx = read('../components/native/TunebatComparison.tsx')
  const previewTsx = read('../components/native/TunebatWorkflowPreview.tsx')
  const emailCardTsx = read('../components/native/EmailReportCard.tsx')
  assert.equal(/Battlecard\s*06/i.test(pageTsx), false, 'must not expose internal Battlecard 06 label')

  for (const [label, src] of [
    ['TunebatComparison.tsx', pageTsx],
    ['TunebatWorkflowPreview.tsx', previewTsx],
    ['EmailReportCard.tsx', emailCardTsx],
    ['content/home.json', JSON.stringify(homeContent)],
    ['content/pricing.json', JSON.stringify(pricingContent)],
  ]) {
    assert.equal(stalePriceRe.test(src), false, `${label} must never contain stale $12 pricing`)
  }

  assert.ok(emailCardTsx.includes("'/vs-tunebat/'"), 'EmailReportSourcePath must include /vs-tunebat/')
  assert.ok(pageTsx.includes('<EmailReportCard'), 'TunebatComparison must render EmailReportCard')
  assert.ok(pageTsx.includes('sourcePath="/vs-tunebat/"'), 'EmailReportCard must pass sourcePath="/vs-tunebat/"')
  assert.ok(pageTsx.includes('href="/batch/#pro"'), 'Pro conversion card must link to /batch/#pro')
  assert.ok(pageTsx.includes('href="/batch/"'), 'Pro conversion card must link to /batch/')
  assert.ok(pageTsx.includes('href="/pricing/"'), 'Pro conversion card must link to /pricing/')
  assert.ok(pageTsx.includes('data-vs-tunebat-pro-cta="true"'), 'Pro CTA must include data-vs-tunebat-pro-cta attribute')
})

test('handleEmailReport accepts and stores /vs-tunebat/ checklist leads', async () => {
  const sqlite = new DatabaseSync(':memory:')
  const DB = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql)
      return {
        run: async () => ({ success: true, meta: stmt.run() }),
        bind: (...values) => ({
          run: async () => ({ success: true, meta: stmt.run(...values) }),
        }),
      }
    },
  }
  const origin = 'https://audiobpmcalculator.com'
  const res = await handleEmailReport(
    new Request(`${origin}/api/email-report`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'dj@example.com',
        website: '',
        sourcePath: '/vs-tunebat/',
        marketingOptIn: false,
        summary: { sourcePath: '/vs-tunebat/', pattern: 'suffix', checklistOnly: true, trackCount: 0, tracks: [] },
      }),
    }),
    { DB, SHIPSITE_ENVIRONMENT: 'production' },
  )
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.stored, true)
  assert.equal(body.emailed, false)

  const rows = sqlite.prepare('SELECT email, source_path, marketing_opt_in FROM email_leads').all()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].email, 'dj@example.com')
  assert.equal(rows[0].source_path, '/vs-tunebat/')
  assert.equal(rows[0].marketing_opt_in, 0)
  sqlite.close()
})
