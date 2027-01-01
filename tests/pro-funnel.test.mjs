import {test, afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {generateKeyPair, exportJWK, SignJWT} from 'jose'
import {
  ENTRY_PAYWALL_SHOWN_KEY,
  PRO_ANCHOR_VARIANT,
  makeProAnchorFunnel,
  makeProTracker,
  planProAnchorScroll,
  resolveBatchEntrySource,
  shouldActivateProAnchor,
  watchProOffer,
  watchProVisibility,
} from '../lib/pro-funnel.ts'
import {api} from '../backend/api.mjs'
import {account as accountHandler, client as googleClient} from '../billing/account.mjs'
import {site as billingSite} from '../billing/catalog.mjs'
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

test('HLO-706 P1-02 shouldActivateProAnchor blocks passive async focus steal while allowing explicit activation', () => {
  const body = {id: 'body'}
  const html = {id: 'html'}
  const jumpBtn = {id: 'jump-btn'}
  const chooseBtn = {id: 'choose-btn'}
  const heading = {id: 'batch-pro-heading'}
  const card = {contains: el => el === heading}

  // Passive arrival / async load: allowed only when focus is neutral or already inside #pro.
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: null, body, documentElement: html, card}), true)
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: body, body, documentElement: html, card}), true)
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: html, body, documentElement: html, card}), true)
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: heading, body, documentElement: html, card}), true)

  // Passive arrival / async load: MUST NOT steal focus when user already focused another control.
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: chooseBtn, body, documentElement: html, card}), false)
  assert.equal(shouldActivateProAnchor({mode: 'passive', activeElement: jumpBtn, body, documentElement: html, card}), false)

  // Explicit user activation (click/tap/Enter on Jump to Pro or collapsed Review Pro): MUST scroll & focus #pro.
  assert.equal(shouldActivateProAnchor({mode: 'explicit', activeElement: jumpBtn, body, documentElement: html, card}), true)
  assert.equal(shouldActivateProAnchor({mode: 'explicit', activeElement: chooseBtn, body, documentElement: html, card}), true)
  assert.equal(shouldActivateProAnchor({mode: 'explicit', activeElement: body, body, documentElement: html, card}), true)
})

