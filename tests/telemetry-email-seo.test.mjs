import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { handleEmailReport } from '../worker.mjs';
import { cspScriptSrcHosts } from '../scripts/csp-script-hosts.mjs';
import siteConfig from '../lib/site-config.json' with { type: 'json' };

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function makeDb() {
  const sqlite = new DatabaseSync(':memory:');
  return {
    sqlite,
    DB: {
      prepare(sql) {
        const stmt = sqlite.prepare(sql);
        return {
          run: async () => ({ success: true, meta: stmt.run() }),
          bind: (...values) => ({
            run: async () => ({ success: true, meta: stmt.run(...values) }),
          }),
        };
      },
    },
  };
}

test('robots.ts explicitly allows all 6 AI search crawlers while keeping API disallow rules', () => {
  const src = read('../app/robots.ts');
  for (const bot of ['*', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User']) {
    assert.ok(src.includes(`"${bot}"`), `missing userAgent in app/robots.ts: ${bot}`);
  }
  assert.ok(src.includes('"/api/"'));
  assert.ok(src.includes('/sitemap.xml'));
});

test('IndexNow key file and Clarity CSP/config stay intact', () => {
  assert.equal(read('../public/7c9e2a4f8b1d6e30a5c8f2b4d9e17a63.txt'), '7c9e2a4f8b1d6e30a5c8f2b4d9e17a63');
  assert.equal(siteConfig.analyticsTags?.clarity, 'zwu3myg6b7');
  const hosts = cspScriptSrcHosts(siteConfig);
  assert.ok(hosts.includes('https://www.clarity.ms'));
  assert.ok(hosts.includes('https://*.clarity.ms'));
  const renderer = read('../components/PageRenderer.tsx');
  assert.match(renderer, /id="analytics-clarity-tag"/);
  assert.match(renderer, /https:\/\/www\.clarity\.ms\/tag\//);
  const privacy = read('../components/site/PrivacyChoices.tsx');
  assert.match(privacy, /form:not\(\[data-email-report\]\)/);
});

test('wrangler.toml configures observability logs and SITE_FUNNEL WAE across top-level, preview, and production', () => {
  const toml = read('../wrangler.toml');
  assert.match(toml, /\[observability\.logs\]\r?\nenabled = true/);
  assert.match(toml, /\[env\.preview\.observability\.logs\]\r?\nenabled = true/);
  assert.match(toml, /\[env\.production\.observability\.logs\]\r?\nenabled = true/);
  assert.equal((toml.match(/binding = "SITE_FUNNEL"/g) || []).length, 3);
  assert.equal((toml.match(/dataset = "loopbatch_funnel"/g) || []).length, 3);
  assert.equal(/send_email/i.test(toml), false);
});

test('POST /api/email-report validates email, silences honeypot, persists leads in D1, emails via Resend, and writes WAE points', async () => {
  const { sqlite, DB } = makeDb();
  const points = [];
  const SITE_FUNNEL = { writeDataPoint: (p) => points.push(p) };
  const sentEmails = [];
  const mockFetch = async (url, init) => {
    sentEmails.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ id: 're_123' }), { status: 200 });
  };
  const env = { DB, SITE_FUNNEL, RESEND_API_KEY: 're_test_key', SHIPSITE_ENVIRONMENT: 'production' };
  const origin = 'https://audiobpmcalculator.com';
  const req = (body, method = 'POST', headers = {}) => new Request(`${origin}/api/email-report`, {
    method,
    headers: { origin, 'content-type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });

  // Method guard
  const getRes = await handleEmailReport(req(null, 'GET'), env, mockFetch);
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get('allow'), 'POST');

  // Invalid email
  const badRes = await handleEmailReport(req({ email: 'not-an-email', sourcePath: '/batch/' }), env, mockFetch);
  assert.equal(badRes.status, 400);

  // Honeypot silent 200 without DB insert or email send
  const hpRes = await handleEmailReport(req({ email: 'bot@example.com', website: 'https://spam.invalid', sourcePath: '/' }), env, mockFetch);
  assert.equal(hpRes.status, 200);
  assert.deepEqual(await hpRes.json(), { ok: true, emailed: false });
  assert.equal(sentEmails.length, 0);

  // Valid submission with opt-in false (default)
  const okRes = await handleEmailReport(req({
    email: 'Producer@Example.com',
    website: '',
    sourcePath: '/batch/',
    marketingOptIn: false,
    summary: { trackCount: 2, tracks: [{ original: 'Break.wav', filename: 'Break_120BPM.wav', bpm: 120 }] },
  }), env, mockFetch);
  assert.equal(okRes.status, 200);
  const payload = await okRes.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.stored, true);
  assert.equal(payload.emailed, true);

  const rows = sqlite.prepare('SELECT * FROM email_leads').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'producer@example.com');
  assert.equal(rows[0].source_path, '/batch/');
  assert.equal(rows[0].marketing_opt_in, 0);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(sentEmails[0].body.to, ['producer@example.com']);
  assert.ok(points.some((p) => p.blobs?.[0] === 'email_report' && p.blobs?.[1] === 'emailed'));

  // /batch/ GET records WAE hit safely
  const batchPoints = [];
  const batchRes = await worker.fetch(new Request(`${origin}/batch/`), {
    SHIPSITE_ENVIRONMENT: 'production',
    NEXT_PUBLIC_SITE_URL: origin,
    SITE_FUNNEL: { writeDataPoint: (p) => batchPoints.push(p) },
    ASSETS: { fetch: async () => new Response('<html><head></head><body>ok</body></html>', { headers: { 'Content-Type': 'text/html' } }) },
  });
  assert.equal(batchRes.status, 200);
  assert.ok(batchPoints.some((p) => p.blobs?.[0] === 'page_hit' && p.blobs?.[1] === '/batch/'));

  sqlite.close();
});
