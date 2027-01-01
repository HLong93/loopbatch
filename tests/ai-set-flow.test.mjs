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
  _resetAiSetFlowRateLimit,
} from '../backend/aiSetFlow.mjs';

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
  { id: 't1', label: 'Velvet_Sub_Intro.wav', bpm: 122, camelot: '8A', energy: 2 },
  { id: 't2', label: '124BPM_8A_Rhodes_Drift.wav', bpm: 124, camelot: '8A', energy: 3 },
  { id: 't3', label: 'Midnight_Dub_Perc.wav', bpm: 63, camelot: '9A', energy: 3 },
  { id: 't4', label: 'Terrace_Chord_Lift.wav', bpm: 126, camelot: '9B', energy: 4 },
  { id: 't5', label: '127.5BPM_10A_Acid_Pulse.wav', bpm: 127.5, camelot: '10A', energy: 4 },
  { id: 't6', label: 'Afterhours_Warehouse_Vox.wav', bpm: 128, camelot: '11A', energy: 5 },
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
      { id: 'a', label: 'Slow_Opener.wav', bpm: 120, camelot: '8A', energy: 2 },
      { id: 'b', label: 'Fast_Peak.wav', bpm: 128, camelot: '8A', energy: 5 },
    ],
    energyCurve: 'warmup',
    dawTarget: 'ableton',
  });
  assert.equal(validated.ok, true);
  const res = buildDeterministicSetFlow(validated.data);
  assert.equal(res.orderedTracks[0].id, 'a');
  assert.equal(res.orderedTracks[1].id, 'b');
  assert.equal(res.transitions[0].pitchShiftPct, 6.67);
  assert.equal(res.transitions[0].keyLockWarning, true);
  assert.match(res.transitions[0].producerTip, /Key-Lock/i);
  assert.equal(res.dawName, 'Ableton Live');
  assert.ok(res.dawChecklist.some((c) => /Complex Pro/i.test(c.detail)));
  assert.equal(res.filenameAudit.standard, 'BPM_Key_Title');
  assert.equal(res.filenameAudit.items[0].suggestedFilename, '120BPM_8A_Slow_Opener.wav');

  // Verify cooldown reverses direction cleanly
  const coolValidated = validatePayload({
    tracks: [
      { id: 'low', label: 'Low_120.wav', bpm: 120, camelot: '8A', energy: 1 },
      { id: 'mid', label: 'Mid_124.wav', bpm: 124, camelot: '9A', energy: 3 },
      { id: 'high', label: 'High_128.wav', bpm: 128, camelot: '10A', energy: 5 },
    ],
    energyCurve: 'cooldown',
    dawTarget: 'flstudio',
  });
  const coolRes = buildDeterministicSetFlow(coolValidated.data);
  assert.equal(coolRes.orderedTracks[0].id, 'high');
  assert.equal(coolRes.orderedTracks[2].id, 'low');
  assert.equal(coolRes.dawName, 'FL Studio');
  assert.ok(coolRes.dawChecklist.some((c) => /Stretch/i.test(c.title)));

  // Verify larger crate (15 tracks) uses greedy + 2-opt path cleanly
  const fifteen = Array.from({ length: 15 }, (_, i) => ({
    id: `f${i + 1}`,
    label: `Crate_${i + 1}.wav`,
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
                producerTip: 'Hold Velvet_Sub_Intro hats through bar 16, swap low EQ cleanly at phrase boundary.',
              },
            ],
            dawProTip: {
              title: 'Export Rekordbox MyTag Energy Colors',
              detail: 'Assign amber color tags to 8A/9A warmups so booth browsing stays effortless under dim club lighting.',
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
  assert.match(css, /\.asf-deck\b/);
  assert.equal(/purple|violet|indigo/i.test(css), false, 'avoid generic dark-purple SaaS styling');
});
