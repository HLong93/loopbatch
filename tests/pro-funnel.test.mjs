import {test, afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {makeProTracker, watchProOffer} from '../lib/pro-funnel.ts'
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
  for (const name of [wall,click,'checkout_redirect','purchase_confirmed','pro_funnel_daily']) {
    assert.equal((await api(request({name,path:'/batch/'},{},'/api/_site/events'),{})).status,400)
  }
  assert.equal((await api(request(buy),{})).status,503)
})

test('first-party collector accepts checkout_start from sign-in page but rejects client checkout_started', async () => {
  const rows = []
  const DB = {prepare: () => ({bind: (...values) => ({run: () => rows.push(values)})})}
  for (const name of ['checkout_start', 'checkout_started']) {
    const req = new Request('https://example.test/api/_site/events', {method:'POST', body:JSON.stringify({
      name, path:'/api/pay/account', props:{offer_id:'pro', plan_id:'pro', provider:'waffo', moment:'page', probe:1}
    })})
    assert.equal((await api(req, {DB})).status, name === 'checkout_started' ? 400 : 200)
  }
  assert.deepEqual(rows.map(row => row[1]), ['checkout_start'])
})

// Exercise the standalone account document without Google, a live order or a real redirect.
async function submit(privacy={}, blockAnalytics=false) {
  const html = render({site:'example.test', landing:'/batch/', prices:{pro:499}, client:'local', nonce:'test', route:'account', challengeHash:'test', sku:'pro'})
  const script = html.match(/<script nonce="test">([\s\S]+?)<\/script>/)[1]
  const elements = {}, events = [], orders = []
  const plan = {account:{label:'private', confirmation:'private'}, products:['pro'], grants:[]}
  const fetch = async (url, options) => {
    if (url === '/api/_site/events') {
      if (blockAnalytics) throw Error('offline')
      events.push(options)
    }
    if (url === '/api/pay/checkout') orders.push(JSON.parse(options.body))
    return Response.json(url === '/api/pay/plan' ? plan : {})
  }
  runInNewContext(script, {window:{}, document:{getElementById:id=>elements[id]??={}}, navigator:{webdriver:true,...privacy},
    fetch, URL, AbortSignal, sessionStorage:{removeItem(){}}})
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(events.length, 0)
  await elements.pay.onclick()
  assert.deepEqual(orders, [{sku:'pro', confirmation:'private'}])
  return events
}

test('only the final Waffo attempt reports checkout_start, without account or order data', async () => {
  const events = await submit()
  assert.equal(events.length, 1)
  assert.equal(events[0].credentials, 'omit')
  assert.equal(events[0].referrerPolicy, 'no-referrer')
  assert.deepEqual(JSON.parse(events[0].body), {name:'checkout_start', path:'/api/pay/account',
    props:{offer_id:'pro', plan_id:'pro', provider:'waffo', moment:'page', probe:1}})
})

test('DNT, GPC and blocked measurement never interrupt checkout', async () => {
  for (const privacy of [{doNotTrack:'1'}, {doNotTrack:'yes'}, {globalPrivacyControl:true}]) assert.deepEqual(await submit(privacy), [])
  assert.deepEqual(await submit({}, true), [])
})
