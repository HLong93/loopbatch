import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import { handleAiSetFlow, _resetAiSetFlowRateLimit } from '../backend/aiSetFlow.mjs';
import {
  CRATE_PRESETS, analyzeCrateLocally, requestAiSetFlow, exportSetSheetCsv, exportSetSheetMarkdown,
} from '../lib/ai-set-flow.ts';

const title = 'Studio +1 202-555-0142.wav';
const origin = 'https://audiobpmcalculator.com';
const mockEnv = { AI_API_KEY: 'mock-only', AI_BASE_URL: 'https://mock.invalid/v1' };
const tracks = CRATE_PRESETS[0].tracks.map((track, i) => ({
  ...track, id: `local-only-${i}`, keyName: 'private note', label: i === 0 || i === 2 ? title : track.label,
}));
const wire = tracks.map(({ bpm, camelot, energy }) => ({ bpm, camelot, energy }));
const request = (data) => new Request(`${origin}/api/ai-set-flow`, {
  method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
const modelReply = (data) => Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
beforeEach(() => _resetAiSetFlowRateLimit());

test('client sends only ordered musical data; original titles, IDs and exports survive offline', async () => {
  let body;
  const { result, source } = await requestAiSetFlow(tracks, 'warmup', 'rekordbox', async (_, init) => {
    body = JSON.parse(init.body);
    return new Response(null, { status: 503 });
  });
  assert.deepEqual(body, { tracks: wire, energyCurve: 'warmup', dawTarget: 'rekordbox' });
  assert.equal(source, 'local-fallback');
  assert.equal(result.outliers[0].label, title);
  assert.ok(exportSetSheetCsv(result).includes(title));
  assert.ok(exportSetSheetMarkdown(result).includes(title));
});

test('client never sends arbitrary text through enum fields', async () => {
  let calls = 0;
  const record = async () => { calls++; return new Response(null, { status: 400 }); };
  await requestAiSetFlow([{ ...tracks[0], camelot: title }, tracks[1]], 'cooldown', 'ableton', record);
  await requestAiSetFlow(tracks, title, 'ableton', record);
  await requestAiSetFlow(tracks, 'peak', title, record);
  assert.equal(calls, 0);
});

test('Worker rejects free text, unknown fields and non-scalar metadata without reflection or model calls', async () => {
  const bad = [
    { tracks: [{ ...wire[0], id: 't1', label: title }, { ...wire[1], id: 't2', label: 'Club.wav' }] },
    { tracks: wire, note: title }, { tracks: wire, energyCurve: ['peak'] },
    ...[{ label: title }, { label: 'Unreleased mix' }, { id: 'local-only-1' }, { keyName: title },
      { filename: title }, { durationSec: 312 }, { camelot: 'XYZ' }, { bpm: [122] }, { energy: '3' }]
      .map((fields) => ({ tracks: [{ ...wire[0], ...fields }, wire[1]] })),
  ];
  let calls = 0;
  for (const body of bad) {
    const res = await handleAiSetFlow(request(body), mockEnv, async () => { calls++; return new Response(null, { status: 503 }); });
    assert.equal(res.status, 400);
    assert.doesNotMatch(await res.text(), /Studio|202-555|Unreleased|local-only|XYZ/);
  }
  assert.equal(calls, 0);
  const routed = await worker.fetch(request(bad[0]), { NEXT_PUBLIC_SITE_URL: origin });
  assert.equal(routed.status, 400);
  assert.doesNotMatch(await routed.text(), /Studio|202-555/);
});

test('anonymous model prompt and response map back to the right local tracks after reordering and 2× fixes', async () => {
  let modelBody, responseBody;
  const { result, source } = await requestAiSetFlow(tracks, 'cooldown', 'ableton', async (url, init) => {
    const response = await handleAiSetFlow(
      new Request(origin + url, { ...init, headers: { ...init?.headers, origin } }),
      mockEnv,
      async (_, opts) => {
        modelBody = opts.body;
        return modelReply({ summary: 'Cool down gradually.', transitionTips: [{ index: 1, producerTip: 'Swap bass at bar 9.' }],
          dawProTip: { title: 'Warp', detail: 'Review the grid.' } });
      },
    );
    responseBody = await response.clone().text();
    return response;
  });
  assert.equal(source, 'api');
  for (const body of [modelBody, responseBody]) {
    assert.doesNotMatch(body, /202-555|(?<!FL )Studio|local-only|private note|Rhodes_Drift|Midnight_Dub|Terrace_Chord|Acid_Pulse|Warehouse_Vox/);
  }
  const userContent = JSON.parse(modelBody).messages[1].content;
  assert.doesNotMatch(userContent, /202-555|Studio|local-only|private note|Rhodes_Drift|Midnight_Dub|Terrace_Chord|Acid_Pulse|Warehouse_Vox/);
  assert.match(userContent, /dawTarget=ableton, energyCurve=cooldown/);
  const prompt = JSON.parse(userContent.slice(userContent.indexOf('\n') + 1));
  assert.equal(prompt.outliers[0].trackId, 't3');
  assert.equal(prompt.transitions[0].from, prompt.orderedTracks[0].id);
  assert.notEqual(prompt.orderedTracks[0].id, 't1');
  assert.equal(result.mode, 'ai');
  assert.equal(result.summary, 'Cool down gradually.');
  assert.equal(result.transitions[0].producerTip, 'Swap bass at bar 9.');
  assert.equal(result.dawChecklist.at(-1).title, 'Warp');
  const local = analyzeCrateLocally(tracks, 'cooldown', 'ableton');
  assert.deepEqual(result.orderedTracks, local.orderedTracks);
  assert.deepEqual(result.filenameAudit, local.filenameAudit);
  assert.deepEqual(result.outliers, local.outliers);
  for (const [i, cue] of result.transitions.entries()) {
    assert.equal(cue.fromLabel, local.orderedTracks[i].label);
    assert.equal(cue.toLabel, local.orderedTracks[i + 1].label);
  }
  assert.ok(exportSetSheetCsv(result).includes(title));
  assert.ok(exportSetSheetMarkdown(result).includes(title));
  const [fix] = result.outliers;
  assert.equal(fix.trackId, tracks[2].id);
  const corrected = tracks.map(t => t.id === fix.trackId ? { ...t, bpm: fix.suggestedBpm } : t);
  assert.equal(corrected[2].bpm, 126);
  assert.equal(analyzeCrateLocally(corrected, 'cooldown', 'ableton').outliers.length, 0);
});

test('deterministic results keep local audits and all Trap fixes; mismatched anonymous cues fall back', async () => {
  const preset = CRATE_PRESETS[1];
  const input = preset.tracks.map((t, i) => i ? t : { ...t, label: '140BPM_4A_DJ@example.test.wav' });
  const run = (fetchImpl) => requestAiSetFlow(input, preset.energyCurve, preset.dawTarget, fetchImpl);
  const { source, result } = await run((url, init) =>
    handleAiSetFlow(new Request(origin + url, { ...init, headers: { ...init?.headers, origin } })),
  );
  assert.equal(source, 'api');
  assert.equal(result.mode, 'deterministic');
  assert.ok(exportSetSheetCsv(result).includes(input[0].label));
  const fixes = new Map(result.outliers.map(o => [o.trackId, o.suggestedBpm]));
  assert.equal(fixes.size, 3);
  const corrected = input.map(t => ({ ...t, bpm: fixes.get(t.id) ?? t.bpm }));
  assert.equal(analyzeCrateLocally(corrected, preset.energyCurve, preset.dawTarget).outliers.length, 0);
  const mismatched = await run(async (url, init) => {
    const response = await handleAiSetFlow(new Request(origin + url, { ...init, headers: { ...init?.headers, origin } }));
    const data = await response.json();
    data.transitions[0].toId = 't99';
    return Response.json(data);
  });
  assert.equal(mismatched.source, 'local-fallback');
  assert.deepEqual(mismatched.result, result);
});

test('model contact details or filenames never appear in summaries, cues or DAW notes', async () => {
  for (const data of [
    { summary: 'Call +1 202-555-0142' },
    { summary: 'Safe', transitionTips: [{ index: 1, producerTip: 'Cue secret_mix.wav' }] },
    { summary: 'Safe', dawProTip: { title: 'Contact', detail: 'Call (202) 555-0142' } },
  ]) {
    const res = await handleAiSetFlow(request({ tracks: wire }), mockEnv, async () => modelReply(data));
    assert.equal(res.status, 200);
    assert.doesNotMatch(await res.text(), /555-0142|secret_mix/);
  }
});
