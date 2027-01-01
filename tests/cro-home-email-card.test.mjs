import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { DatabaseSync } from 'node:sqlite'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import homeContent from '../content/home.json' with { type: 'json' }
import { handleEmailReport } from '../worker.mjs'

const require = createRequire(import.meta.url)
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function loadEmailReportCardModule() {
  const source = read('../components/native/EmailReportCard.tsx')
  const { outputText } = ts.transpileModule(source, {
    fileName: 'EmailReportCard.tsx',
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  })
  const mod = { exports: {} }
  const fn = new vm.Script(
    `(function (exports, require, module) {\n${outputText}\n})`,
    { filename: 'EmailReportCard.tsx' },
  ).runInThisContext()
  fn(mod.exports, require, mod)
  return mod.exports
}

function makeDb() {
  const sqlite = new DatabaseSync(':memory:')
  return {
    sqlite,
    DB: {
      prepare(sql) {
        const stmt = sqlite.prepare(sql)
        return {
          run: async () => ({ success: true, meta: stmt.run() }),
          bind: (...values) => ({
            run: async () => ({ success: true, meta: stmt.run(...values) }),
          }),
        }
      },
    },
  }
}

test('HLO-947 homepage hero A->B copy matches approved spec while preserving SEO fields and zero $12 regressions', () => {
  assert.equal(homeContent.h1, 'Find the BPM of a loop before you rename it')
  assert.equal(
    homeContent.heroText,
    'Choose a WAV, MP3 or M4A file. Check the tempo for free and preview the filename. Your audio stays on this device.',
  )
  assert.deepEqual(homeContent.ctas, [
    {
      label: 'Choose a loop',
      href: '/#tool',
      primary: true,
    },
    {
      label: 'Compare 3 vs. 50 loops',
      href: '/pricing/',
      primary: false,
    },
  ])

  // Preserved SEO metadata, sections, FAQ, and schema
  assert.equal(homeContent.title, 'Audio BPM Calculator (WAV, MP3 & M4A, No Upload) | LoopBatch')
  assert.equal(
    homeContent.description,
    'Use this free audio BPM calculator to check a WAV, MP3 or M4A loop, review tempo confidence and preview a filename with the BPM you choose.',
  )
  assert.equal(homeContent.sections.length, 8)
  assert.equal(homeContent.faq.length, 4)
  assert.equal(homeContent.schema['@graph'].length, 2)

  // Strict zero-$12 guardrail across changed files
  const emailCardSrc = read('../components/native/EmailReportCard.tsx')
  assert.equal(/\$12\b/.test(JSON.stringify(homeContent)), false, 'content/home.json must never contain $12')
  assert.equal(/\$12\b/.test(emailCardSrc), false, 'EmailReportCard.tsx must never contain $12')
})

test('HLO-966 LB3 EmailReportCard removes queued-for-delivery copy, adds Copy checklist fallback, and preserves a11y & anti-spam hooks', () => {
  const src = read('../components/native/EmailReportCard.tsx')

  assert.equal(/queued for delivery/i.test(src), false, 'must not contain misleading queued for delivery copy')
  assert.ok(
    src.includes("Your request was saved, but the email wasn't sent yet. Copy your checklist below."),
    'must include honest unsent status copy',
  )
  assert.ok(src.includes('Copy checklist'), 'must provide Copy checklist button')
  assert.ok(src.includes('Checklist only (omit track filenames)'), 'must provide Checklist only option')
  assert.match(src, /data-email-report="true"/)
  assert.match(src, /data-clarity-mask="true"/)
  assert.match(src, /name="website"/)
  assert.match(src, /aria-hidden="true"/)
  assert.match(src, /tabIndex=\{-1\}/)
  assert.match(src, /useState\(false\)/)
  assert.match(src, /role=\{status\.kind === 'error' \? 'alert' : 'status'\}/)
})

