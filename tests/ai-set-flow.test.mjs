import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../worker.mjs';
import {
  handleAiSetFlow,
  detectTempoOutliers,
  scoreCamelotTransition,
  buildDeterministicSetFlow,
  validatePayload,
  computeLlmMaxTokens,
  selectPriorityTransitions,
  resolveLlmConfig,
  extractUpstreamLlmPayload,
  validateAndMergeLlmOutput,
  PRIMARY_ATTEMPT_TIMEOUT_MS,
  FALLBACK_ATTEMPT_TIMEOUT_MS,
  TOTAL_LLM_BUDGET_MS,
  WORKERS_AI_LLAMA_MODEL,
  WORKERS_AI_MISTRAL_MODEL,
  BANNED_AI_WORDS_RE,
  _resetAiSetFlowRateLimit,
} from '../backend/aiSetFlow.mjs';
import { CRATE_PRESETS, analyzeCrateLocally } from '../lib/ai-set-flow.ts';

const ORIGIN = 'https://audiobpmcalculator.com';
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function makeRequest(body, { method = 'POST', origin = ORIGIN, headers = {}, rawBody } = {}) {
  const h = new Headers({ 'content-type': 'application/json', ...headers });
  if (origin !== null) h.set('origin', origin);
  return new Request(`${ORIGIN}/api/ai-set-flow`, {
    method,
    headers: h,
    body: method === 'POST' ? (rawBody ?? JSON.stringify(body)) : undefined,
  });
}

const SAMPLE_CRATE = [
  { bpm: 122, camelot: '8A', energy: 2 },
  { bpm: 124, camelot: '8A', energy: 3 },
  { bpm: 63, camelot: '9A', energy: 3 },
  { bpm: 126, camelot: '9B', energy: 4 },
  { bpm: 127.5, camelot: '10A', energy: 4 },
  { bpm: 128, camelot: '11A', energy: 5 },
];

beforeEach(() => {
  _resetAiSetFlowRateLimit();
});