test('HLO-726 P1-03 planProAnchorScroll checks live viewport rects and never skips compositor scroll drift or occludes heading', () => {
  // 1. Initial arrival on 375x812 at scrollY=0 -> computes targetTop=580, needsScroll=true
  const initial = planProAnchorScroll({
    scrollY: 0,
    viewportWidth: 375,
    viewportHeight: 812,
    scrollHeight: 5492,
    headerBottom: 65,
    cardRect: {top: 661, bottom: 1466, height: 805},
    headingRect: {top: 678, bottom: 719, left: 44, right: 331, width: 287, height: 41},
    buyRect: {top: 1200, bottom: 1246},
  })
  assert.equal(initial.targetTop, 580)
  assert.equal(initial.needsScroll, true)
  assert.equal(initial.headingClippedHorizontally, false)

  // 2. Properly aligned at scrollY=580 -> needsScroll=false
  const aligned = planProAnchorScroll({
    scrollY: 580,
    viewportWidth: 375,
    viewportHeight: 812,
    scrollHeight: 5492,
    headerBottom: 65,
    cardRect: {top: 81, bottom: 886, height: 805},
    headingRect: {top: 98, bottom: 139, left: 44, right: 331, width: 287, height: 41},
    buyRect: {top: 620, bottom: 666},
  })
  assert.equal(aligned.targetTop, 580)
  assert.equal(aligned.headingOccludedTop, false)
  assert.equal(aligned.headingOccludedBottom, false)
  assert.equal(aligned.scrollDrifted, false)
  assert.equal(aligned.needsScroll, false)

  // 3. Exact compositor scroll-restoration race (scrollY=679 or 887 -> heading occluded behind 65px header):
  //    Document position (scrollY + cardRect.top = 661) is unchanged, yet live rect detects occlusion & drift!
  for (const driftedY of [679, 887]) {
    const delta = driftedY - 580
    const occluded = planProAnchorScroll({
      scrollY: driftedY,
      viewportWidth: 375,
      viewportHeight: 812,
      scrollHeight: 5492,
      headerBottom: 65,
      cardRect: {top: 81 - delta, bottom: 886 - delta, height: 805},
      headingRect: {top: 98 - delta, bottom: 139 - delta, left: 44, right: 331, width: 287, height: 41},
      buyRect: {top: 620 - delta, bottom: 666 - delta},
    })
    assert.equal(occluded.targetTop, 580)
    assert.equal(occluded.headingOccludedTop, true)
    assert.equal(occluded.scrollDrifted, true)
    assert.equal(occluded.needsScroll, true)
  }

  // 4. Short viewport where buy button extends below fold: buy shift is capped so heading stays strictly >= headerBottom + 2
  const tight = planProAnchorScroll({
    scrollY: 0,
    viewportWidth: 375,
    viewportHeight: 620,
    scrollHeight: 5492,
    headerBottom: 65,
    cardRect: {top: 661, bottom: 1466, height: 805},
    headingRect: {top: 678, bottom: 719, left: 44, right: 331, width: 287, height: 41},
    buyRect: {top: 1300, bottom: 1350},
  })
  assert.ok(678 - tight.targetTop >= 65 + 2, `heading top after scroll (${678 - tight.targetTop}) must stay below header (65)`)

  // 5. Horizontal clipping flagged cleanly
  const clippedX = planProAnchorScroll({
    scrollY: 580,
    viewportWidth: 375,
    viewportHeight: 812,
    scrollHeight: 5492,
    headerBottom: 65,
    cardRect: {top: 81, bottom: 886, height: 805},
    headingRect: {top: 98, bottom: 139, left: 44, right: 390, width: 346, height: 41},
    buyRect: {top: 620, bottom: 666},
  })
  assert.equal(clippedX.headingClippedHorizontally, true)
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

test('same-entry paywall_shown is deduped via boolean history.state across reload/back without IDs, while new entries stay counted', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  const events = []
  const emit = (name, props) => events.push({name, props})

  function makeHistory(initialState = null) {
    const calls = []
    return {
      state: initialState,
      calls,
      replaceState(nextState, title, url) {
        this.state = nextState
        calls.push({nextState, title, url})
      },
    }
  }

  // 1. Entry A arrives from /pricing/ -> /batch/#pro, preserves Next.js internal history keys
  const entryA = makeHistory({__NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: ['root']})
  globalThis.window = Object.assign(new EventTarget(), {
    navigator: {},
    history: entryA,
    setTimeout,
    clearTimeout,
    innerWidth: 375,
    innerHeight: 812,
  })
  globalThis.document = Object.assign(new EventTarget(), {visibilityState: 'visible'})
  let observed = 0
  let change
  globalThis.IntersectionObserver = class {
    constructor(cb) { change = cb }
    observe() { observed++ }
    disconnect() {}
    takeRecords() { return [] }
  }
  const card = {isConnected: true, closest: () => null, getBoundingClientRect: () => ({top: 80, bottom: 520, left: 16, right: 359, width: 343, height: 440})}
  const button = {...card, matches: () => false}

  const firstLoad = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  const w1 = watchProVisibility(card, button, firstLoad)
  change([{target: card, intersectionRatio: 0.9, isIntersecting: true}, {target: button, intersectionRatio: 1, isIntersecting: true}])
  t.mock.timers.tick(1000)
  w1.stop()

  assert.equal(events.length, 1)
  assert.equal(events[0].name, 'paywall_shown')
  assert.equal(entryA.state[ENTRY_PAYWALL_SHOWN_KEY], true)
  assert.equal(entryA.state.__NA, true)
  assert.deepEqual(Object.keys(entryA.state).sort(), ['__NA', '__PRIVATE_NEXTJS_INTERNALS_TREE', ENTRY_PAYWALL_SHOWN_KEY])
  assert.equal(entryA.calls[0].url, undefined)

  // 2. Reload or browser Back to Entry A (fresh JS heap, same history.state) -> NO duplicate paywall_shown
  const observedBeforeReload = observed
  const reloaded = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(reloaded.hasShown(), true)
  const w2 = watchProVisibility(card, button, reloaded)
  assert.equal(observed, observedBeforeReload)
  assert.equal(reloaded.trackPaywallShown(), false)
  // Clicking CTA after returning still emits cta_click without backfilling a 2nd paywall_shown
  assert.equal(reloaded.trackCtaClick(() => true), true)
  w2.stop()
  assert.deepEqual(events.map(e => e.name), ['paywall_shown', 'cta_click'])

  // 3. Fast click on a fresh entry (Entry B) backfills paywall_shown AND marks history.state so Back does not duplicate
  const entryB = makeHistory({__NA: true})
  window.history = entryB
  const fastClickLoad = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(fastClickLoad.trackCtaClick(() => true), true)
  assert.equal(entryB.state[ENTRY_PAYWALL_SHOWN_KEY], true)
  const backToEntryB = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(backToEntryB.hasShown(), true)
  assert.equal(backToEntryB.trackPaywallShown(), false)
  assert.deepEqual(events.map(e => e.name), ['paywall_shown', 'cta_click', 'paywall_shown', 'cta_click'])

  // 4. Reload before 1s elapsed on Entry C (never emitted yet) still counts once after reload
  const entryC = makeHistory({__NA: true})
  window.history = entryC
  const quickLeave = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  const w3 = watchProVisibility(card, button, quickLeave)
  change([{target: card, intersectionRatio: 0.9, isIntersecting: true}, {target: button, intersectionRatio: 1, isIntersecting: true}])
  t.mock.timers.tick(300)
  w3.stop()
  assert.equal(entryC.calls.length, 0)
  const afterQuickReload = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(afterQuickReload.hasShown(), false)
  assert.equal(afterQuickReload.trackPaywallShown(), true)
  assert.equal(entryC.state[ENTRY_PAYWALL_SHOWN_KEY], true)

  // 5. DNT/GPC never writes history.state and never emits
  const entryDnt = makeHistory({__NA: true})
  window.history = entryDnt
  window.navigator = {globalPrivacyControl: true}
  const dntFunnel = makeProAnchorFunnel({surface: 'batch_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(dntFunnel.trackPaywallShown(), false)
  assert.equal(dntFunnel.trackCtaClick(() => true), false)
  assert.equal(entryDnt.calls.length, 0)

  // 6. PricingPro resetOfferOpen supports a fresh new entry after BFCache Back to /pricing/
  window.navigator = {}
  const pricing = makeProAnchorFunnel({surface: 'pricing_pro', source: 'pricing_pro', allowed: yes, emit})
  assert.equal(pricing.trackOfferOpen(), true)
  assert.equal(pricing.trackOfferOpen(), false)
  pricing.resetOfferOpen()
  assert.equal(pricing.trackOfferOpen(), true)
  assert.equal(events.filter(e => e.name === 'offer_open').length, 2)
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

test('HLO-726 #13 merge simulation: concurrent dual-page Google sign-in preserves challenge isolation, sign_in_failed telemetry, and DNT/GPC', async t => {
  const siteOrigin = 'https://' + billingSite
  const {publicKey, privateKey} = await generateKeyPair('RS256')
  const jwk = {...await exportJWK(publicKey), kid: 'hlo726-sim', alg: 'RS256'}
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), 'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({keys: [jwk]})
  })

  // Real in-memory SQLite backing both billing/account.mjs and /api/_site/events
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('../migrations/0001_schema.sql', import.meta.url), 'utf8'))
  sql.exec(readFileSync(new URL('../billing/sessions.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(query) {
      const stmt = sql.prepare(query)
      return {
        first: () => stmt.get(),
        bind: (...args) => ({
          first: () => stmt.get(...args),
          all: () => ({results: stmt.all(...args)}),
          run: () => ({meta: stmt.run(...args)}),
          _exec: () => stmt.run(...args),
        }),
      }
    },
    async batch(ops) {
      return ops.map(op => op._exec())
    },
  }
  const eventEnv = {
    DB,
    SHIPSITE_ENVIRONMENT: 'preview',
    NEXT_PUBLIC_SITE_URL: siteOrigin,
    CF_VERSION_METADATA: {id: 'hlo726-sim'},
  }

  // Simulated browser cookie jar shared across two concurrent /api/pay/account tabs
  const jar = new Map()
  const cookieHeader = () => Array.from(jar, ([k, v]) => `${k}=${v}`).join('; ')
  const applySetCookies = res => {
    for (const raw of res.headers.getSetCookie()) {
      const [pair, ...attrs] = raw.split(';').map(s => s.trim())
      const eq = pair.indexOf('=')
      const name = pair.slice(0, eq)
      const val = pair.slice(eq + 1)
      if (attrs.some(a => /^Max-Age=0$/i.test(a))) jar.delete(name)
      else jar.set(name, val)
    }
  }

  const openAccountTab = async ({privacy = {}} = {}) => {
    const res = await accountHandler(new Request(siteOrigin + '/api/pay/account?sku=pro', {
      headers: cookieHeader() ? {cookie: cookieHeader()} : {},
    }), DB, 'account')
    assert.equal(res.status, 200)
    applySetCookies(res)
    const html = await res.text()
    const nonceAttr = html.match(/<script nonce="([a-f0-9]+)">/)[1]
    const challenge = html.match(/nonce:'([a-f0-9]{64})'/)[1]
    assert.ok(html.includes(`challenge:'${challenge}'`), 'Rendered script must pass challenge to login')
    assert.ok(html.includes("reportAccountEvent('auth_required','sign_in_failed')"), 'Rendered script must keep sign_in_failed telemetry')
    const script = html.match(new RegExp(`<script nonce="${nonceAttr}">([\\s\\S]+?)</script>`))[1]

    const elements = {}
    let gsiInit = null
    let appendedScript = null
    let reloads = 0
    const loginPayloads = []

    const pageFetch = async (urlPath, options = {}) => {
      if (urlPath === '/api/_site/events') {
        const hdrs = {'Content-Type': 'application/json'}
        if (privacy.doNotTrack === '1') hdrs.DNT = '1'
        if (privacy.globalPrivacyControl) hdrs['Sec-GPC'] = '1'
        return api(new Request(siteOrigin + urlPath, {method: 'POST', headers: hdrs, body: options.body}), eventEnv)
      }
      if (urlPath === '/api/pay/plan') {
        const hasSession = jar.has('__Host-purchase')
        return Response.json({
          account: hasSession ? {label: 'm***@example.test', confirmation: 'conf-1'} : null,
          products: ['pro'],
          grants: [],
          ready: true,
        })
      }
      if (urlPath === '/api/pay/login') {
        loginPayloads.push(JSON.parse(options.body))
        const loginRes = await accountHandler(new Request(siteOrigin + '/api/pay/login', {
          method: 'POST',
          headers: {origin: siteOrigin, 'Content-Type': 'application/json', cookie: cookieHeader()},
          body: options.body,
        }), DB, 'login')
        applySetCookies(loginRes)
        return loginRes
      }
      throw new Error(`Unexpected fetch: ${urlPath}`)
    }

    runInNewContext(script, {
      window: {},
      location: {assign() {}, reload() { reloads++ }, replace() {}},
      document: {
        getElementById: id => elements[id] ??= {textContent: ''},
        createElement: () => ({}),
        head: {append(node) { appendedScript = node }},
      },
      google: {
        accounts: {
          id: {
            initialize(cfg) { gsiInit = cfg },
            renderButton() {},
          },
        },
      },
      navigator: {webdriver: true, ...privacy},
      fetch: pageFetch,
      URL,
      AbortSignal,
      sessionStorage: {removeItem() {}, setItem() {}},
    })
    await new Promise(resolve => setImmediate(resolve))
    assert.ok(appendedScript && typeof appendedScript.onload === 'function')
    return {
      challenge,
      elements,
      appendedScript,
      loginPayloads,
      getReloads: () => reloads,
      loadGsi() {
        appendedScript.onload()
        assert.ok(gsiInit && typeof gsiInit.callback === 'function')
        assert.equal(gsiInit.nonce, challenge)
        return gsiInit
      },
    }
  }

  const readEvents = () =>
    sql.prepare('SELECT name, path, props, sid FROM shipsite_events ORDER BY rowid ASC').all()
      .map(r => ({...r, props: JSON.parse(r.props)}))

  // Open Tab 1 and Tab 2 concurrently (PR #13 scenario: Tab 2 must NOT invalidate Tab 1's challenge cookie)
  const tab1 = await openAccountTab()
  const tab2 = await openAccountTab()
  assert.notEqual(tab1.challenge, tab2.challenge)
  assert.equal(Array.from(jar.keys()).filter(k => k.startsWith('__Host-gsi-')).length, 2)

  const gsi1 = tab1.loadGsi()
  const gsi2 = tab2.loadGsi()

  // 1. Failed sign-in on Tab 1 (forged/mismatched JWT nonce) -> 401, sends challenge, records sign_in_failed once, no reload
  const wrongJwt = await new SignJWT({nonce: tab2.challenge, sub: 'user-1', email: 'm@example.test', email_verified: true})
    .setProtectedHeader({alg: 'RS256', kid: 'hlo726-sim'})
    .setIssuer('https://accounts.google.com')
    .setAudience(googleClient)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey)
  await gsi1.callback({credential: wrongJwt})
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(tab1.getReloads(), 0)
  assert.equal(tab1.elements.msg.textContent, 'Sign-in failed. Allow cookies and reload to try again.')
  assert.deepEqual(tab1.loginPayloads[0], {credential: wrongJwt, challenge: tab1.challenge})

  // Repeat failure on same page -> deduplicated by seenAuthReasons
  await gsi1.callback({credential: wrongJwt})
  await new Promise(resolve => setImmediate(resolve))
  let evs = readEvents()
  assert.equal(evs.filter(e => e.name === 'auth_required' && e.props.reason === 'sign_in_prompt').length, 2)
  assert.equal(evs.filter(e => e.name === 'auth_required' && e.props.reason === 'sign_in_failed').length, 1)
  assert.equal(evs.filter(e => e.name === 'checkout_started').length, 0)
  assert.ok(evs.every(e => e.sid === '' && e.props.surface === 'account_checkout' && e.props.probe === 1))

  // 2. Valid sign-in on Tab 1 AFTER Tab 2 opened -> succeeds with Tab 1's own challenge cookie, leaves Tab 2's cookie intact
  const tab1Jwt = await new SignJWT({nonce: tab1.challenge, sub: 'user-1', email: 'm@example.test', email_verified: true})
    .setProtectedHeader({alg: 'RS256', kid: 'hlo726-sim'})
    .setIssuer('https://accounts.google.com')
    .setAudience(googleClient)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey)
  await gsi1.callback({credential: tab1Jwt})
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(tab1.getReloads(), 1)
  assert.equal(jar.has('__Host-purchase'), true)
  assert.equal(jar.has('__Host-gsi-' + tab1.challenge.slice(0, 24)), false, 'Tab 1 challenge cookie must be cleared after login')
  assert.equal(jar.has('__Host-gsi-' + tab2.challenge.slice(0, 24)), true, 'Tab 2 challenge cookie must remain valid')

  // 3. Tab 2 can still sign in independently using its intact challenge cookie
  const tab2Jwt = await new SignJWT({nonce: tab2.challenge, sub: 'user-2', email: 'n@example.test', email_verified: true})
    .setProtectedHeader({alg: 'RS256', kid: 'hlo726-sim'})
    .setIssuer('https://accounts.google.com')
    .setAudience(googleClient)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey)
  await gsi2.callback({credential: tab2Jwt})
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(tab2.getReloads(), 1)
  assert.equal(jar.has('__Host-gsi-' + tab2.challenge.slice(0, 24)), false)
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM purchase_sessions').get().n, 2)

  // 4. Script load failure reports google_script_error, and DNT/GPC suppresses all account failure events
  jar.delete('__Host-purchase')
  const errTab = await openAccountTab()
  errTab.appendedScript.onerror()
  await new Promise(resolve => setImmediate(resolve))
  evs = readEvents()
  assert.equal(evs.filter(e => e.name === 'auth_required' && e.props.reason === 'google_script_error').length, 1)

  const countBeforeDnt = evs.length
  const dntTab = await openAccountTab({privacy: {doNotTrack: '1', globalPrivacyControl: true}})
  const dntGsi = dntTab.loadGsi()
  await dntGsi.callback({credential: 'invalid'})
  dntTab.appendedScript.onerror()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(readEvents().length, countBeforeDnt, 'DNT/GPC must emit zero account events on sign_in_failed or script error')

  sql.close()
})
