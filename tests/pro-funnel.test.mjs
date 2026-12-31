import {test, afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {
  PRO_ANCHOR_VARIANT,
  makeProAnchorFunnel,
  makeProTracker,
  resolveBatchEntrySource,
  watchProOffer,
  watchProVisibility,
} from '../lib/pro-funnel.ts'
import {api} from '../backend/api.mjs'
import {render} from '../billing/sign-in.mjs'

const wall = 'paywall_impression', click = 'paywall_cta_click'
const nav = {v:1, event:click, surface:'page', cta_kind:'nav_pricing_click'}
const buy = {v:1, event:click, surface:'panel', cta_kind:'buy_cta_click'}
const yes = () => true

afterEach(() => {
  delete globalThis.window
  delete globalThis.document
  delete globalThis.IntersectionObserver
})

test('resolveBatchEntrySource distinguishes pricing referral, direct #pro anchor, and ordinary /batch/', () => {
  const origin = 'https://audiobpmcalculator.com'
  assert.equal(resolveBatchEntrySource({origin, hash: '#pro'}, `${origin}/pricing/`), 'pricing_pro')
  assert.equal(resolveBatchEntrySource({origin, hash: '#pro'}, `${origin}/pricing`), 'pricing_pro')
  assert.equal(resolveBatchEntrySource({origin, hash: ''}, `${origin}/pricing/`), 'pricing_free')
  assert.equal(resolveBatchEntrySource({origin, hash: '#pro'}, ''), 'direct_anchor')
  assert.equal(resolveBatchEntrySource({origin, hash: '#pro'}, `${origin}/`), 'direct_anchor')
  assert.equal(resolveBatchEntrySource({origin, hash: '#pro'}, 'https://other.invalid/pricing/'), 'direct_anchor')
  assert.equal(resolveBatchEntrySource({origin, hash: ''}, ''), 'direct_batch')
})

test('Pro anchor funnel separates offer_open, paywall_shown, and cta_click with fast-click backfill and dedupe', () => {
  globalThis.window = {navigator: {}}
  const events = []
  const emit = (name, props) => events.push({name, props})

  const pricing = makeProAnchorFunnel({surface: 'pricing_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(pricing.trackOfferOpen(), true)
  assert.equal(pricing.trackOfferOpen(), false)
  assert.equal(pricing.trackPaywallShown(), false)
  assert.equal(pricing.trackCtaClick(() => true), false)

  // Fast click on a genuinely visible Batch Pro card backfills paywall_shown once before cta_click.
  const batchVisible = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(batchVisible.trackCtaClick(() => true), true)
  assert.equal(batchVisible.trackCtaClick(() => true), false)
  assert.equal(batchVisible.trackPaywallShown(), false)

  // Click when card is NOT visible never fabricates paywall_shown.
  const batchHidden = makeProAnchorFunnel({surface: 'batch_pro', source: 'direct_anchor', allowed: yes, emit})
  assert.equal(batchHidden.trackCtaClick(() => false), true)
  assert.equal(batchHidden.trackCheckoutError('storage_blocked'), true)

  assert.deepEqual(events, [
    {name: 'offer_open', props: {surface: 'pricing_pro', moment: 'page', offer_id: 'pro', variant: PRO_ANCHOR_VARIANT, source: 'pricing_pro'}},
    {name: 'paywall_shown', props: {surface: 'batch_pro', moment: 'page', offer_id: 'pro', variant: PRO_ANCHOR_VARIANT, source: 'pricing_pro'}},
    {name: 'cta_click', props: {surface: 'batch_pro', moment: 'page', offer_id: 'pro', plan_id: 'pro', variant: PRO_ANCHOR_VARIANT, source: 'pricing_pro'}},
    {name: 'cta_click', props: {surface: 'batch_pro', moment: 'page', offer_id: 'pro', plan_id: 'pro', variant: PRO_ANCHOR_VARIANT, source: 'direct_anchor'}},
    {name: 'checkout_error', props: {surface: 'batch_pro', moment: 'page', offer_id: 'pro', plan_id: 'pro', variant: PRO_ANCHOR_VARIANT, source: 'direct_anchor', reason: 'storage_blocked'}},
  ])
})

test('Pro anchor funnel honors DNT, GPC, and consent withdrawal across all events', () => {
  const events = []
  const emit = (name, props) => events.push({name, props})
  globalThis.window = {navigator: {}}
  for (const signal of [{globalPrivacyControl: true}, {doNotTrack: '1'}, {doNotTrack: 'yes'}, {msDoNotTrack: '1'}]) {
    window.navigator = signal
    const p = makeProAnchorFunnel({surface: 'pricing_pro', source: 'pricing_pro', allowed: yes, emit})
    const b = makeProAnchorFunnel({surface: 'batch_pro', source: 'direct_anchor', allowed: yes, emit})
    assert.equal(p.trackOfferOpen(), false)
    assert.equal(b.trackPaywallShown(), false)
    assert.equal(b.trackCtaClick(() => true), false)
    assert.equal(b.trackCheckoutError('storage_blocked'), false)
  }
  window.navigator = {}
  let consent = true
  const live = makeProAnchorFunnel({surface: 'batch_pro', source: 'direct_anchor', allowed: () => consent, emit})
  assert.equal(live.trackPaywallShown(), true)
  consent = false
  assert.equal(live.trackCtaClick(() => true), false)
  assert.equal(events.length, 1)
})

test('watchProVisibility requires 50% visibility of card and button for 1 continuous second', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const events = []
  globalThis.window = Object.assign(new EventTarget(), {navigator: {}, setTimeout, clearTimeout, innerWidth: 1440, innerHeight: 900})
  globalThis.document = Object.assign(new EventTarget(), {visibilityState: 'visible'})
  let change
  globalThis.IntersectionObserver = class {
    constructor(cb, options) { change = cb; assert.equal(options.threshold, 0.5) }
    observe() {} disconnect() {} takeRecords() { return [] }
  }
  const card = {isConnected: true, closest: () => null, getBoundingClientRect: () => ({top: 100, bottom: 400, left: 100, right: 900, width: 800, height: 300})}
  const button = {...card, matches: () => false}
  const funnel = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit: (name, props) => events.push({name, props})})
  const watcher = watchProVisibility(card, button, funnel)
  change([{target: card, intersectionRatio: 0.6, isIntersecting: true}, {target: button, intersectionRatio: 0.49, isIntersecting: true}])
  t.mock.timers.tick(1200)
  assert.equal(events.length, 0)
  change([{target: button, intersectionRatio: 0.8, isIntersecting: true}])
  t.mock.timers.tick(999)
  assert.equal(events.length, 0)
  t.mock.timers.tick(1)
  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'paywall_shown')
  assert.equal(events[0].props.surface, 'batch_pro')
  assert.equal(events[0].props.variant, PRO_ANCHOR_VARIANT)
  watcher.stop()
})

