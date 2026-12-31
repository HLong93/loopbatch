import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimate, compare } from './app/tempo.mjs';

for (const bpm of [70, 90, 120, 140]) {
  test(`${bpm} BPM including first transient`, () => {
    const rate = 44100;
    const pcm = new Float32Array(rate * 8);
    for (let i = 0; i * 60 / bpm < 8; i++) pcm[Math.round(i * rate * 60 / bpm)] = .8;
    assert.ok(Math.abs(estimate(pcm, rate) - bpm) <= 1);
  });
}
test('no invented pulse', () => assert.equal(estimate(new Float32Array(48000), 48000), null));
test('explicit labels only, both octave directions', () => {
  assert.match(compare('kick_70bpm.wav', 140), /half/i);
  assert.match(compare('140 BPM.wav', 70), /double/i);
  assert.match(compare('take_120.wav', 90), /no BPM/i);
  assert.match(compare('120bpm.wav', 90), /differs/i);
});
test('MV3 package allowlist and local resources', () => {
  const read = file => readFileSync(new URL(`app/${file}`, import.meta.url), 'utf8');
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.deepEqual(Object.keys(m).sort(), ['action','background','content_security_policy','description','manifest_version','name','version']);
  assert.match(m.content_security_policy.extension_pages, /connect-src 'none'/);
  assert.match(read(m.background.service_worker), /review\.html/);
  for (const file of ['review.html','review.css','review.mjs','tempo.mjs']) assert.ok(read(file));
});
