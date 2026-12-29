import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { filterAnswers } from '../lib/help-search.ts';
import { receiptTotal } from '../lib/expense.ts';
import help from '../content/help.json' with { type: 'json' };
import beatmakers from '../content/for-beatmakers.json' with { type: 'json' };
import config from '../lib/site-config.json' with { type: 'json' };

const ids = (query, category = '') => filterAnswers(help.faq, query, category).map(item => item.id);

test('help topics have stable, unique fragments and registered destinations', () => {
  assert.equal(help.faq.length, 10);
  assert.equal(new Set(ids('')).size, 10);
  for (const { id, link } of help.faq) {
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.ok(config.routes.some(route => route.path === link.href));
  }
});

test('search handles word order, partial terms, half-time spelling and single typos', () => {
  for (const query of ['audio UPLOAD', 'uplod', 'uploda', 'uplaod', 'uploud']) {
    assert.deepEqual(ids(query), ['local-audio']);
  }
  for (const query of ['half time', 'halftime', 'half-time', '140 bpm']) assert.deepEqual(ids(query), ['half-time']);
  assert.deepEqual(ids('FLAC ogg'), ['formats']);
  assert.deepEqual(ids('privacy'), ['local-audio']);
  assert.deepEqual(ids('batch limits'), ['batch-limits']);
  assert.deepEqual(ids('camleot', 'BPM & key'), ['camelot']);
  assert.deepEqual(ids('csv', 'Billing'), []);
  assert.deepEqual(ids('not-a-real-codec'), []);
  assert.deepEqual(ids('  ', 'Billing'), ['pro-access', 'refunds', 'expense-sheet']);
});

test('expense totals preserve currency precision and reject blank, grouped or non-positive values', () => {
  assert.match(receiptTotal('4.99', 'USD'), /^USD\s4\.99$/);
  assert.match(receiptTotal('1250', 'JPY'), /^JPY\s1,250$/);
  for (const value of ['', '  ', '0.00', '-1', '1e6', '4.999', '$4.99', '1,200', '4,99', 'NaN']) {
    assert.equal(receiptTotal(value, 'USD'), null);
  }
  assert.equal(receiptTotal('1.5', 'JPY'), null);
  assert.equal(receiptTotal('2', 'XXX'), null);
});

test('studio routes are canonical, indexable, linked and registered', () => {
  const registry = readFileSync(new URL('../components/native/registry.tsx', import.meta.url), 'utf8');
  for (const path of ['/help/', '/for-beatmakers/', '/invoice/']) {
    assert.equal(config.routes.filter(route => route.path === path).length, 1);
    const route = config.routes.find(route => route.path === path);
    assert.equal(route.index, true);
    assert.equal(route.canonical, path);
    assert.ok(config.footerGroups.some(group => group.links.some(link => link.href === path)));
    assert.ok(registry.includes(`"${path}":`));
  }
  assert.equal(beatmakers.sections[0].steps.length, 3);
  assert.equal(beatmakers.faq.length, 4);
  assert.equal(beatmakers.ctas[0].href, '/batch/');
});
