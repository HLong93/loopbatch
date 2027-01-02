// node --experimental-strip-types --test tests/decode-fallback-and-pro-funnel.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { DatabaseSync } from 'node:sqlite'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AudioIssue, readAudio } from '../lib/decode.ts'
import {
  classifyDecodeFailure,
  diagnoseDecodeFailure,
  extractSafeFormatCategory,
} from '../lib/decode-fallback.ts'
import {
  TOP_CALC_PRO_FUNNEL_PATHS,
  getTopCalcProFunnelConfig,
} from '../lib/top-calc-pro-funnel.ts'
import { handleEmailReport } from '../worker.mjs'

const require = createRequire(import.meta.url)
const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function resolveTsFile(basePath) {
  for (const candidate of [
    basePath,
    `${basePath}.tsx`,
    `${basePath}.ts`,
    `${basePath}.mjs`,
    `${basePath}.js`,
    `${basePath}.json`,
  ]) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

function createTsxLoader(stubs = {}) {
  const cache = new Map()
  function load(filePath) {
    const absPath = path.resolve(filePath)
    if (cache.has(absPath)) return cache.get(absPath).exports
    if (absPath.endsWith('.json')) {
      const json = JSON.parse(readFileSync(absPath, 'utf8'))
      const mod = { exports: Object.assign({ default: json }, json) }
      cache.set(absPath, mod)
      return mod.exports
    }
    const source = readFileSync(absPath, 'utf8')
    const { outputText } = ts.transpileModule(source, {
      fileName: path.basename(absPath),
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    })
    const mod = { exports: {} }
    cache.set(absPath, mod)
    const dir = path.dirname(absPath)
    const localRequire = (specifier) => {
      if (specifier.endsWith('.css')) return {}
      if (Object.hasOwn(stubs, specifier)) return stubs[specifier]
      if (specifier.startsWith('@/')) {
        const resolved = resolveTsFile(path.join(repoRoot, specifier.slice(2)))
        if (resolved) return load(resolved)
      }
      if (specifier.startsWith('.')) {
        const resolved = resolveTsFile(path.resolve(dir, specifier))
        if (resolved) return load(resolved)
      }
      return require(specifier)
    }
    const fn = new vm.Script(
      `(function (exports, require, module) {\n${outputText}\n})`,
      { filename: absPath },
    ).runInThisContext()
    fn(mod.exports, localRequire, mod)
    return mod.exports
  }
  return load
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

function makeFakeAdpcmWavBytes() {
  const bytes = new ArrayBuffer(64)
  const view = new DataView(bytes)
  // RIFF....WAVEfmt ....data....
  view.setUint32(0, 0x52494646) // RIFF
  view.setUint32(4, 56, true)
  view.setUint32(8, 0x57415645) // WAVE
  view.setUint32(12, 0x666d7420) // fmt
  view.setUint32(16, 16, true)
  view.setUint16(20, 2, true) // 0x0002 = Microsoft ADPCM (non-PCM)
  view.setUint16(22, 1, true)
  view.setUint32(24, 44100, true)
  view.setUint32(28, 44100, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 4, true)
  view.setUint32(36, 0x64617461) // data
  view.setUint32(40, 20, true)
  return bytes
}

test('HLO-1195 readAudio classifies DRM, non-PCM containers, ADPCM WAV, and damaged headers accurately', async () => {
  // DRM extension (.m4p)
  await assert.rejects(
    () => readAudio(new File([new Uint8Array(64)], 'Apple_Music_Protected.m4p', { type: 'audio/mp4' })),
    (err) => err instanceof AudioIssue && err.code === 'drm_protected',
  )

  // DRM atom inside .m4a (ftyp + drms)
  const drmM4a = new Uint8Array(64)
  drmM4a.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20], 0)
  drmM4a.set([0x64, 0x72, 0x6d, 0x73], 24) // 'drms'
  await assert.rejects(
    () => readAudio(new File([drmM4a], 'Protected_Track.m4a', { type: 'audio/mp4' })),
    (err) => err instanceof AudioIssue && err.code === 'drm_protected',
  )

  // Non-PCM container extension (.flac, .ogg, .aiff)
  for (const name of ['studio_master.flac', 'synth_loop.ogg', 'drum_stem.aiff']) {
    await assert.rejects(
      () => readAudio(new File([new Uint8Array(64)], name)),
      (err) => err instanceof AudioIssue && err.code === 'non_pcm_container',
    )
  }

  // Renamed FLAC magic bytes masquerading as .wav
  const fakeWavFromFlac = new Uint8Array(64)
  fakeWavFromFlac.set([0x66, 0x4c, 0x61, 0x43], 0) // 'fLaC'
  await assert.rejects(
    () => readAudio(new File([fakeWavFromFlac], 'renamed_flac.wav', { type: 'audio/wav' })),
    (err) => err instanceof AudioIssue && err.code === 'non_pcm_container',
  )

  // Non-PCM ADPCM WAV header (OfflineAudioContext is not available in Node, triggering catch -> non_pcm_wav)
  await assert.rejects(
    () => readAudio(new File([makeFakeAdpcmWavBytes()], 'adpcm_loop.wav', { type: 'audio/wav' })),
    (err) => err instanceof AudioIssue && err.code === 'non_pcm_wav',
  )

  // Corrupted/damaged header (plain text renamed to .wav)
  await assert.rejects(
    () => readAudio(new File(['not an audio file at all!'], 'corrupted.wav', { type: 'audio/wav' })),
    (err) => err instanceof AudioIssue && err.code === 'invalid_audio',
  )

  // Empty 0-byte file
  await assert.rejects(
    () => readAudio(new File([], 'empty.wav', { type: 'audio/wav' })),
    (err) => err instanceof AudioIssue && err.code === 'empty_file',
  )
})

