import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../backend/api.mjs';
import { resolveShipsiteVersionId } from '../next.config.ts';

const VERSION_ID_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/;

function makeDb() {
  const rows = [];
  return {
    rows,
    DB: {
      prepare: () => ({
        bind: (...values) => ({
          run: () => rows.push(values),
        }),
      }),
    },
  };
}

function eventRequest(props = {}) {
  return new Request('https://audiobpmcalculator.com/api/_site/events', {
    method: 'POST',
    body: JSON.stringify({ name: 'page_view', path: '/', props }),
  });
}

test('resolveShipsiteVersionId returns a valid ver_ ID from git HEAD or explicit env', () => {
  const auto = resolveShipsiteVersionId({});
  assert.match(auto, VERSION_ID_RE);
  assert.ok(auto.startsWith('ver_lb_'));
  assert.equal(resolveShipsiteVersionId({ SHIPSITE_VERSION_ID: 'ver_release_20261230' }), 'ver_release_20261230');
  assert.equal(
    resolveShipsiteVersionId({ NEXT_PUBLIC_SHIPSITE_VERSION_ID: 'ver_public_42' }),
    'ver_public_42',
  );
  // Invalid values like "unversioned" are ignored in favor of the git/build ID.
  assert.match(resolveShipsiteVersionId({ SHIPSITE_VERSION_ID: 'unversioned' }), /^ver_lb_/);
});

test('/api/_site/events preserves valid client site_version_id and stamps env fallback when absent', async () => {
  const { rows, DB } = makeDb();
  const envWithCf = { DB, CF_VERSION_METADATA: { id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' } };

  // 1. Valid client site_version_id is preserved as-is (keeps old-tab attribution accurate).
  let res = await api(eventRequest({ site_version_id: 'ver_lb_deadbee', source: 'home' }), envWithCf);
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(rows.at(-1)[3]).site_version_id, 'ver_lb_deadbee');

  // 2. Missing client site_version_id falls back to CF_VERSION_METADATA.id -> ver_<12 alnum>.
  res = await api(eventRequest({ source: 'sign_in' }), envWithCf);
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(rows.at(-1)[3]).site_version_id, 'ver_a1b2c3d4e5f6');

  // 3. Explicit SHIPSITE_VERSION_ID takes precedence over CF_VERSION_METADATA.id.
  res = await api(eventRequest({ site_version_id: 'unversioned' }), {
    ...envWithCf,
    SHIPSITE_VERSION_ID: 'ver_prod_override',
  });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(rows.at(-1)[3]).site_version_id, 'ver_prod_override');

  // 4. Empty mock env leaves site_version_id absent and strips invalid client values.
  res = await api(eventRequest({ site_version_id: 'unversioned', source: 'test' }), { DB });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(rows.at(-1)[3]).site_version_id, undefined);
});