test('one hit per placement and step; a click cannot synthesize an impression, redirect or purchase', () => {
  globalThis.window = {navigator:{}}
  const hits = []
  for (const surface of ['page','panel']) {
    const tracker = makeProTracker(surface, yes, hit => hits.push(hit))
    for (const event of [wall,wall,click,click,'checkout_redirect','purchase_confirmed','track.wav']) {
      tracker.track(event, {filename:'track.wav', email:'invalid@example.org'})
    }
  }
  assert.deepEqual(hits, [{v:1,event:wall,surface:'page'},nav,{v:1,event:wall,surface:'panel'},buy])
  const fast = makeProTracker('panel', yes, hit => hits.push(hit))
  fast.track(click); fast.track(wall)
  assert.deepEqual(hits.slice(4), [buy])
})

test('SSR, unknown/withdrawn permission, GPC and all DNT variants fail closed on every action', () => {
  const hits = []
  const tracker = allowed => makeProTracker('panel', allowed, hit => hits.push(hit))
  tracker(yes).track(click)
  globalThis.window = {navigator:{}}
  for (const allowed of [() => undefined, () => false, () => {throw Error()}]) tracker(allowed).track(click)
  for (const signal of [{globalPrivacyControl:true},{doNotTrack:'1'},{doNotTrack:'yes'},{msDoNotTrack:1}]) {
    window.navigator = signal
    tracker(yes).track(wall); tracker(yes).track(click)
  }
  window.navigator = {}; window.doNotTrack = 'YES'; tracker(yes).track(click)
  delete window.doNotTrack
  let permission = true
  const live = tracker(() => permission)
  live.track(wall); permission = false; live.track(click)
  assert.deepEqual(hits, [{v:1,event:wall,surface:'panel'}])
})