test('EmailReportCard payload builder omits all filenames in checklist-only mode and preserves them when unchecked', () => {
  const {
    buildEmailReportPayload,
    formatEmailReportOutcome,
    buildLocalChecklistText,
    UNSENT_STATUS_MESSAGE,
  } = loadEmailReportCardModule()

  const tracks = [
    { original: 'Secret_Kick_Take1.wav', filename: 'Secret_Kick_Take1_128BPM.wav', bpm: 128, confirmed: true },
    { original: 'Private_Vocal_Chop.m4a', filename: 'Private_Vocal_Chop_128BPM.m4a', bpm: 128, confirmed: false },
  ]

  // Default mode: includes tracks
  const fullPayload = buildEmailReportPayload({
    email: ' producer@studio.com ',
    website: '',
    sourcePath: '/batch/',
    marketingOptIn: false,
    checklistOnly: false,
    pattern: 'suffix',
    tracks,
  })
  assert.equal(fullPayload.email, 'producer@studio.com')
  assert.equal(fullPayload.marketingOptIn, false)
  assert.equal(fullPayload.summary.checklistOnly, false)
  assert.equal(fullPayload.summary.trackCount, 2)
  assert.equal(fullPayload.summary.tracks.length, 2)
  assert.equal(fullPayload.summary.tracks[0].original, 'Secret_Kick_Take1.wav')
  assert.equal(fullPayload.summary.tracks[1].filename, 'Private_Vocal_Chop_128BPM.m4a')

  // Checklist-only mode: summary.tracks MUST be [] and contain zero filenames
  const omitPayload = buildEmailReportPayload({
    email: 'producer@studio.com',
    website: '',
    sourcePath: '/batch/',
    marketingOptIn: false,
    checklistOnly: true,
    pattern: 'suffix',
    tracks,
  })
  assert.deepEqual(omitPayload.summary.tracks, [])
  assert.equal(omitPayload.summary.trackCount, 0)
  assert.equal(omitPayload.summary.checklistOnly, true)
  const serializedOmit = JSON.stringify(omitPayload)
  for (const secret of ['Secret_Kick_Take1', 'Private_Vocal_Chop', '.wav', '.m4a']) {
    assert.equal(serializedOmit.includes(secret), false, `checklist-only payload must omit ${secret}`)
  }

  // Honest outcome status when emailed === false vs true
  const unsent = formatEmailReportOutcome(false)
  assert.equal(unsent.kind, 'unsent')
  assert.equal(unsent.text, UNSENT_STATUS_MESSAGE)
  assert.equal(unsent.text, "Your request was saved, but the email wasn't sent yet. Copy your checklist below.")
  assert.equal(/queued for delivery/i.test(unsent.text), false)

  const sent = formatEmailReportOutcome(true)
  assert.equal(sent.kind, 'ok')
  assert.match(sent.text, /Check your inbox/i)

  // Local fallback checklist preserves tracks when not omitted, and omits filenames when checklistOnly is true
  const fullChecklist = buildLocalChecklistText({ sourcePath: '/batch/', tracks, checklistOnly: false })
  assert.match(fullChecklist, /Your LoopBatch BPM & Key Batch Checklist/)
  assert.match(fullChecklist, /Secret_Kick_Take1\.wav -> Secret_Kick_Take1_128BPM\.wav \(128 BPM\)/)
  assert.match(fullChecklist, /Private_Vocal_Chop\.m4a -> Private_Vocal_Chop_128BPM\.m4a \(128 BPM\)/)

  const cleanChecklist = buildLocalChecklistText({ sourcePath: '/batch/', tracks, checklistOnly: true })
  assert.match(cleanChecklist, /Your LoopBatch BPM & Key Batch Checklist/)
  assert.equal(cleanChecklist.includes('Secret_Kick_Take1'), false)
  assert.equal(cleanChecklist.includes('Private_Vocal_Chop'), false)
})

test('EmailReportCard SSR renders pre-submit filename disclosure, default-unchecked controls, and works end-to-end with /api/email-report', async () => {
  const {
    default: EmailReportCard,
    buildEmailReportPayload,
    formatEmailReportOutcome,
  } = loadEmailReportCardModule()

  const tracks = [
    { original: 'Break.wav', filename: 'Break_120BPM.wav', bpm: 120, confirmed: true },
  ]
  const html = renderToStaticMarkup(
    React.createElement(EmailReportCard, { sourcePath: '/batch/', pattern: 'suffix', tracks }),
  )

  assert.match(html, /data-email-report="true"/)
  assert.match(html, /data-clarity-mask="true"/)
  assert.match(html, /name="website"/)
  assert.match(html, /aria-hidden="true"/)
  assert.match(html, /Checklist only \(omit track filenames\)/)
  assert.match(html, /track filename and BPM/i)
  assert.match(html, /Send me occasional LoopBatch workflow tips/)
  // Both checkboxes must be unchecked by default
  assert.equal(/name="checklistOnly"[^>]*checked/.test(html), false)
  assert.equal(/name="marketingOptIn"[^>]*checked/.test(html), false)

  // End-to-end check against worker handleEmailReport with no mail provider (emailed: false)
  const { sqlite, DB } = makeDb()
  const payload = buildEmailReportPayload({
    email: 'artist@example.com',
    website: '',
    sourcePath: '/batch/',
    marketingOptIn: false,
    checklistOnly: true,
    pattern: 'suffix',
    tracks,
  })
  const origin = 'https://audiobpmcalculator.com'
  const res = await handleEmailReport(
    new Request(`${origin}/api/email-report`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    { DB, SHIPSITE_ENVIRONMENT: 'production' },
  )
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.stored, true)
  assert.equal(body.emailed, false)

  const stored = sqlite.prepare('SELECT email, summary_json, marketing_opt_in FROM email_leads').all()
  assert.equal(stored.length, 1)
  assert.equal(stored[0].marketing_opt_in, 0)
  assert.equal(stored[0].summary_json.includes('Break.wav'), false)
  assert.equal(stored[0].summary_json.includes('Break_120BPM.wav'), false)
  assert.deepEqual(JSON.parse(stored[0].summary_json).tracks, [])

  const uiStatus = formatEmailReportOutcome(Boolean(body.emailed))
  assert.equal(uiStatus.kind, 'unsent')
  assert.equal(uiStatus.text, "Your request was saved, but the email wasn't sent yet. Copy your checklist below.")
  sqlite.close()
})