test('HLO-1195 extractSafeFormatCategory and diagnoseDecodeFailure strictly strip filenames and PII', () => {
  const sensitiveFile = {
    name: 'C:\\Users\\Alice\\Client_Secret_alice@studio.example_Unreleased_v3.flac',
    type: 'audio/flac; codecs="flac"; name="alice"',
  }
  const format = extractSafeFormatCategory(sensitiveFile)
  assert.deepEqual(format, { ext: 'flac', mime: 'audio_flac' })

  const weirdFile = {
    name: 'JohnDoe_Phone_555-0199.customsecret',
    type: 'application/x-my-private-daw-project',
  }
  assert.deepEqual(extractSafeFormatCategory(weirdFile), { ext: 'other', mime: 'application_other' })
  assert.deepEqual(extractSafeFormatCategory({ name: 'no_extension', type: '' }), { ext: 'none', mime: 'empty' })

  const diagnosis = diagnoseDecodeFailure(
    new AudioIssue('non_pcm_container', 'This audio container is not directly supported.'),
    sensitiveFile,
  )
  assert.equal(diagnosis.category, 'non_pcm_container')
  assert.deepEqual(diagnosis.telemetryProps, {
    reason: 'non_pcm_container',
    error_code: 'non_pcm_container',
    format_ext: 'flac',
    format_mime: 'audio_flac',
  })

  // Guarantee zero leakage of filename, email, or path in diagnosis or telemetry
  const serialized = JSON.stringify(diagnosis)
  for (const forbidden of ['Alice', 'Client_Secret', 'alice@studio.example', 'Unreleased', '$12']) {
    assert.equal(serialized.includes(forbidden), false, `diagnosis must never contain ${forbidden}`)
  }

  // Verify all four primary decode failure buckets map accurately
  assert.equal(classifyDecodeFailure('drm_protected', { ext: 'm4a', mime: 'audio_mp4' }), 'drm_protected')
  assert.equal(classifyDecodeFailure('non_pcm_wav', { ext: 'wav', mime: 'audio_wav' }), 'non_pcm_container')
  assert.equal(classifyDecodeFailure('invalid_audio', { ext: 'wav', mime: 'audio_wav' }), 'corrupted_header')
  assert.equal(classifyDecodeFailure('m4a_decode', { ext: 'm4a', mime: 'audio_mp4' }), 'unsupported_codec')
})

test('HLO-1195 DecodeFallbackCard SSR renders readable guidance, zero-upload FFmpeg fix, and Try 3 test loops CTA', () => {
  const load = createTsxLoader()
  const DecodeFallbackCard = load(path.join(repoRoot, 'components/native/DecodeFallbackCard.tsx')).default

  const diagnosis = diagnoseDecodeFailure(
    new AudioIssue('invalid_audio', 'Invalid or damaged audio.'),
    { name: 'Private_Kick_Broken.wav', type: 'audio/wav' },
  )

  const batchHtml = renderToStaticMarkup(
    React.createElement(DecodeFallbackCard, {
      diagnosis,
      surface: 'batch',
      onTrySample: () => {},
    }),
  )
  assert.match(batchHtml, /data-decode-fallback="true"/)
  assert.match(batchHtml, /data-failure-category="corrupted_header"/)
  assert.match(batchHtml, /role="alert"/)
  assert.match(batchHtml, /data-clarity-mask="true"/)
  assert.match(batchHtml, /ZERO UPLOAD · LOCAL ONLY/)
  assert.match(batchHtml, /ffmpeg -i input\.wav -ar 44100 -ac 2 -c:a pcm_s16le output\.wav/)
  assert.match(batchHtml, /Try 3 test loops/)
  assert.equal(batchHtml.includes('Private_Kick_Broken'), false, 'fallback card must not echo filename')
  assert.equal(/\$12\b/.test(batchHtml), false)

  // Verify BatchTool recovery replaces existing broken rows so 1 click never hits the 3-loop free limit
  const batchToolSrc = read('../components/native/BatchTool.tsx')
  assert.match(batchToolSrc, /function tryThreeTestLoops\(\)/)
  assert.match(batchToolSrc, /add\(\[testLoop\(120,'Break\.wav'\),testLoop\(120,'break\.wav'\),testLoop\(140,'Loop\.wav'\)\],true,true\)/)
  assert.match(batchToolSrc, /DecodeFallbackCard/)
  assert.equal(/\$12\b/.test(batchToolSrc), false)
})