test('only a fixed credentialless first-party POST; transport failures do not block actions or retry', t => {
  globalThis.window = {navigator:{}}
  const send = t.mock.method(globalThis, 'fetch', () => Promise.reject(Error('offline')))
  const tracker = makeProTracker('page', yes)
  tracker.track(click); tracker.track(click)
  assert.equal(send.mock.callCount(), 1)
  const [path, options] = send.mock.calls[0].arguments
  assert.equal(path, '/_funnel')
  assert.deepEqual(options, {method:'POST',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
    keepalive:true,redirect:'error',body:JSON.stringify(nav)})
  assert.doesNotThrow(() => makeProTracker('panel', yes, () => {throw Error()}).track(click))
})

test('both card and button must stay at 50% for one continuous foreground second; teardown cancels', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const hits = []
  globalThis.window = Object.assign(new EventTarget(), {navigator:{}, setTimeout, clearTimeout})
  globalThis.document = Object.assign(new EventTarget(), {visibilityState:'visible'})
  let change
  globalThis.IntersectionObserver = class {
    constructor(cb, options) { change = cb; assert.equal(options.threshold, 0.5) }
    observe() {} disconnect() {} takeRecords() { return [] }
  }
  const card = {isConnected:true, closest:()=>null}, button = {...card,matches:()=>false}
  const show = (target, ratio) => change([{target,intersectionRatio:ratio,isIntersecting:true}])
  function watch() { return watchProOffer(card,button,makeProTracker('panel',yes,hit=>hits.push(hit))) }
  const stop = watch()
  show(card,1); show(button,0.49); t.mock.timers.tick(1200)
  show(button,0.5); t.mock.timers.tick(800); show(card,0.4); show(card,1); t.mock.timers.tick(700)
  document.visibilityState = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); t.mock.timers.tick(2000)
  document.visibilityState = 'visible'; document.dispatchEvent(new Event('visibilitychange')); t.mock.timers.tick(999)
  assert.deepEqual(hits, [])
  t.mock.timers.tick(1); stop()
  const cancel = watch(); show(card,1); show(button,1); t.mock.timers.tick(800)
  window.dispatchEvent(new Event('shipsite:analytics-consent')); t.mock.timers.tick(350)
  button.matches = () => true; t.mock.timers.tick(850)
  button.matches = () => false; show(button,1); cancel(); t.mock.timers.tick(1100)
  assert.deepEqual(hits, [{v:1,event:wall,surface:'panel'}])
})

const origin = 'https://audiobpmcalculator.com'
function request(hit, headers = {}, path = '/_funnel') {
  const body = JSON.stringify(hit)
  return new Request(origin + path, {method:'POST',body,headers:{origin,'content-length':String(Buffer.byteLength(body)),...headers}})
}

test('receiver aggregates only static dimensions, partitions probes, and stores no per-visitor rows', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_schema.sql', import.meta.url),'utf8'))
  const env = {DB:{prepare:q=>({bind:(...args)=>({run:()=>db.prepare(q).run(...args)})})},
    SHIPSITE_ENVIRONMENT:'production', NEXT_PUBLIC_SITE_URL:origin, CF_VERSION_METADATA:{id:'local-test'}}
  for (const hit of [nav,buy,buy,{v:1,surface:'panel',event:wall}]) assert.equal((await api(request(hit),env)).status,204)
  assert.equal((await api(request(buy,{'x-shipsite-probe':'1'}),env)).status,204)
  const rows = db.prepare('SELECT * FROM shipsite_events').all()
  assert.equal(rows.length,4)
  const counts = rows.map(r=>JSON.parse(r.props))
  assert.deepEqual(counts.map(p=>[p.event,p.surface,p.cta_kind,p.count,p.probe]),[
    [click,'page',nav.cta_kind,1,0],[click,'panel',buy.cta_kind,2,0],[wall,'panel',undefined,1,0],[click,'panel',buy.cta_kind,1,1]])
  assert.ok(rows.every(row => row.sid === '' && row.name === 'pro_funnel_daily'))
  db.close()
})