test('worker.mjs routes POST /api/ai-set-flow with private no-store & noindex headers without touching backend/api.mjs', async () => {
  const req = makeRequest({
    tracks: SAMPLE_CRATE,
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  });
  const res = await worker.fetch(req, {
    SHIPSITE_ENVIRONMENT: 'production',
    NEXT_PUBLIC_SITE_URL: ORIGIN,
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');

  const json = await res.json();
  assert.equal(json.ok, true);
  assert.equal(json.mode, 'deterministic');
  assert.equal(json.orderedTracks.length, 6);
  assert.equal(json.transitions.length, 5);
  assert.equal(json.outliers.length, 1);
  assert.equal(json.outliers[0].trackId, 't3');
  assert.equal(json.outliers[0].suggestedBpm, 126);
  assert.equal(json.outliers[0].direction, 'double');
  assert.equal(json.dawTarget, 'rekordbox');
});

test('enforces HTTP method, same-origin, 20KB payload cap, track bounds (2..30), and valid enum guards', async () => {
  // Method guard
  const getRes = await handleAiSetFlow(makeRequest(null, { method: 'GET' }), {});
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get('allow'), 'POST');
  assert.equal(getRes.headers.get('cache-control'), 'private, no-store');
  assert.equal(getRes.headers.get('x-robots-tag'), 'noindex, nofollow');

  // Cross-origin rejection
  const crossRes = await handleAiSetFlow(
    makeRequest({ tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' }, { origin: 'https://evil.example' }),
    {},
  );
  assert.equal(crossRes.status, 403);
  assert.equal((await crossRes.json()).error, 'invalid_origin');

  // Missing Origin and Referer rejection
  const noOriginRes = await handleAiSetFlow(
    makeRequest({ tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' }, { origin: null }),
    {},
  );
  assert.equal(noOriginRes.status, 403);
  assert.equal((await noOriginRes.json()).error, 'invalid_origin');

  // Missing Origin + cross-origin Referer rejection
  const badRefererRes = await handleAiSetFlow(
    makeRequest(
      { tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' },
      { origin: null, headers: { referer: 'https://evil.example/batch/' } },
    ),
    {},
  );
  assert.equal(badRefererRes.status, 403);
  assert.equal((await badRefererRes.json()).error, 'invalid_origin');

  // Missing Origin + same-origin Referer allowed
  const sameRefererRes = await handleAiSetFlow(
    makeRequest(
      { tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' },
      { origin: null, headers: { referer: `${ORIGIN}/batch/` } },
    ),
    {},
  );
  assert.equal(sameRefererRes.status, 200);

  // Content-Type enforcement (415 for text/plain or missing)
  const textPlainRes = await handleAiSetFlow(
    makeRequest(
      { tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' },
      { headers: { 'content-type': 'text/plain' } },
    ),
    {},
  );
  assert.equal(textPlainRes.status, 415);
  assert.equal((await textPlainRes.json()).error, 'unsupported_media_type');

  const noCtHeaders = new Headers({ origin: ORIGIN });
  const missingCtRes = await handleAiSetFlow(
    new Request(`${ORIGIN}/api/ai-set-flow`, {
      method: 'POST',
      headers: noCtHeaders,
      body: JSON.stringify({ tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' }),
    }),
    {},
  );
  assert.equal(missingCtRes.status, 415);

  const charsetJsonRes = await handleAiSetFlow(
    makeRequest(
      { tracks: SAMPLE_CRATE, energyCurve: 'warmup', dawTarget: 'ableton' },
      { headers: { 'content-type': 'application/json; charset=utf-8' } },
    ),
    {},
  );
  assert.equal(charsetJsonRes.status, 200);

  // > 20KB payload rejection
  const oversized = JSON.stringify({
    tracks: SAMPLE_CRATE,
    energyCurve: 'warmup',
    dawTarget: 'ableton',
    pad: 'x'.repeat(21 * 1024),
  });
  const bigRes = await handleAiSetFlow(makeRequest(null, { rawBody: oversized }), {});
  assert.equal(bigRes.status, 413);
  assert.equal((await bigRes.json()).error, 'payload_too_large');

  // Fewer than 2 tracks
  const oneRes = await handleAiSetFlow(
    makeRequest({ tracks: [SAMPLE_CRATE[0]], energyCurve: 'warmup', dawTarget: 'ableton' }),
    {},
  );
  assert.equal(oneRes.status, 400);
  assert.equal((await oneRes.json()).error, 'invalid_track_count');

  // More than 30 tracks
  const thirtyOne = Array.from({ length: 31 }, (_, i) => ({
    id: `tr_${i}`,
    label: `Loop_${i}.wav`,
    bpm: 124,
    camelot: '8A',
  }));
  const tooManyRes = await handleAiSetFlow(
    makeRequest({ tracks: thirtyOne, energyCurve: 'warmup', dawTarget: 'ableton' }),
    {},
  );
  assert.equal(tooManyRes.status, 400);
  assert.equal((await tooManyRes.json()).error, 'invalid_track_count');

  // Invalid energyCurve & dawTarget
  const badCurve = await handleAiSetFlow(
    makeRequest({ tracks: SAMPLE_CRATE.slice(0, 2), energyCurve: 'rave', dawTarget: 'ableton' }),
    {},
  );
  assert.equal(badCurve.status, 400);
  assert.equal((await badCurve.json()).error, 'invalid_energy_curve');

  const badDaw = await handleAiSetFlow(
    makeRequest({ tracks: SAMPLE_CRATE.slice(0, 2), energyCurve: 'warmup', dawTarget: 'protools' }),
    {},
  );
  assert.equal(badDaw.status, 400);
  assert.equal((await badDaw.json()).error, 'invalid_daw_target');
});

test('strict zero-PII and zero-audio guard rejects emails, Windows/Unix full paths, and audio blobs', async () => {
  // Email in track label
  const emailRes = await handleAiSetFlow(makeRequest({
    tracks: [
      { id: '1', label: 'dj.alex@studio.com_124BPM.wav', bpm: 124, camelot: '8A' },
      { id: '2', label: 'Club_Tool.wav', bpm: 125, camelot: '9A' },
    ],
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  }), {});
  assert.equal(emailRes.status, 400);
  const emailJson = await emailRes.json();
  assert.equal(emailJson.error, 'pii_or_path_rejected');
  assert.equal(emailJson.reason, 'email_detected');

  // Windows full path
  const winPathRes = await handleAiSetFlow(makeRequest({
    tracks: [
      { id: '1', label: 'C:\\Users\\alex\\Music\\House_Loop.wav', bpm: 124, camelot: '8A' },
      { id: '2', label: 'Club_Tool.wav', bpm: 125, camelot: '9A' },
    ],
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  }), {});
  assert.equal(winPathRes.status, 400);
  const winJson = await winPathRes.json();
  assert.equal(winJson.error, 'pii_or_path_rejected');
  assert.equal(winJson.reason, 'file_path_detected');

  // macOS/Linux full path
  const unixPathRes = await handleAiSetFlow(makeRequest({
    tracks: [
      { id: '1', label: '/Users/alex/Downloads/Set_Track.wav', bpm: 124, camelot: '8A' },
      { id: '2', label: 'Club_Tool.wav', bpm: 125, camelot: '9A' },
    ],
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  }), {});
  assert.equal(unixPathRes.status, 400);
  assert.equal((await unixPathRes.json()).reason, 'file_path_detected');

  // Audio blob field
  const blobRes = await handleAiSetFlow(makeRequest({
    tracks: SAMPLE_CRATE.slice(0, 2),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
    audioBase64: 'UklGRiQAAABXQVZF',
  }), {});
  assert.equal(blobRes.status, 400);
  assert.equal((await blobRes.json()).error, 'audio_payload_forbidden');

  // Data URI audio string in label
  const dataUriRes = await handleAiSetFlow(makeRequest({
    tracks: [
      { id: '1', label: 'data:audio/wav;base64,UklGRg==', bpm: 124, camelot: '8A' },
      { id: '2', label: 'Club_Tool.wav', bpm: 125, camelot: '9A' },
    ],
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  }), {});
  assert.equal(dataUriRes.status, 400);
  assert.equal((await dataUriRes.json()).error, 'audio_payload_forbidden');
});

test('enforces per-IP rate limiting with 429 and Retry-After header', async () => {
  const payload = { tracks: SAMPLE_CRATE.slice(0, 2), energyCurve: 'warmup', dawTarget: 'rekordbox' };
  for (let i = 0; i < 24; i++) {
    const res = await handleAiSetFlow(makeRequest(payload, { headers: { 'cf-connecting-ip': '203.0.113.42' } }), {});
    assert.equal(res.status, 200);
  }
  const blocked = await handleAiSetFlow(makeRequest(payload, { headers: { 'cf-connecting-ip': '203.0.113.42' } }), {});
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
  assert.equal((await blocked.json()).error, 'rate_limited');
});

test('detectTempoOutliers catches half-time (64 in 128), double-time (172 in 86), and 50/50 split Trap (70/140) crates', () => {
  // Single half-time outlier
  const half = detectTempoOutliers([
    { id: 'a', label: 'A', bpm: 126, camelot: '8A' },
    { id: 'b', label: 'B', bpm: 128, camelot: '9A' },
    { id: 'c', label: 'C', bpm: 64, camelot: '10A' },
    { id: 'd', label: 'D', bpm: 130, camelot: '11A' },
  ]);
  assert.equal(half.outliers.length, 1);
  assert.equal(half.outliers[0].trackId, 'c');
  assert.equal(half.outliers[0].multiplier, 2);
  assert.equal(half.outliers[0].suggestedBpm, 128);
  assert.equal(half.outliers[0].direction, 'double');

  // Single double-time outlier
  const dbl = detectTempoOutliers([
    { id: 'a', label: 'A', bpm: 84, camelot: '4A' },
    { id: 'b', label: 'B', bpm: 86, camelot: '5A' },
    { id: 'c', label: 'C', bpm: 172, camelot: '6A' },
    { id: 'd', label: 'D', bpm: 88, camelot: '7A' },
  ]);
  assert.equal(dbl.outliers.length, 1);
  assert.equal(dbl.outliers[0].trackId, 'c');
  assert.equal(dbl.outliers[0].multiplier, 0.5);
  assert.equal(dbl.outliers[0].suggestedBpm, 86);
  assert.equal(dbl.outliers[0].direction, 'halve');

  // 50/50 split half-time Trap crate (3 at 70-72.5, 3 at 140-144)
  const trap = detectTempoOutliers([
    { id: 't1', label: 'T1', bpm: 140, camelot: '4A' },
    { id: 't2', label: 'T2', bpm: 71, camelot: '4A' },
    { id: 't3', label: 'T3', bpm: 142, camelot: '5A' },
    { id: 't4', label: 'T4', bpm: 72.5, camelot: '5B' },
    { id: 't5', label: 'T5', bpm: 144, camelot: '6A' },
    { id: 't6', label: 'T6', bpm: 70, camelot: '7A' },
  ]);
  assert.equal(trap.anchorBpm, 142);
  assert.equal(trap.outliers.length, 3);
  assert.deepEqual(
    trap.outliers.map((o) => [o.trackId, o.suggestedBpm]),
    [['t2', 142], ['t4', 145], ['t6', 140]],
  );
});

test('Camelot wheel scoring, energy curve ordering, Key-Lock >4% warning, DAW checklist, and filename audit work accurately', () => {
  assert.equal(scoreCamelotTransition('8A', '8A').label, 'Exact Lock');
  assert.equal(scoreCamelotTransition('8A', '9A').label, 'Harmonic +1');
  assert.equal(scoreCamelotTransition('8A', '7A').label, 'Harmonic -1');
  assert.equal(scoreCamelotTransition('8A', '8B').label, 'Relative Shift');
  assert.equal(scoreCamelotTransition('8A', '10A').label, 'Energy Lift +2');
  assert.equal(scoreCamelotTransition('8A', '3A').label, 'Energy Lift +7');
  assert.equal(scoreCamelotTransition('8A', '2A').label, 'BPM Bridge');

  // Verify Key-Lock > 4% trigger on wider tempo jump
  const validated = validatePayload({
    tracks: [
      { bpm: 120, camelot: '8A', energy: 2 },
      { bpm: 128, camelot: '8A', energy: 5 },
    ],
    energyCurve: 'warmup',
    dawTarget: 'ableton',
  });
  assert.equal(validated.ok, true);
  const res = buildDeterministicSetFlow(validated.data);
  assert.equal(res.orderedTracks[0].id, 't1');
  assert.equal(res.orderedTracks[1].id, 't2');
  assert.equal(res.transitions[0].pitchShiftPct, 6.67);
  assert.equal(res.transitions[0].keyLockWarning, true);
  assert.match(res.transitions[0].producerTip, /Key-Lock/i);
  assert.equal(res.dawName, 'Ableton Live');
  assert.ok(res.dawChecklist.some((c) => /Complex Pro/i.test(c.detail)));
  assert.equal('filenameAudit' in res, false, 'server must not return dead anonymous filenameAudit payload');
  assert.equal(res.orderedTracks[0].label, 'Track 1');
  assert.equal(res.orderedTracks[0].keyName, 'A minor');

  const localRes = analyzeCrateLocally(CRATE_PRESETS[0].tracks, 'warmup', 'ableton');
  assert.equal(localRes.filenameAudit.standard, 'BPM_Key_Title');

  // Verify cooldown reverses direction cleanly
  const coolValidated = validatePayload({
    tracks: [
      { bpm: 120, camelot: '8A', energy: 1 },
      { bpm: 124, camelot: '9A', energy: 3 },
      { bpm: 128, camelot: '10A', energy: 5 },
    ],
    energyCurve: 'cooldown',
    dawTarget: 'flstudio',
  });
  const coolRes = buildDeterministicSetFlow(coolValidated.data);
  assert.equal(coolRes.orderedTracks[0].id, 't3');
  assert.equal(coolRes.orderedTracks[2].id, 't1');
  assert.equal(coolRes.dawName, 'FL Studio');
  assert.ok(coolRes.dawChecklist.some((c) => /Stretch/i.test(c.title)));

  // Verify larger crate (15 tracks) uses greedy + 2-opt path cleanly
  const fifteen = Array.from({ length: 15 }, (_, i) => ({
    bpm: 120 + (i % 6) * 1.5,
    camelot: `${(i % 12) + 1}A`,
    energy: (i % 5) + 1,
  }));
  const largeValid = validatePayload({ tracks: fifteen, energyCurve: 'journey', dawTarget: 'serato' });
  const largeRes = buildDeterministicSetFlow(largeValid.data);
  assert.equal(largeRes.orderedTracks.length, 15);
  assert.equal(largeRes.transitions.length, 14);
  assert.equal(largeRes.dawName, 'Serato DJ Pro');
});

test('pluggable OpenAI-compatible LLM returns mode:"ai" when valid JSON succeeds and falls back cleanly on error or invalid JSON', async () => {
  const payload = {
    tracks: SAMPLE_CRATE.slice(0, 3),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  };

  let capturedUrl = '';
  let capturedAuth = '';
  let capturedModel = '';

  const okFetch = async (url, init) => {
    capturedUrl = String(url);
    capturedAuth = init.headers.Authorization;
    const reqBody = JSON.parse(init.body);
    capturedModel = reqBody.model;
    return Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            summary: 'AI-tuned 122–126 BPM deep house warmup with clean 8A to 9A lift after fixing the 63 BPM half-time tag.',
            transitionTips: [
              {
                index: 1,
                blendWindow: '32-bar warm bass-swap',
                producerTip: 'Hold the opening hats through bar 16, swap low EQ cleanly at phrase boundary.',
              },
            ],
            dawProTip: {
              title: 'Export Rekordbox MyTag Energy Colors',
              detail: 'Assign amber color tags to 8A/9A warmups so booth browsing stays instant under dim club lighting.',
            },
          }),
        },
      }],
    });
  };

  const aiRes = await handleAiSetFlow(
    makeRequest(payload),
    {
      AI_API_KEY: 'sk-test-123',
      AI_BASE_URL: 'https://custom-llm.example/v1/',
      AI_MODEL: 'custom-dj-v1',
    },
    okFetch,
  );
  assert.equal(aiRes.status, 200);
  const aiJson = await aiRes.json();
  assert.equal(capturedUrl, 'https://custom-llm.example/v1/chat/completions');
  assert.equal(capturedAuth, 'Bearer sk-test-123');
  assert.equal(capturedModel, 'custom-dj-v1');
  assert.equal(aiJson.mode, 'ai');
  assert.match(aiJson.summary, /AI-tuned 122–126 BPM/);
  assert.equal(aiJson.transitions[0].blendWindow, '32-bar warm bass-swap');
  assert.ok(aiJson.dawChecklist.some((item) => item.id === 'ai-producer-tip'));

  // Malformed LLM JSON -> graceful deterministic fallback
  const badJsonFetch = async () => Response.json({
    choices: [{ message: { content: 'not valid json {{{' } }],
  });
  const fallback1 = await handleAiSetFlow(makeRequest(payload), { OPENAI_API_KEY: 'sk-test' }, badJsonFetch);
  assert.equal(fallback1.status, 200);
  assert.equal((await fallback1.json()).mode, 'deterministic');

  // LLM HTTP 500 -> graceful deterministic fallback
  const errorFetch = async () => new Response('upstream error', { status: 500 });
  const fallback2 = await handleAiSetFlow(makeRequest(payload), { DEEPSEEK_API_KEY: 'ds-test' }, errorFetch);
  assert.equal(fallback2.status, 200);
  assert.equal((await fallback2.json()).mode, 'deterministic');

  // LLM echoing unsafe PII -> rejected by validator & falls back cleanly
  const unsafeFetch = async () => Response.json({
    choices: [{ message: { content: JSON.stringify({ summary: 'Email producer@evil.com for mastering', transitionTips: [] }) } }],
  });
  const fallback3 = await handleAiSetFlow(makeRequest(payload), { AI_API_KEY: 'sk-test' }, unsafeFetch);
  assert.equal(fallback3.status, 200);
  assert.equal((await fallback3.json()).mode, 'deterministic');

  // LLM returning banned AI cliché words -> rejected & falls back cleanly
  for (const clichéPayload of [
    { summary: 'Tracks blend seamlessly across 122-126 BPM.', transitionTips: [] },
    { summary: 'Clean warmup set.', transitionTips: [{ index: 1, producerTip: 'Delve into the highs at bar 9.' }] },
    { summary: 'Clean warmup set.', transitionTips: [], dawProTip: { title: 'Fast prep', detail: 'Streamline your booth USB export.' } },
    { summary: 'Clean warmup set.', transitionTips: [], dawProTip: { title: 'Easy grid', detail: 'Keep warping effortless on beat 1.' } },
  ]) {
    const clichéFetch = async () => Response.json({
      choices: [{ message: { content: JSON.stringify(clichéPayload) } }],
    });
    const fallbackCliche = await handleAiSetFlow(makeRequest(payload), { AI_API_KEY: 'sk-test' }, clichéFetch);
    assert.equal(fallbackCliche.status, 200);
    assert.equal((await fallbackCliche.json()).mode, 'deterministic');
  }
});

test('deterministic outputs across all presets, DAWs, and curves contain zero banned AI words', () => {
  const curves = ['warmup', 'peak', 'journey', 'cooldown'];
  const daws = ['ableton', 'rekordbox', 'serato', 'flstudio'];

  for (const preset of CRATE_PRESETS) {
    for (const curve of curves) {
      for (const daw of daws) {
        const local = analyzeCrateLocally(preset.tracks, curve, daw);
        const localText = JSON.stringify({
          summary: local.summary,
          tips: local.transitions.map((t) => t.producerTip),
          checklist: local.dawChecklist,
        });
        assert.equal(BANNED_AI_WORDS_RE.test(localText), false, `local preset ${preset.id}/${curve}/${daw} matched banned word`);

        const validated = validatePayload({
          tracks: preset.tracks.map(({ bpm, camelot, energy }) => ({ bpm, camelot, energy })),
          energyCurve: curve,
          dawTarget: daw,
        });
        assert.equal(validated.ok, true);
        const server = buildDeterministicSetFlow(validated.data);
        assert.equal('filenameAudit' in server, false);
        const serverText = JSON.stringify({
          summary: server.summary,
          tips: server.transitions.map((t) => t.producerTip),
          checklist: server.dawChecklist,
        });
        assert.equal(BANNED_AI_WORDS_RE.test(serverText), false, `server preset ${preset.id}/${curve}/${daw} matched banned word`);
      }
    }
  }
});

test('dynamic max_tokens, Top-12 priority transition selection, and upgraded Club DJ prompt work for 20-track crates', async () => {
  assert.equal(computeLlmMaxTokens(5), 925);
  assert.equal(computeLlmMaxTokens(12), 1590);
  assert.equal(computeLlmMaxTokens(25), 2200);

  const twentyTracks = Array.from({ length: 20 }, (_, i) => ({
    bpm: i === 4 ? 62 : i === 15 ? 136 : 124 + (i % 4) * 0.5,
    camelot: i === 10 ? '2B' : `${((i % 3) + 8)}A`,
    energy: i === 15 ? 5 : (i % 3) + 2,
  }));

  const validated = validatePayload({ tracks: twentyTracks, energyCurve: 'journey', dawTarget: 'rekordbox' });
  assert.equal(validated.ok, true);
  const baseline = buildDeterministicSetFlow(validated.data);
  const selected = selectPriorityTransitions(baseline, 12);
  assert.equal(selected.length, 12);
  assert.ok(selected.some((tr) => tr.needsTempoFix), 'outlier transition must be prioritized');
  assert.ok(selected.some((tr) => tr.keyLockWarning), 'key-lock warning transition must be prioritized');

  let capturedBody;
  const res = await handleAiSetFlow(
    makeRequest({ tracks: twentyTracks, energyCurve: 'journey', dawTarget: 'rekordbox' }),
    { AI_API_KEY: 'sk-test-123' },
    async (_, init) => {
      capturedBody = JSON.parse(init.body);
      return Response.json({
        choices: [{
          message: {
            content: '```json\n' + JSON.stringify({
              summary: '20-track crate from 124 to 136 BPM with half-time fix on t5 and key-lock ramp into t16.',
              transitionTips: [
                {
                  index: selected[0].index,
                  blendWindow: '16-bar HPF sweep',
                  producerTip: 'Engage Master Tempo and cut lows on bar 17 before opening the 180Hz filter.',
                },
              ],
              dawProTip: {
                title: 'Rekordbox ±10% Pitch Range',
                detail: 'Set CDJ pitch range to ±10% before exporting your USB crate so high-delta blends lock on grid.',
              },
            }) + '\n```',
          },
        }],
      });
    },
  );

  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.mode, 'ai');
  assert.equal(capturedBody.max_tokens, 2200);
  assert.equal(capturedBody.temperature, 0.3);

  const sysPrompt = capturedBody.messages[0].content;
  assert.match(sysPrompt, /Master Tempo/);
  assert.match(sysPrompt, /Complex Pro/);
  assert.match(sysPrompt, /Pitch 'n Time/);
  assert.match(sysPrompt, /Stretch Pro/);
  assert.match(sysPrompt, /8\/16\/32-bar/);
  assert.match(sysPrompt, /BANNED AI WORDS/);

  const userContent = capturedBody.messages[1].content;
  const userJson = JSON.parse(userContent.slice(userContent.indexOf('\n') + 1));
  assert.equal(userJson.totalTransitions, 19);
  assert.equal(userJson.transitions.length, 12);
});

test('UI mount integrity: AiDjSetFlowPanel mounted on BatchPage and KeyBpmDetectorPage with isolated CSS and zero forbidden edits', () => {
  const batchPage = read('../components/native/BatchPage.tsx');
  const keyPage = read('../components/native/KeyBpmDetectorPage.tsx');
  const panel = read('../components/native/AiDjSetFlowPanel.tsx');
  const css = read('../components/native/ai-set-flow.css');

  assert.match(batchPage, /AiDjSetFlowPanel/);
  assert.match(batchPage, /id="ai-set-flow"/);
  assert.match(keyPage, /AiDjSetFlowPanel/);
  assert.match(keyPage, /id="ai-set-flow"/);
  assert.match(panel, /import '\.\/ai-set-flow\.css'/);
  assert.match(panel, /Zero audio uploaded/i);
  assert.match(panel, /BPM, Camelot key, energy level, energy curve and DAW target/i);
  assert.match(panel, /titles and filenames stay on your device/i);
  assert.doesNotMatch(panel, /Camelot tags only|Only BPM/i);
  assert.match(panel, /needsRenameCount > 3 \|\| tracks\.length > 3/);
  assert.match(panel, /Review LoopBatch Pro — \$4\.99 once/);
  assert.match(panel, /Keep exporting 3 loops at a time for free/);
  assert.match(panel, /mapping\.csv/);
  assert.match(panel, /50 loops\/batch/);
  assert.match(panel, /100% offline Web Audio decoding/);
  assert.match(panel, /One-time \$4\.99 USD before tax\. No subscription\./);
  assert.equal(/\$12\b/.test(panel), false, 'never write forbidden $12 price');
  assert.match(css, /\.asf-deck\b/);
  assert.match(css, /\.asf-pro-bridge\b/);
  assert.equal(/purple|violet|indigo/i.test(css), false, 'avoid generic dark-purple SaaS styling');
});

test('timeout constants and budget enforce 20s primary + 14s fallback (34s total)', async () => {
  assert.equal(PRIMARY_ATTEMPT_TIMEOUT_MS, 20_000);
  assert.equal(FALLBACK_ATTEMPT_TIMEOUT_MS, 14_000);
  assert.equal(TOTAL_LLM_BUDGET_MS, 34_000);

  const payload = {
    tracks: SAMPLE_CRATE.slice(0, 3),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  };
  const validReply = {
    summary: 'Three-track crate from 122 to 126 BPM with half-time fix on t3.',
    transitionTips: [
      { index: 1, blendWindow: '16-bar bass-swap', producerTip: 'Keep lows clean across bar 17 on t1 into t2.' },
    ],
  };

  // Primary succeeds -> single 20s timer
  const timeoutsOk = [];
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => {
    timeoutsOk.push(ms);
    return origSetTimeout(fn, ms, ...args);
  };
  try {
    const res = await handleAiSetFlow(
      makeRequest(payload),
      {
        AI_API_KEY: 'cf-test-key',
        AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1',
        AI_MODEL: WORKERS_AI_LLAMA_MODEL,
      },
      async () => Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] }),
    );
    assert.equal(res.status, 200);
    assert.equal((await res.json()).mode, 'ai');
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
  assert.deepEqual(timeoutsOk, [20_000]);

  // Primary fails -> second 14s timer
  const timeoutsFailover = [];
  globalThis.setTimeout = (fn, ms, ...args) => {
    timeoutsFailover.push(ms);
    return origSetTimeout(fn, ms, ...args);
  };
  try {
    let call = 0;
    const res = await handleAiSetFlow(
      makeRequest(payload),
      {
        AI_API_KEY: 'cf-test-key',
        AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1',
        AI_MODEL: WORKERS_AI_LLAMA_MODEL,
      },
      async () => {
        call++;
        if (call === 1) return new Response('primary timeout', { status: 504 });
        return Response.json({ choices: [{ message: { content: JSON.stringify(validReply) } }] });
      },
    );
    assert.equal(res.status, 200);
    assert.equal((await res.json()).mode, 'ai');
    assert.equal(call, 2);
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
  assert.deepEqual(timeoutsFailover, [20_000, 14_000]);
});

test('resolveLlmConfig supports AI_API_BASE_URL alias, Workers AI auto-pairing, short aliases, and explicit disable', () => {
  const cfBase = 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1';

  // AI_API_BASE_URL alias + trailing slash + Llama -> Mistral auto-pair
  const cfg1 = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: `${cfBase}///`,
    AI_MODEL: WORKERS_AI_LLAMA_MODEL,
  });
  assert.equal(cfg1.baseUrl, cfBase);
  assert.equal(cfg1.endpointUrl, `${cfBase}/chat/completions`);
  assert.equal(cfg1.model, WORKERS_AI_LLAMA_MODEL);
  assert.equal(cfg1.fallbackModel, WORKERS_AI_MISTRAL_MODEL);

  // AI_BASE_URL takes precedence over AI_API_BASE_URL + Mistral -> Llama auto-pair
  const cfg2 = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_BASE_URL: `${cfBase}/chat/completions`,
    AI_API_BASE_URL: 'https://ignored.example/v1',
    AI_MODEL: WORKERS_AI_MISTRAL_MODEL,
  });
  assert.equal(cfg2.endpointUrl, `${cfBase}/chat/completions`);
  assert.equal(cfg2.model, WORKERS_AI_MISTRAL_MODEL);
  assert.equal(cfg2.fallbackModel, WORKERS_AI_LLAMA_MODEL);

  // Short Workers AI alias normalization
  const cfgAlias = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: cfBase,
    AI_MODEL: 'llama-3.3-70b-instruct-fp8-fast',
  });
  assert.equal(cfgAlias.model, WORKERS_AI_LLAMA_MODEL);
  assert.equal(cfgAlias.fallbackModel, WORKERS_AI_MISTRAL_MODEL);

  const cfgMistralAlias = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: cfBase,
    AI_MODEL: 'mistral-small-3.1-24b-instruct',
  });
  assert.equal(cfgMistralAlias.model, WORKERS_AI_MISTRAL_MODEL);
  assert.equal(cfgMistralAlias.fallbackModel, WORKERS_AI_LLAMA_MODEL);

  // Default model on Workers AI URL is Llama 3.3 70B with Mistral fallback
  const cfgDefault = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: cfBase,
  });
  assert.equal(cfgDefault.model, WORKERS_AI_LLAMA_MODEL);
  assert.equal(cfgDefault.fallbackModel, WORKERS_AI_MISTRAL_MODEL);

  // Explicit AI_FALLBACK_MODEL=none / NONE / off / false disables auto-fallback
  for (const off of ['none', 'NONE', 'off', 'false', 'disabled']) {
    const cfgOff = resolveLlmConfig({
      AI_API_KEY: 'cf-key',
      AI_API_BASE_URL: cfBase,
      AI_MODEL: WORKERS_AI_LLAMA_MODEL,
      AI_FALLBACK_MODEL: off,
    });
    assert.equal(cfgOff.fallbackModel, undefined, `expected fallback disabled for ${off}`);
  }

  // Deduplicate identical explicit fallback (with whitespace)
  const cfgSame = resolveLlmConfig({
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: cfBase,
    AI_MODEL: WORKERS_AI_LLAMA_MODEL,
    AI_FALLBACK_MODEL: `  ${WORKERS_AI_LLAMA_MODEL}  `,
  });
  assert.equal(cfgSame.fallbackModel, undefined);

  // Non-Workers-AI URL without AI_FALLBACK_MODEL does not auto-pair
  const cfgOther = resolveLlmConfig({
    AI_API_KEY: 'sk-key',
    AI_BASE_URL: 'https://api.openai.com/v1',
    AI_MODEL: 'gpt-4o-mini',
  });
  assert.equal(cfgOther.fallbackModel, undefined);
});

