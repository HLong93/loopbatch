import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  ABLETON_CLIP_PRESETS,
  ABLETON_SCENARIO_METHODS,
  TIME_SIGNATURES,
  buildClipFilenamePreview,
  calculateAbletonClipBpm,
  sanitizeClipStem,
} from '../lib/ableton-find-bpm.ts';
import siteConfig from '../lib/site-config.json' with { type: 'json' };
import pageContent from '../content/ableton-find-bpm-of-clip.json' with { type: 'json' };
import clipContent from '../content/ableton-original-clip-bpm.json' with { type: 'json' };
import autoContent from '../content/ableton-auto-detect-bpm.json' with { type: 'json' };

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('ABLETON_CLIP_PRESETS and ABLETON_SCENARIO_METHODS cover all 4 core Ableton workflows', () => {
  assert.equal(ABLETON_CLIP_PRESETS.length, 4);
  assert.equal(ABLETON_SCENARIO_METHODS.length, 4);
  assert.equal(TIME_SIGNATURES.length, 3);

  for (const preset of ABLETON_CLIP_PRESETS) {
    const sig = TIME_SIGNATURES.find((t) => t.id === preset.timeSignature);
    assert.ok(sig, `unknown time signature for preset ${preset.id}`);
    const result = calculateAbletonClipBpm({
      bars: preset.bars,
      beatsPerBar: sig.beatsPerBar,
      totalSeconds: preset.totalSeconds,
      tailSeconds: preset.tailSeconds,
      filename: preset.filename,
      keyLabel: preset.keyLabel,
      camelotCode: preset.camelotCode,
    });
    assert.equal(result.valid, true, `preset ${preset.id} should compute valid BPM`);
    assert.ok(result.trimmedBpm >= 60 && result.trimmedBpm <= 200);
  }
});

test('calculateAbletonClipBpm computes exact BPM, tail drift error, half/double candidates, and filenames', () => {
  const house = calculateAbletonClipBpm({
    bars: 4,
    beatsPerBar: 4,
    totalSeconds: 7.7419,
    tailSeconds: 0,
    filename: 'ableton_top_loop.wav',
    keyLabel: 'Am',
    camelotCode: '8A',
  });
  assert.equal(house.valid, true);
  assert.equal(house.beats, 16);
  assert.equal(Math.round(house.trimmedBpm), 124);
  assert.equal(Math.round(house.halfBpm), 62);
  assert.equal(Math.round(house.doubleBpm), 248);
  assert.equal(house.tailErrorBpm, 0);
  assert.equal(house.freeFilename, 'ableton_top_loop_124BPM.wav');
  assert.equal(house.proFilename, 'ableton_top_loop_124BPM_8A_Am.wav');

  const tail = calculateAbletonClipBpm({
    bars: 4,
    beatsPerBar: 4,
    totalSeconds: 8.2419,
    tailSeconds: 0.5,
    filename: 'chord_pad_116.wav',
    keyLabel: 'Cm',
    camelotCode: '5A',
  });
  assert.equal(tail.valid, true);
  assert.equal(Math.round(tail.trimmedBpm), 124);
  assert.ok(tail.rawBpm < 117 && tail.rawBpm > 116);
  assert.ok(tail.tailErrorBpm < -7);
  assert.equal(tail.recommendedWarpMode, 'Complex Pro');
  assert.equal(tail.freeFilename, 'chord_pad_124BPM.wav');

  const waltz = calculateAbletonClipBpm({
    bars: 4,
    beatsPerBar: 3,
    totalSeconds: 6.0,
    tailSeconds: 0,
  });
  assert.equal(waltz.valid, true);
  assert.equal(waltz.beats, 12);
  assert.equal(waltz.trimmedBpm, 120);

  for (const invalidInput of [
    { bars: 0, beatsPerBar: 4, totalSeconds: 8 },
    { bars: 4, beatsPerBar: 4, totalSeconds: 0 },
    { bars: 4, beatsPerBar: 4, totalSeconds: 4, tailSeconds: 4 },
    { bars: 4, beatsPerBar: 4, totalSeconds: 100, tailSeconds: 0 },
  ]) {
    const res = calculateAbletonClipBpm(invalidInput);
    assert.equal(res.valid, false);
    assert.ok(res.error);
  }
});

test('sanitizeClipStem and buildClipFilenamePreview normalize unsafe names cleanly', () => {
  assert.deepEqual(sanitizeClipStem('My Loop - 128bpm.mp3'), { stem: 'My_Loop', ext: '.mp3' });
  assert.deepEqual(sanitizeClipStem(''), { stem: 'ableton_clip', ext: '.wav' });
  assert.equal(buildClipFilenamePreview('lead [140].wav', 140), 'lead_140BPM.wav');
  assert.equal(
    buildClipFilenamePreview('lead [140].wav', 140, { camelotCode: '4A', keyLabel: 'Fm' }),
    'lead_140BPM_4A_Fm.wav',
  );
});