test('receiver rejects cross-origin, oversized, sensitive, wrong-intent and client payment events, including legacy route', async () => {
  for (const headers of [{origin:'null'},{origin:'https://other.invalid'},{dnt:'1'},{'sec-gpc':'1'}]) {
    assert.equal((await api(request(nav,headers),{})).status,403)
  }
  assert.equal((await api(request(nav),{SHIPSITE_ENVIRONMENT:'production',NEXT_PUBLIC_SITE_URL:'https://other.invalid'})).status,403)
  assert.equal((await api(request(nav,{},'/_funnel?filename=demo.wav'),{})).status,403)
  assert.equal((await api(request(nav,{'content-type':'application/json'}),{})).status,415)
  assert.equal((await api(new Request(origin+'/_funnel'),{})).status,405)
  assert.equal((await api(request(nav,{'content-length':'300'}),{})).status,413)
  for (const hit of [{...buy,file:'demo.wav'},{...buy,order_id:'x'},{...nav,cta_kind:buy.cta_kind},
    {...nav,event:wall},{...buy,v:2},{...buy,surface:'result'},{...buy,event:'checkout_redirect'},{...buy,event:'purchase_confirmed'}]) {
    assert.equal((await api(request(hit),{})).status,400)
  }
  for (const name of [wall,click,'checkout_start','checkout_started','checkout_redirect','purchase_confirmed','pro_funnel_daily']) {
    assert.equal((await api(request({name,path:'/batch/'},{},'/api/_site/events'),{})).status,400)
  }
  assert.equal((await api(request(buy),{})).status,503)
})

test('first-party collector accepts offer_open, paywall_shown, cta_click, auth_required, checkout_error with surface, skips DNT/GPC, and blocks client checkout creation', async () => {
  const rows = []
  const DB = {prepare: () => ({bind: (...values) => ({run: () => rows.push(values)})})}
  for (const name of ['checkout_start', 'checkout_started', 'purchase', 'refund']) {
    const req = new Request('https://example.test/api/_site/events', {method:'POST', body:JSON.stringify({
      name, path:'/api/pay/account', props:{offer_id:'pro', plan_id:'pro', provider:'waffo', moment:'page', probe:1}
    })})
    assert.equal((await api(req, {DB})).status, 400)
  }
  for (const [name, surface] of [['offer_open','pricing_pro'],['paywall_shown','batch_pro'],['cta_click','batch_pro'],['auth_required','account_checkout'],['checkout_error','account_checkout']]) {
    const req = new Request('https://example.test/api/_site/events', {method:'POST', body:JSON.stringify({
      name, path:'/batch/', props:{surface, source:'pricing_pro', offer_id:'pro', variant:PRO_ANCHOR_VARIANT, moment:'page', reason:'sign_in_prompt', filename:'secret.wav', email:'a@b.com'}
    })})
    assert.equal((await api(req, {DB})).status, 200)
  }
  for (const header of [{dnt:'1'}, {'sec-gpc':'1'}]) {
    const req = new Request('https://example.test/api/_site/events', {method:'POST', headers:header, body:JSON.stringify({
      name:'offer_open', path:'/pricing/', props:{surface:'pricing_pro', offer_id:'pro', moment:'page'}
    })})
    assert.equal((await api(req, {DB})).status, 200)
  }
  assert.equal(rows.length, 5)
  assert.deepEqual(rows.map(row => row[1]), ['offer_open','paywall_shown','cta_click','auth_required','checkout_error'])
  assert.deepEqual(rows.map(row => JSON.parse(row[3]).surface), ['pricing_pro','batch_pro','batch_pro','account_checkout','account_checkout'])
  assert.ok(rows.every(row => !row[3].includes('secret.wav') && !row[3].includes('a@b.com')))
})

