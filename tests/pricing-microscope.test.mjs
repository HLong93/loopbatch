import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { api } from '../backend/api.mjs'
import {
  PRICING_MICROSCOPE_EVENTS,
  EXIT_SURVEY_REASONS,
} from '../backend/siteEvents.mjs'
import {
  EXIT_SURVEY_MIN_DWELL_MS,
  EXIT_SURVEY_OPTIONS,
  PRICING_EVENTS_ENDPOINT,
  PRICING_EXIT_SURVEY_STORAGE_KEY,
  buildMicroscopePayload,
  createExitSurveyController,
  emitPricingMicroscope,
  shouldTriggerMobileUpwardExit,
} from '../lib/pricing-microscope.ts'
import { render } from '../billing/sign-in.mjs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

function createMemoryDb() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(read('../migrations/0001_schema.sql'))
  const DB = {
    prepare(query) {
      const stmt = sql.prepare(query)
      return {
        first: () => stmt.get(),
        bind: (...args) => ({
          first: () => stmt.get(...args),
          all: () => ({ results: stmt.all(...args) }),
          run: () => ({ meta: stmt.run(...args) }),
        }),
      }
    },
  }
  return { sql, DB }
}

function makeEventReq(endpoint, body, headers = {}) {
  return new Request(`https://audiobpmcalculator.com${endpoint}`, {
    method: 'POST',
    headers: {
      origin: 'https://audiobpmcalculator.com',
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => { map.set(key, String(val)) },
    _map: map,
  }
}

afterEach(() => {
  delete globalThis.window
})

test('HLO-1438 backend accepts all 6 pricing microscope events on /api/events and /api/_site/events and matches RUM probe=0 filter', async () => {
  const { sql, DB } = createMemoryDb()
  const env = { DB, SHIPSITE_ENVIRONMENT: 'production', SHIPSITE_VERSION_ID: 'ver_lb_hlo1438' }

  const samples = [
    ['/api/events', { name: 'pricing_view', path: '/pricing/', props: { sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro' } }],
    ['/api/events', { name: 'sample_open', path: '/pricing/', props: { sku: 'pro', surface: 'pricing_sample', source: 'pricing_pro' } }],
    ['/api/events', { name: 'checkout_click', path: '/pricing/', props: { sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro' } }],
    ['/api/events', { name: 'auth_wall_hit', path: '/api/pay/account', props: { sku: 'pro', surface: 'account_checkout', reason: 'sign_in_prompt' } }],
    ['/api/events', { name: 'waffo_redirect', path: '/api/pay/account', props: { sku: 'pro', surface: 'account_checkout', provider: 'waffo' } }],
    ['/api/_site/events', { name: 'pricing_exit_survey', path: '/pricing/', props: { sku: 'pro', surface: 'pricing_page', source: 'pricing_exit_bubble', reason: 'too_expensive' } }],
  ]

  for (const [endpoint, body] of samples) {
    const res = await api(makeEventReq(endpoint, body, { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }), env)
    assert.equal(res.status, 200, `${endpoint} ${body.name}`)
    assert.deepEqual(await res.json(), { ok: true })
  }

  // Exact SQL filter used by scripts/cloudflare_rum_sync.py
  const realRows = sql.prepare(
    `SELECT name, path, props, sid FROM shipsite_events WHERE COALESCE(props,'') NOT LIKE '%"probe":1%' ORDER BY rowid ASC`
  ).all()
  assert.equal(realRows.length, 6)
  assert.deepEqual(realRows.map((r) => r.name), [...PRICING_MICROSCOPE_EVENTS])
  assert.ok(realRows.every((r) => r.sid === ''))
  for (const row of realRows) {
    const parsed = JSON.parse(row.props)
    assert.equal(parsed.probe, undefined)
    assert.equal(parsed.sku, 'pro')
    assert.equal(parsed.site_version_id, 'ver_lb_hlo1438')
  }
})

test('HLO-1438 backend accepts all 5 exit survey reasons and rejects invalid, missing, or free-text reasons', async () => {
  const { sql, DB } = createMemoryDb()
  const env = { DB, SHIPSITE_ENVIRONMENT: 'production' }

  for (const reason of EXIT_SURVEY_REASONS) {
    const res = await api(makeEventReq('/api/events', {
      name: 'pricing_exit_survey',
      path: '/pricing/',
      props: { sku: 'pro', surface: 'pricing_page', source: 'pricing_exit_bubble', reason },
    }), env)
    assert.equal(res.status, 200, `valid reason ${reason}`)
  }
  assert.equal(sql.prepare(`SELECT COUNT(*) AS cnt FROM shipsite_events WHERE name='pricing_exit_survey'`).get().cnt, 5)

  for (const badReason of [undefined, '', 'too cheap', 'user@example.com', 'free text note', 123, 'other', 'TOO_EXPENSIVE']) {
    const res = await api(makeEventReq('/api/events', {
      name: 'pricing_exit_survey',
      path: '/pricing/',
      props: badReason === undefined ? { sku: 'pro' } : { sku: 'pro', reason: badReason },
    }), env)
    assert.equal(res.status, 400, `must reject reason=${String(badReason)}`)
    assert.deepEqual(await res.json(), { error: 'invalid_reason' })
  }

  // Invalid auth_wall_hit reason is rejected too; invalid reason rejected even when DNT is set.
  assert.equal((await api(makeEventReq('/api/events', {
    name: 'auth_wall_hit',
    path: '/api/pay/account',
    props: { sku: 'pro', reason: 'user@example.com' },
  }, { dnt: '1' }), env)).status, 400)

  // Still only the 5 valid survey rows exist
  assert.equal(sql.prepare(`SELECT COUNT(*) AS cnt FROM shipsite_events`).get().cnt, 5)
})

test('HLO-1438 backend strips PII/arbitrary fields, auto-tags probe=1, honors DNT/GPC and rejects cross-origin', async () => {
  const { sql, DB } = createMemoryDb()
  const env = { DB, SHIPSITE_ENVIRONMENT: 'production' }

  // Strip PII and unexpected keys
  const piiRes = await api(makeEventReq('/api/events', {
    name: 'pricing_exit_survey',
    path: '/pricing/',
    props: {
      sku: 'pro',
      surface: 'pricing_page',
      source: 'pricing_exit_bubble',
      reason: 'want_sample',
      email: 'alice@example.com',
      name: 'Alice',
      dob: '1990-01-01',
      birthday: '1990-01-01',
      ip: '1.2.3.4',
      comment: 'please lower price',
      text: 'arbitrary text',
      redirect: 'https://checkout.waffo.ai/pay',
      order_id: 'ord_secret',
    },
  }), env)
  assert.equal(piiRes.status, 200)
  const stored = JSON.parse(sql.prepare('SELECT props FROM shipsite_events ORDER BY rowid DESC LIMIT 1').get().props)
  assert.deepEqual(stored, {
    sku: 'pro',
    surface: 'pricing_page',
    source: 'pricing_exit_bubble',
    reason: 'want_sample',
  })

  // Auto-mark probe=1 across QA header, probe header, headless/playwright UA, preview env, and client probe flag
  const probeCases = [
    [{ 'x-shipsite-probe': '1' }, env, {}],
    [{ 'x-shipsite-qa-visit': 'qa-123' }, env, {}],
    [{ 'user-agent': 'Mozilla/5.0 HeadlessChrome/130.0.0.0 Safari/537.36' }, env, {}],
    [{ 'user-agent': 'Playwright/1.49.0' }, env, {}],
    [{}, { DB, SHIPSITE_ENVIRONMENT: 'preview' }, {}],
    [{}, env, { probe: 1 }],
  ]
  for (const [headers, caseEnv, extraProps] of probeCases) {
    const res = await api(makeEventReq('/api/events', {
      name: 'pricing_view',
      path: '/pricing/',
      props: { sku: 'pro', surface: 'pricing_pro', ...extraProps },
    }, headers), caseEnv)
    assert.equal(res.status, 200)
    const props = JSON.parse(sql.prepare('SELECT props FROM shipsite_events ORDER BY rowid DESC LIMIT 1').get().props)
    assert.equal(props.probe, 1)
  }

  // RUM filter excludes every probe row and retains only the 1 real human row
  assert.equal(sql.prepare(`SELECT COUNT(*) AS cnt FROM shipsite_events WHERE COALESCE(props,'') NOT LIKE '%"probe":1%'`).get().cnt, 1)
  assert.equal(sql.prepare(`SELECT COUNT(*) AS cnt FROM shipsite_events WHERE props LIKE '%"probe":1%'`).get().cnt, probeCases.length)

  // DNT / GPC -> 200 no-op, 0 rows added
  const beforeCount = sql.prepare('SELECT COUNT(*) AS cnt FROM shipsite_events').get().cnt
  for (const h of [{ dnt: '1' }, { dnt: 'yes' }, { 'sec-gpc': '1' }]) {
    assert.equal((await api(makeEventReq('/api/events', {
      name: 'pricing_view', path: '/pricing/', props: { sku: 'pro' },
    }, h), env)).status, 200)
  }
  assert.equal(sql.prepare('SELECT COUNT(*) AS cnt FROM shipsite_events').get().cnt, beforeCount)

  // Cross-origin POST -> 403
  assert.equal((await api(makeEventReq('/api/events', {
    name: 'pricing_view', path: '/pricing/', props: { sku: 'pro' },
  }, { origin: 'https://evil.invalid' }), env)).status, 403)
})

test('HLO-1438 exit survey controller enforces 15s dwell, max 1/session, checkout suppression, and exact payload', () => {
  const storage = createMemoryStorage()
  const sent = []
  const controller = createExitSurveyController({
    path: '/pricing/',
    surface: 'pricing_page',
    source: 'pricing_exit_bubble',
    storage,
    emit: (name, props, opts) => {
      sent.push({ name, props, opts })
      return true
    },
  })

  assert.equal(EXIT_SURVEY_MIN_DWELL_MS, 15_000)
  assert.equal(controller.tryTrigger(14_999), false)
  assert.equal(controller.getState().open, false)
  assert.equal(controller.tryTrigger(15_000), true)
  assert.equal(controller.getState().open, true)
  assert.equal(storage.getItem(PRICING_EXIT_SURVEY_STORAGE_KEY), 'shown')

  // Second trigger in same session or fresh controller instance is blocked
  assert.equal(controller.tryTrigger(30_000), false)
  const reloaded = createExitSurveyController({
    path: '/pricing/',
    surface: 'pricing_page',
    source: 'pricing_exit_bubble',
    storage,
    emit: () => true,
  })
  assert.equal(reloaded.tryTrigger(60_000), false)

  // Invalid reason rejected
  assert.equal(controller.submit('not_allowed'), false)
  assert.equal(sent.length, 0)

  // Valid pill click emits exact payload and marks submitted
  assert.equal(controller.submit('want_sample'), true)
  assert.equal(storage.getItem(PRICING_EXIT_SURVEY_STORAGE_KEY), 'submitted')
  assert.deepEqual(sent, [{
    name: 'pricing_exit_survey',
    props: {
      sku: 'pro',
      surface: 'pricing_page',
      source: 'pricing_exit_bubble',
      reason: 'want_sample',
    },
    opts: { path: '/pricing/' },
  }])
  assert.equal(controller.submit('too_expensive'), false)
  assert.equal(sent.length, 1)

  // Checkout click suppresses trigger and closes if already open
  const storage2 = createMemoryStorage()
  const c2 = createExitSurveyController({
    path: '/pricing/',
    surface: 'pricing_page',
    source: 'pricing_exit_bubble',
    storage: storage2,
    emit: () => true,
  })
  c2.markCheckoutClicked()
  assert.equal(c2.tryTrigger(25_000), false)
  assert.equal(c2.getState().open, false)

  // Mobile upward exit helper
  assert.equal(shouldTriggerMobileUpwardExit({ maxScrollY: 120, currentScrollY: 0, upwardBurstPx: 120 }), false)
  assert.equal(shouldTriggerMobileUpwardExit({ maxScrollY: 450, currentScrollY: 300, upwardBurstPx: 150 }), true)
  assert.equal(shouldTriggerMobileUpwardExit({ maxScrollY: 450, currentScrollY: 60, upwardBurstPx: 20 }), true)
})

test('HLO-1438 emitPricingMicroscope posts directly to /api/events without aliasing, tags probe=1 under webdriver, and honors DNT/GPC', () => {
  const calls = []
  globalThis.window = { navigator: { webdriver: true, userAgent: 'Playwright' }, location: { pathname: '/pricing/' } }
  const sent = emitPricingMicroscope(
    'checkout_click',
    { sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro' },
    {
      path: '/pricing/',
      fetchImpl: (url, init) => {
        calls.push({ url, init })
        return Promise.resolve(Response.json({ ok: true }))
      },
    },
  )
  assert.equal(sent, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, PRICING_EVENTS_ENDPOINT)
  assert.equal(calls[0].init.credentials, 'omit')
  assert.equal(calls[0].init.referrerPolicy, 'no-referrer')
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    name: 'checkout_click',
    path: '/pricing/',
    props: { sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro', probe: 1 },
  })

  // DNT/GPC suppresses emission
  globalThis.window = { navigator: { doNotTrack: '1' }, location: { pathname: '/pricing/' } }
  assert.equal(emitPricingMicroscope('pricing_view', { sku: 'pro' }, { path: '/pricing/', fetchImpl: () => Promise.resolve(Response.json({ ok: true })) }), false)
  globalThis.window = { navigator: { globalPrivacyControl: true }, location: { pathname: '/pricing/' } }
  assert.equal(emitPricingMicroscope('pricing_view', { sku: 'pro' }, { path: '/pricing/', fetchImpl: () => Promise.resolve(Response.json({ ok: true })) }), false)

  // Payload sanitizer ignores invalid enum values
  assert.deepEqual(buildMicroscopePayload('pricing_exit_survey', '/pricing/', { sku: 'pro', reason: 'too_expensive' }, { probe: false }), {
    name: 'pricing_exit_survey',
    path: '/pricing/',
    props: { sku: 'pro', reason: 'too_expensive' },
  })
})

test('HLO-1438 PricingExitSurvey copy, 4 required pills, non-blocking layout, and zero $12 regression', () => {
  const src = read('../components/native/PricingExitSurvey.tsx')
  const css = read('../components/native/batch-pricing.css')
  assert.match(src, /Quick 1-tap question: What held you back\?/)
  assert.match(src, /Thanks — noted!/)
  assert.equal(/\$12\b/.test(src), false)
  assert.equal(/aria-modal="true"/.test(src), false)
  assert.deepEqual(
    EXIT_SURVEY_OPTIONS.map((o) => [o.reason, o.label]),
    [
      ['too_expensive', 'Price feels high'],
      ['want_sample', 'Want to see a full sample first'],
      ['no_google_login', "Don't want to sign in first"],
      ['just_browsing', 'Just exploring for now'],
    ],
  )
  assert.match(css, /\.bp-exit-survey\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?right:\s*16px;[\s\S]*?bottom:\s*16px;/)
})

async function runSignInMicroscope({
  account = { label: 'private', confirmation: 'private' },
  checkoutResponse = { ok: true, status: 200, body: { redirect: 'https://checkout.waffo.ai/pay', ref: '12345678-1234-1234-1234-123456789abc' } },
  receiptStatus = 'pending',
  privacy = {},
} = {}) {
  const html = render({ site: 'example.test', landing: '/batch/', prices: { pro: 499 }, client: 'local', nonce: 'test', route: 'account', challengeHash: 'test', sku: 'pro' })
  const script = html.match(/<script nonce="test">([\s\S]+?)<\/script>/)[1]
  const elements = {}, microscope = [], redirects = []
  const fetch = async (url, options) => {
    if (url === '/api/events') {
      microscope.push({ url, options, body: JSON.parse(options.body) })
      return Response.json({ ok: true })
    }
    if (url === '/api/_site/events') return Response.json({ ok: true })
    if (url === '/api/pay/checkout') {
      return Response.json(checkoutResponse.body, { status: checkoutResponse.status })
    }
    return Response.json({ account, products: ['pro'], grants: [], receiptStatus })
  }
  runInNewContext(script, {
    window: {},
    location: { assign: (url) => redirects.push(url), reload() {}, replace() {} },
    document: { getElementById: (id) => (elements[id] ??= {}), createElement: () => ({}), head: { append() {} } },
    navigator: { webdriver: true, ...privacy },
    fetch, URL, AbortSignal,
    sessionStorage: { removeItem() {}, setItem() {} },
  })
  await new Promise((resolve) => setImmediate(resolve))
  if (elements.pay?.onclick) await elements.pay.onclick()
  return { microscope, redirects }
}

test('HLO-1438 sign-in page emits auth_wall_hit and waffo_redirect to /api/events with zero PII and respects DNT/GPC', async () => {
  const unauth = await runSignInMicroscope({ account: null })
  assert.equal(unauth.microscope.length, 1)
  assert.deepEqual(unauth.microscope[0].body, {
    name: 'auth_wall_hit',
    path: '/api/pay/account',
    props: { sku: 'pro', surface: 'account_checkout', reason: 'sign_in_prompt', probe: 1 },
  })

  const ok = await runSignInMicroscope()
  assert.deepEqual(ok.redirects, ['https://checkout.waffo.ai/pay'])
  assert.equal(ok.microscope.length, 1)
  assert.deepEqual(ok.microscope[0].body, {
    name: 'waffo_redirect',
    path: '/api/pay/account',
    props: { sku: 'pro', surface: 'account_checkout', provider: 'waffo', probe: 1 },
  })
  assert.ok(!JSON.stringify(ok.microscope[0].body).includes('waffo.ai'))
  assert.ok(!JSON.stringify(ok.microscope[0].body).includes('12345678'))

  const failed = await runSignInMicroscope({ checkoutResponse: { ok: false, status: 503, body: { error: 'temporarily_unavailable' } } })
  assert.equal(failed.redirects.length, 0)
  assert.equal(failed.microscope.length, 0)

  const expired = await runSignInMicroscope({ checkoutResponse: { ok: false, status: 401, body: { error: 'sign_in_required' } } })
  assert.equal(expired.microscope.length, 1)
  assert.equal(expired.microscope[0].body.name, 'auth_wall_hit')
  assert.equal(expired.microscope[0].body.props.reason, 'session_expired')

  const dnt = await runSignInMicroscope({ privacy: { doNotTrack: '1' } })
  assert.deepEqual(dnt.redirects, ['https://checkout.waffo.ai/pay'])
  assert.equal(dnt.microscope.length, 0)

  const gpc = await runSignInMicroscope({ privacy: { globalPrivacyControl: true } })
  assert.deepEqual(gpc.redirects, ['https://checkout.waffo.ai/pay'])
  assert.equal(gpc.microscope.length, 0)
})