test('route config, sitemap source, registry, footer, PrivacyChoices, EmailReportCard, and llms.txt include /ableton-find-bpm-of-clip/', () => {
  const path = '/ableton-find-bpm-of-clip/';
  const matches = siteConfig.routes.filter((r) => r.path === path);
  assert.equal(matches.length, 1);
  const route = matches[0];
  assert.equal(route.canonical, path);
  assert.equal(route.index, true);
  assert.equal(route.contentKey, 'ableton-find-bpm-of-clip');
  assert.equal(route.title, pageContent.title);
  assert.equal(route.description, pageContent.description);
  assert.ok([...route.title].length >= 15 && [...route.title].length <= 65, `title length ${[...route.title].length}`);
  assert.ok(
    [...route.description].length >= 50 && [...route.description].length <= 165,
    `desc length ${[...route.description].length}`,
  );
  assert.ok(siteConfig.footerGroups.some((g) => g.links.some((l) => l.href === path)));

  assert.ok(read('../components/native/registry.tsx').includes(`"${path}": AbletonFindBpmClipPage`));
  assert.ok(read('../components/site/PrivacyChoices.tsx').includes(`'${path}'`));
  assert.ok(read('../components/native/EmailReportCard.tsx').includes(`'${path}'`));

  const llms = read('../app/llms.txt/guide.md');
  const expectedUrl = `https://${siteConfig.domain}${path}`;
  assert.equal(llms.split(expectedUrl).length - 1, 1);
});

test('content metadata, anti-cannibalization H1, $4.99 Pro pricing truth, JSON-LD, and CSS discipline pass', () => {
  const h1s = [pageContent.h1, clipContent.h1, autoContent.h1].map((s) => s.trim().toLowerCase());
  assert.equal(new Set(h1s).size, 3, 'Ableton guide H1s must be unique to avoid cannibalization');

  const rawJson = JSON.stringify(pageContent);
  const pageTsx = read('../components/native/AbletonFindBpmClipPage.tsx');
  const workbenchTsx = read('../components/native/AbletonClipFinderWorkbench.tsx');
  const stalePriceRe = /\$12(?:\.00)?\b/;

  for (const text of [rawJson, pageTsx, workbenchTsx]) {
    assert.equal(stalePriceRe.test(text), false, 'must never contain stale $12 pricing');
  }
  assert.ok(rawJson.includes('$4.99 once'), 'must state real $4.99 once Pro price');
  assert.equal(/AggregateRating/i.test(rawJson), false, 'must not contain unverified AggregateRating');
  const fastCheck = pageContent.sections.find((s) => s.id === 'step-by-step-fast-check');
  assert.ok(fastCheck && Array.isArray(fastCheck.steps) && fastCheck.steps.length === 5, 'must have 5 structured steps');

  const graph = pageContent.schema['@graph'];
  assert.ok(Array.isArray(graph));
  const article = graph.find((n) => n['@type'] === 'Article');
  const breadcrumb = graph.find((n) => n['@type'] === 'BreadcrumbList');
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage');
  assert.ok(article, 'missing Article schema');
  assert.ok(breadcrumb, 'missing BreadcrumbList schema');
  assert.ok(faqNode, 'missing FAQPage schema');
  assert.equal(article.headline, pageContent.h1);
  assert.equal(article.url, 'https://audiobpmcalculator.com/ableton-find-bpm-of-clip/');
  assert.equal(breadcrumb.itemListElement.length, 2);
  assert.equal(faqNode.mainEntity.length, pageContent.faq.length);
  for (let i = 0; i < pageContent.faq.length; i++) {
    assert.equal(faqNode.mainEntity[i].name, pageContent.faq[i].question);
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, pageContent.faq[i].answer);
  }

  const css = read('../components/native/AbletonFindBpmClipPage.module.css');
  assert.equal(/#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5)/i.test(css), false, 'must avoid purple/indigo gradients');
  assert.equal(
    /(?<!:global\()\.ss-primary\b/.test(css),
    false,
    'CSS module must wrap .ss-primary in :global(.ss-primary)',
  );
  assert.ok(css.includes(':not(:global(.ss-primary))'));
});

test('bidirectional links connect /ableton-find-bpm-of-clip/, companion Ableton guides, free tools, Batch, and EmailReportCard', () => {
  const pageTsx = read('../components/native/AbletonFindBpmClipPage.tsx');
  const oldClip = read('../components/native/AbletonClipBpmPage.tsx');
  const autoGuide = read('../components/native/AbletonAutoDetectBpmPage.tsx');
  const batchPage = read('../components/native/BatchPage.tsx');

  assert.ok(pageTsx.includes('<EmailReportCard sourcePath="/ableton-find-bpm-of-clip/" cheatSheetMode />'));
  assert.ok(pageTsx.includes('href="/"'));
  assert.ok(pageTsx.includes('href="/batch/"'));
  assert.ok(pageTsx.includes('href="/batch/#pro"'));
  assert.ok(pageTsx.includes('href="/pricing/"'));
  assert.ok(pageTsx.includes('href="/guides/ableton-original-clip-bpm/"'));
  assert.ok(pageTsx.includes('href="/guides/ableton-auto-detect-bpm/"'));
  assert.ok(oldClip.includes('/ableton-find-bpm-of-clip/'));
  assert.ok(autoGuide.includes('/ableton-find-bpm-of-clip/'));
  assert.ok(batchPage.includes('/ableton-find-bpm-of-clip/'));
});