// Exercise the standalone account document without Google, a live order or a real redirect.
async function runAccountPage({
  account = {label:'private', confirmation:'private'},
  checkoutResponse = {ok: true, body: {redirect: 'https://checkout.waffo.ai/pay', ref: '12345678-1234-1234-1234-123456789abc'}},
  receiptStatus = 'pending',
  privacy = {},
  blockAnalytics = false,
  clickPayCount = 1,
  clickBack = false,
} = {}) {
  const html = render({site:'example.test', landing:'/batch/', prices:{pro:499}, client:'local', nonce:'test', route:'account', challengeHash:'test', sku:'pro'})
  const script = html.match(/<script nonce="test">([\s\S]+?)<\/script>/)[1]
  const elements = {}, events = [], orders = [], redirects = []
  const plan = {account, products:['pro'], grants:[], receiptStatus}
  const fetch = async (url, options) => {
    if (url === '/api/_site/events') {
      if (blockAnalytics) throw Error('offline')
      events.push(options)
      return Response.json({ok: true})
    }
    if (url === '/api/pay/checkout') {
      orders.push(JSON.parse(options.body))
      return Response.json(checkoutResponse.body, {status: checkoutResponse.ok ? 200 : (checkoutResponse.status ?? 503)})
    }
    return Response.json(plan)
  }
  const head = {append() {}}
  runInNewContext(script, {
    window:{},
    location:{assign: url => redirects.push(url), reload(){}, replace(){}},
    document:{getElementById:id=>elements[id]??={}, createElement:()=>({}), head},
    navigator:{webdriver:true,...privacy},
    fetch, URL, AbortSignal,
    sessionStorage:{removeItem(){}, setItem(){}},
  })
  await new Promise(resolve => setImmediate(resolve))
  if (clickBack && elements.back?.onclick) elements.back.onclick()
  if (elements.pay?.onclick) {
    for (let i = 0; i < clickPayCount; i++) await elements.pay.onclick()
  }
  return {events, orders, redirects, elements}
}

test('sign-in page never forges client checkout_started on success and guards double-clicks', async () => {
  const {events, orders, redirects} = await runAccountPage({clickPayCount: 2})
  assert.equal(orders.length, 1)
  assert.deepEqual(orders, [{sku:'pro', confirmation:'private'}])
  assert.deepEqual(redirects, ['https://checkout.waffo.ai/pay'])
  assert.deepEqual(events, [])
})

test('sign-in page emits auth_required for unauthenticated prompt and cancel, honoring DNT/GPC', async () => {
  const {events} = await runAccountPage({account: null, clickPayCount: 0, clickBack: true})
  assert.equal(events.length, 2)
  assert.deepEqual(events.map(e => JSON.parse(e.body)), [
    {name:'auth_required', path:'/api/pay/account', props:{surface:'account_checkout', moment:'page', offer_id:'pro', plan_id:'pro', variant:PRO_ANCHOR_VARIANT, reason:'sign_in_prompt', probe:1}},
    {name:'auth_required', path:'/api/pay/account', props:{surface:'account_checkout', moment:'page', offer_id:'pro', plan_id:'pro', variant:PRO_ANCHOR_VARIANT, reason:'sign_in_cancelled', probe:1}},
  ])
  for (const privacy of [{doNotTrack:'1'}, {doNotTrack:'yes'}, {globalPrivacyControl:true}]) {
    const res = await runAccountPage({account: null, clickPayCount: 0, clickBack: true, privacy})
    assert.deepEqual(res.events, [])
  }
})

test('sign-in page emits checkout_error reason enum on checkout failure and never blocks on analytics outage', async () => {
  const failed = await runAccountPage({checkoutResponse: {ok: false, status: 503, body: {error: 'temporarily_unavailable'}}})
  assert.equal(failed.redirects.length, 0)
  assert.equal(failed.events.length, 1)
  assert.equal(failed.events[0].credentials, 'omit')
  assert.equal(failed.events[0].referrerPolicy, 'no-referrer')
  assert.deepEqual(JSON.parse(failed.events[0].body), {
    name:'checkout_error', path:'/api/pay/account',
    props:{surface:'account_checkout', moment:'page', offer_id:'pro', plan_id:'pro', variant:PRO_ANCHOR_VARIANT, reason:'temporarily_unavailable', probe:1},
  })

  const expired = await runAccountPage({checkoutResponse: {ok: false, status: 401, body: {error: 'sign_in_required'}}})
  assert.equal(JSON.parse(expired.events[0].body).name, 'auth_required')
  assert.equal(JSON.parse(expired.events[0].body).props.reason, 'session_expired')

  const blockedAnalytics = await runAccountPage({blockAnalytics: true})
  assert.deepEqual(blockedAnalytics.redirects, ['https://checkout.waffo.ai/pay'])
})
