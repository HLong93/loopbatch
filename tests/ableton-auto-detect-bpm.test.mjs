import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  ABLETON_WARP_PRESETS,
  buildLoopbatchPreviewFilename,
  diagnoseAbletonSegBpm,
} from '../lib/ableton-auto-bpm.ts';
import siteConfig from '../lib/site-config.json' with { type: 'json' };
import guideContent from '../content/ableton-auto-detect-bpm.json' with { type: 'json' };
import clipContent from '../content/ableton-original-clip-bpm.json' with { type: 'json' };

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('ABLETON_WARP_PRESETS covers half-time, double-time, and drift scenarios cleanly', () => {
  assert.equal(ABLETON_WARP_PRESETS.length, 5);
  const statuses = ABLETON_WARP_PRESETS.map((p) => diagnoseAbletonSegBpm(p.segBpm, p.targetBpm, p.filename).status);
  assert.ok(statuses.includes('half-time'));
  assert.ok(statuses.includes('double-time'));
  assert.ok(statuses.includes('drift'));
});

test('diagnoseAbletonSegBpm classifies half-time, double-time, drift, locked, and invalid values', () => {
  const half = diagnoseAbletonSegBpm(70, 140, 'trap_lead_70.wav');
  assert.equal(half.valid, true);
  assert.equal(half.status, 'half-time');
  assert.equal(half.correctedBpm, 140);
  assert.equal(half.abletonButton, '*2');
  assert.equal(half.previewFilename, 'trap_lead_140BPM.wav');

  const dbl = diagnoseAbletonSegBpm(180, 90, 'dusty_kit_180BPM.mp3');
  assert.equal(dbl.valid, true);
  assert.equal(dbl.status, 'double-time');
  assert.equal(dbl.correctedBpm, 90);
  assert.equal(dbl.abletonButton, ':2');
  assert.equal(dbl.previewFilename, 'dusty_kit_90BPM.mp3');

  const locked = diagnoseAbletonSegBpm(128, 128.5, 'house_loop.wav');
  assert.equal(locked.valid, true);
  assert.equal(locked.status, 'locked');
  assert.equal(locked.abletonButton, 'No change needed');
  assert.equal(locked.previewFilename, 'house_loop_128BPM.wav');

  const drift = diagnoseAbletonSegBpm(122.4, 124, 'synth_pad_tail.wav');
  assert.equal(drift.valid, true);
  assert.equal(drift.status, 'drift');
  assert.equal(drift.correctedBpm, 124);
  assert.equal(drift.abletonButton, 'Set 1.1.1 + Seg. BPM');

  for (const [seg, target] of [[0, 120], [10, 120], [400, 120], [NaN, 120], [120, Infinity]]) {
    const bad = diagnoseAbletonSegBpm(seg, target, 'bad.wav');
    assert.equal(bad.valid, false);
    assert.equal(bad.status, 'invalid');
  }
});

test('buildLoopbatchPreviewFilename replaces trailing tempo tags safely', () => {
  assert.equal(buildLoopbatchPreviewFilename('amen_break_87.wav', 174), 'amen_break_174BPM.wav');
  assert.equal(buildLoopbatchPreviewFilename('my loop-140bpm.m4a', 70), 'my_loop_70BPM.m4a');
  assert.equal(buildLoopbatchPreviewFilename('pad [128].flac', 124.5), 'pad_124.5BPM.flac');
  assert.equal(buildLoopbatchPreviewFilename('', 120), 'sample_loop_120BPM.wav');
});

test('route config, registry, footer, PrivacyChoices, and llms.txt include /guides/ableton-auto-detect-bpm/', () => {
  const path = '/guides/ableton-auto-detect-bpm/';
  const matches = siteConfig.routes.filter((r) => r.path === path);
  assert.equal(matches.length, 1);
  const route = matches[0];
  assert.equal(route.canonical, path);
  assert.equal(route.index, true);
  assert.equal(route.contentKey, 'ableton-auto-detect-bpm');
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title length ${[...route.title].length}`);
  assert.ok([...route.description].length >= 50 && [...route.description].length <= 165, `desc length ${[...route.description].length}`);
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)));

  const registry = read('../components/native/registry.tsx');
  assert.ok(registry.includes(`"${path}": AbletonAutoDetectBpmPage`));

  const privacy = read('../components/site/PrivacyChoices.tsx');
  assert.ok(privacy.includes(`'${path}'`));

  const llms = read('../app/llms.txt/guide.md');
  const expectedUrl = `https://${siteConfig.domain}${path}`;
  assert.equal(llms.split(expectedUrl).length - 1, 1);
});

test('content metadata, anti-cannibalization H1, pricing truth, and JSON-LD graph are valid', () => {
  assert.notEqual(guideContent.h1.trim().toLowerCase(), clipContent.h1.trim().toLowerCase());
  assert.equal(guideContent.title.length >= 15 && guideContent.title.length <= 65, true);
  assert.equal(guideContent.description.length >= 50 && guideContent.description.length <= 165, true);

  const rawJson = JSON.stringify(guideContent);
  assert.ok(rawJson.includes('$4.99 once'), 'must state real $4.99 once Pro price');
  assert.equal(/\$12\b/.test(rawJson), false, 'must never contain stale $12 pricing');

  const graph = guideContent.schema['@graph'];
  assert.ok(Array.isArray(graph));
  const article = graph.find((n) => n['@type'] === 'Article');
  const breadcrumb = graph.find((n) => n['@type'] === 'BreadcrumbList');
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage');
  assert.ok(article, 'missing Article schema');
  assert.ok(breadcrumb, 'missing BreadcrumbList schema');
  assert.ok(faqNode, 'missing FAQPage schema');
  assert.equal(article.headline, guideContent.h1);
  assert.equal(article.url, 'https://audiobpmcalculator.com/guides/ableton-auto-detect-bpm/');
  assert.equal(breadcrumb.itemListElement.length, 2);
  assert.equal(faqNode.mainEntity.length, guideContent.faq.length);
  for (let i = 0; i < guideContent.faq.length; i++) {
    assert.equal(faqNode.mainEntity[i].name, guideContent.faq[i].question);
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, guideContent.faq[i].answer);
  }
});

test('bidirectional internal links connect Ableton guides, Batch, and AI DJ Set-Flow', () => {
  const newPage = read('../components/native/AbletonAutoDetectBpmPage.tsx');
  const oldPage = read('../components/native/AbletonClipBpmPage.tsx');
  const batchPage = read('../components/native/BatchPage.tsx');
  const setFlow = read('../components/native/AiDjSetFlowPanel.tsx');

  assert.ok(newPage.includes('/guides/ableton-original-clip-bpm/'));
  assert.ok(newPage.includes('/batch/'));
  assert.ok(newPage.includes('/batch/#ai-set-flow'));
  assert.ok(oldPage.includes('/guides/ableton-auto-detect-bpm/'));
  assert.ok(batchPage.includes('/guides/ableton-auto-detect-bpm/'));
  assert.ok(setFlow.includes('/guides/ableton-auto-detect-bpm/'));
});