test('dual-model failover handles abort, HTTP 500, bad JSON, banned word, none-disable, and double failure', async () => {
  const cfEnv = {
    AI_API_KEY: 'cf-key',
    AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1',
    AI_MODEL: WORKERS_AI_LLAMA_MODEL,
  };
  const payload = {
    tracks: SAMPLE_CRATE.slice(0, 3),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  };
  const goodReply = {
    summary: 'Three-track crate from 122 to 126 BPM with half-time fix on t3.',
    transitionTips: [
      { index: 1, blendWindow: '16-bar bass-swap', producerTip: 'Keep lows tight and swap at bar 17.' },
    ],
  };

  // 1) Primary throws AbortError -> fallback succeeds
  const modelsAbort = [];
  const resAbort = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    const model = JSON.parse(init.body).model;
    modelsAbort.push(model);
    if (model === WORKERS_AI_LLAMA_MODEL) throw new DOMException('Aborted', 'AbortError');
    return Response.json({ choices: [{ message: { content: JSON.stringify(goodReply) } }] });
  });
  assert.equal(resAbort.status, 200);
  assert.equal((await resAbort.json()).mode, 'ai');
  assert.deepEqual(modelsAbort, [WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);

  // 2) Primary returns HTTP 500 -> fallback succeeds
  const models500 = [];
  const res500 = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    const model = JSON.parse(init.body).model;
    models500.push(model);
    if (model === WORKERS_AI_LLAMA_MODEL) return new Response('err', { status: 500 });
    return Response.json({ choices: [{ message: { content: JSON.stringify(goodReply) } }] });
  });
  assert.equal((await res500.json()).mode, 'ai');
  assert.deepEqual(models500, [WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);

  // 3) Primary returns malformed JSON -> fallback succeeds
  const modelsBad = [];
  const resBad = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    const model = JSON.parse(init.body).model;
    modelsBad.push(model);
    if (model === WORKERS_AI_LLAMA_MODEL) return Response.json({ choices: [{ message: { content: '{bad' } }] });
    return Response.json({ choices: [{ message: { content: JSON.stringify(goodReply) } }] });
  });
  assert.equal((await resBad.json()).mode, 'ai');
  assert.deepEqual(modelsBad, [WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);

  // 4) Primary returns banned word ("seamlessly") -> fallback succeeds
  const modelsBanned = [];
  const resBanned = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    const model = JSON.parse(init.body).model;
    modelsBanned.push(model);
    if (model === WORKERS_AI_LLAMA_MODEL) {
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ summary: 'Tracks blend seamlessly across 122-126 BPM.' }) } }],
      });
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(goodReply) } }] });
  });
  assert.equal((await resBanned.json()).mode, 'ai');
  assert.deepEqual(modelsBanned, [WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);

  // 5) Primary succeeds -> fallback NOT called
  const modelsOk = [];
  const resOk = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    modelsOk.push(JSON.parse(init.body).model);
    return Response.json({ choices: [{ message: { content: JSON.stringify(goodReply) } }] });
  });
  assert.equal((await resOk.json()).mode, 'ai');
  assert.deepEqual(modelsOk, [WORKERS_AI_LLAMA_MODEL]);

  // 6) AI_FALLBACK_MODEL=none skips fallback even on Workers AI URL
  const modelsNoFallback = [];
  const resNoFallback = await handleAiSetFlow(
    makeRequest(payload),
    { ...cfEnv, AI_FALLBACK_MODEL: 'none' },
    async (_url, init) => {
      modelsNoFallback.push(JSON.parse(init.body).model);
      return new Response('err', { status: 500 });
    },
  );
  assert.equal(resNoFallback.status, 200);
  assert.equal((await resNoFallback.json()).mode, 'deterministic');
  assert.deepEqual(modelsNoFallback, [WORKERS_AI_LLAMA_MODEL]);

  // 7) Both primary and fallback fail -> 200 deterministic with private no-store headers
  const modelsBothFail = [];
  const resBothFail = await handleAiSetFlow(makeRequest(payload), cfEnv, async (_url, init) => {
    modelsBothFail.push(JSON.parse(init.body).model);
    return new Response('down', { status: 502 });
  });
  assert.equal(resBothFail.status, 200);
  assert.equal(resBothFail.headers.get('cache-control'), 'private, no-store');
  assert.equal(resBothFail.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await resBothFail.json()).mode, 'deterministic');
  assert.deepEqual(modelsBothFail, [WORKERS_AI_LLAMA_MODEL, WORKERS_AI_MISTRAL_MODEL]);
});