test('HLO-1195 Top 4 organic landing pages render Batch 50 Loops Pro card + Cheat Sheet email form reusing /api/email-report', async () => {
  const load = createTsxLoader()
  const TopCalcProFunnel = load(path.join(repoRoot, 'components/native/TopCalcProFunnel.tsx')).default

  assert.deepEqual(TOP_CALC_PRO_FUNNEL_PATHS, [
    '/pitch-shift-bpm-calculator/',
    '/tempo-change-calculator/',
    '/half-time-double-time/',
    '/metronome/',
  ])

  // Non-Top-4 paths must not render the module
  assert.equal(getTopCalcProFunnelConfig('/swing-calculator/'), null)
  assert.equal(
    renderToStaticMarkup(React.createElement(TopCalcProFunnel, { path: '/swing-calculator/' })),
    '',
  )

  const { sqlite, DB } = makeDb()
  const origin = 'https://audiobpmcalculator.com'

  for (const routePath of TOP_CALC_PRO_FUNNEL_PATHS) {
    const config = getTopCalcProFunnelConfig(routePath)
    assert.ok(config, `config must exist for ${routePath}`)
    assert.match(config.proHref, /^\/batch\/\?from=[a-z-]+&workflow=[a-z-]+#pro$/)

    const html = renderToStaticMarkup(React.createElement(TopCalcProFunnel, { path: routePath }))
    assert.match(html, /Batch 50 Loops &amp; Export ZIP \+ CSV Manifest/)
    assert.ok(html.includes(config.proHref.replace(/&/g, '&amp;')), `missing parameterized Pro href on ${routePath}`)
    assert.match(html, /\$4\.99 one-time/)
    assert.match(html, /up to 3 loops\/batch/)
    assert.match(html, /up to 50 loops\/batch/)
    assert.match(html, /DAW BPM Batch Naming Cheat Sheet/)
    assert.match(html, /data-email-report="true"/)
    assert.match(html, /data-clarity-mask="true"/)
    assert.match(html, /name="website"/)
    assert.equal(/\$12\b/.test(html), false, `must never render $12 on ${routePath}`)

    // End-to-end /api/email-report persistence for each Top 4 sourcePath
    const res = await handleEmailReport(
      new Request(`${origin}/api/email-report`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          email: `producer+${routePath.replace(/\//g, '')}@example.com`,
          website: '',
          sourcePath: routePath,
          marketingOptIn: false,
          summary: {
            sourcePath: routePath,
            pattern: 'suffix',
            checklistOnly: true,
            trackCount: 0,
            tracks: [],
          },
        }),
      }),
      { DB, SHIPSITE_ENVIRONMENT: 'production' },
    )
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.ok, true)
    assert.equal(body.stored, true)
  }

  const stored = sqlite.prepare('SELECT source_path FROM email_leads ORDER BY source_path').all()
  assert.deepEqual(
    stored.map((r) => r.source_path),
    [...TOP_CALC_PRO_FUNNEL_PATHS].sort(),
  )
  sqlite.close()
})

test('HLO-1195 zero $12 pricing regressions across all modified and added files', () => {
  const files = [
    '../lib/decode.ts',
    '../lib/decode-fallback.ts',
    '../lib/top-calc-pro-funnel.ts',
    '../components/native/DecodeFallbackCard.tsx',
    '../components/native/decode-fallback.css',
    '../components/native/TopCalcProFunnel.tsx',
    '../components/native/top-calc-pro-funnel.css',
    '../components/native/BatchTool.tsx',
    '../components/native/Analyzer.tsx',
    '../components/native/KeyBpmDetector.tsx',
    '../components/native/EmailReportCard.tsx',
    '../components/native/CalculatorPage.tsx',
    '../components/native/MusicCalculator.tsx',
  ]
  for (const rel of files) {
    assert.equal(/\$\s*12(?:\.00)?\b/.test(read(rel)), false, `${rel} must never contain $12`)
  }
})