test('extractUpstreamLlmPayload unwraps Cloudflare native {result:{response}}, fences, and prose wrappers', async () => {
  const payload = {
    tracks: SAMPLE_CRATE.slice(0, 3),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  };
  const cueObj = {
    summary: 'CF-native 122–126 BPM crate with half-time fix on t3.',
    transitionTips: [
      { index: 1, blendWindow: '16-bar EQ swap', producerTip: 'Swap lows on phrase bar 17 between t1 and t2.' },
    ],
    dawProTip: {
      title: 'Lock Export Grids',
      detail: 'Verify 1.1 markers in Rekordbox before syncing to USB.',
    },
  };

  // Direct helper checks
  assert.deepEqual(extractUpstreamLlmPayload({ result: { response: cueObj } }), cueObj);
  assert.deepEqual(extractUpstreamLlmPayload({ result: { response: [cueObj] } }), cueObj);
  assert.deepEqual(extractUpstreamLlmPayload({ response: JSON.stringify(cueObj) }), cueObj);
  assert.equal(extractUpstreamLlmPayload(null), null);
  assert.equal(extractUpstreamLlmPayload({}), null);

  // 1) Cloudflare native { result: { response: object } }
  const resObj = await handleAiSetFlow(
    makeRequest(payload),
    { AI_API_KEY: 'cf-key', AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/a/ai/v1' },
    async () => Response.json({ result: { response: cueObj } }),
  );
  assert.equal(resObj.status, 200);
  const jsonObj = await resObj.json();
  assert.equal(jsonObj.mode, 'ai');
  assert.equal(jsonObj.summary, cueObj.summary);
  assert.equal(jsonObj.transitions[0].blendWindow, '16-bar EQ swap');
  assert.ok(jsonObj.dawChecklist.some((item) => item.id === 'ai-producer-tip'));

  // 2) Cloudflare native fenced string with surrounding prose
  const resFenced = await handleAiSetFlow(
    makeRequest(payload),
    { AI_API_KEY: 'cf-key', AI_API_BASE_URL: 'https://api.cloudflare.com/client/v4/accounts/a/ai/v1' },
    async () => Response.json({
      result: { response: `Here is your cue sheet:\n\`\`\`json\n${JSON.stringify(cueObj)}\n\`\`\`\nDone!` },
    }),
  );
  assert.equal(resFenced.status, 200);
  assert.equal((await resFenced.json()).mode, 'ai');

  // 3) OpenAI choices[0].message.content wrapped in prose without fences
  const resProse = await handleAiSetFlow(
    makeRequest(payload),
    { AI_API_KEY: 'sk-test' },
    async () => Response.json({
      choices: [{ message: { content: `Cue notes below:\n${JSON.stringify(cueObj)}\nEnjoy the set.` } }],
    }),
  );
  assert.equal(resProse.status, 200);
  const jsonProse = await resProse.json();
  assert.equal(jsonProse.mode, 'ai');
  assert.equal(jsonProse.summary, cueObj.summary);
});

test('Mistral single-element string array auto-join tolerance and strict rejection of invalid/PII/banned arrays', () => {
  const validated = validatePayload({
    tracks: SAMPLE_CRATE.slice(0, 3),
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
  });
  assert.equal(validated.ok, true);
  const baseline = buildDeterministicSetFlow(validated.data);

  // Valid single-element string arrays + string numeric index "1"
  const merged = validateAndMergeLlmOutput({
    summary: ['Clean 122–126 BPM crate with t3 half-time correction.'],
    transitionTips: [
      {
        index: '1',
        blendWindow: ['16-bar HPF blend'],
        producerTip: ['Roll 180Hz HPF over bars 9–16 then swap bass on bar 17.'],
      },
    ],
    dawProTip: {
      title: ['Check Rekordbox Master Tempo'],
      detail: ['Keep Master Tempo active with ±10% pitch range for clean blends.'],
    },
  }, baseline);
  assert.ok(merged);
  assert.equal(merged.mode, 'ai');
  assert.equal(merged.summary, 'Clean 122–126 BPM crate with t3 half-time correction.');
  assert.equal(merged.transitions[0].blendWindow, '16-bar HPF blend');
  assert.equal(merged.transitions[0].producerTip, 'Roll 180Hz HPF over bars 9–16 then swap bass on bar 17.');
  assert.ok(merged.dawChecklist.some((c) => c.id === 'ai-producer-tip' && c.title === 'Check Rekordbox Master Tempo'));

  // Reject invalid, multi-element, non-string, banned-word, PII, and path arrays
  const badSummaries = [
    [],
    ['first', 'second'],
    [42],
    [null],
    ['Tracks blend seamlessly across 124 BPM.'],
    ['Email dj@studio.com for pack'],
    ['C:\\Users\\dj\\track.wav'],
  ];
  for (const bad of badSummaries) {
    assert.equal(validateAndMergeLlmOutput({ summary: bad, transitionTips: [] }, baseline), null, `expected null for ${JSON.stringify(bad)}`);
  }

  // Reject banned word inside tip array and invalid string index
  assert.equal(
    validateAndMergeLlmOutput({
      summary: 'Valid crate summary.',
      transitionTips: [{ index: 1, producerTip: ['Mix seamlessly at bar 9.'] }],
    }, baseline),
    null,
  );
  assert.equal(
    validateAndMergeLlmOutput({
      summary: 'Valid crate summary.',
      transitionTips: [{ index: '1.5', producerTip: 'Valid tip.' }],
    }, baseline),
    null,
  );
  assert.equal(
    validateAndMergeLlmOutput({
      summary: 'Valid crate summary.',
      dawProTip: 'not-an-object',
    }, baseline),
    null,
  );
});
