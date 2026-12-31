import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {recordCheckoutStarted, syncOrderEvents} from './order-events.mjs'
import {payment} from './payment.mjs'
import {site} from './catalog.mjs'

const events='CREATE TABLE shipsite_events(id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL, occurred_at TEXT NOT NULL, sid TEXT NOT NULL)'
const live='example.com|prod|STO_001'
const sandbox='example.com|test|STO_001'
const now=Date.parse('2026-12-28T08:32:24.123Z')
function fixture(ready=true) {
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  if(ready) sql.exec(events)
  const db={prepare(s){
    const stmt=sql.prepare(s)
    return {bind:(...args)=>({run:()=>({meta:stmt.run(...args)})})}
  }}
  function add(n,scope=live,kind='order.completed') {
    const ref='ref-'+n
    sql.prepare("INSERT OR IGNORE INTO waffo_intents VALUES(?,?,'private-browser','pro','product',499,?,?)").run(ref,scope,now,'ORD_'+n)
    if (kind) sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,kind,'event-'+n,ref,'PAY_'+n,now,now+200)
    return ref
  }
  const all=()=>sql.prepare('SELECT * FROM shipsite_events').all()
  return {sql,db,add,all}
}
test('ledger and event deliveries remain independent, including on a retry after a reporting outage',async()=>{
  const {sql,db,add,all}=fixture(false)
  const ref=add(1)
  assert.equal(await syncOrderEvents(db,live,'prod',ref),false)
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM waffo_entries').get().n,1)
  sql.exec(events)
  assert.equal(await syncOrderEvents(db,live,'prod'),true)
  await syncOrderEvents(db,live,'prod',ref)
  assert.equal(all().length,1)
  const [e]=all()
  assert.equal(e.name,'purchase')
  assert.equal(e.occurred_at,new Date(now).toISOString())
  assert.equal(e.sid,'')
  assert.ok(!JSON.stringify(e).includes('private-browser'))
  assert.deepEqual(JSON.parse(e.props),{provider:'waffo',mode:'prod',plan_id:'pro',offer_id:'pro',order_id:'ORD_1',payment_id:'PAY_1'})
  sql.close()
})
test('only the correct scope can publish events, tests stay marked and unconfirmed orders never count',async()=>{
  const {sql,db,add,all}=fixture()
  add(1,sandbox)
  add(2,live,null)
  add(3,live,'checkout.completed')
  add(4,'another.com|prod|STO_002')
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,0)
  await syncOrderEvents(db,sandbox,'test','ref-1')
  assert.equal(all().length,1)
  assert.equal(JSON.parse(all()[0].props).probe,1)
  assert.equal(JSON.parse(all()[0].props).mode,'test')
  sql.close()
})
test('refund before a purchase, repeated notifications and periodic repair do not duplicate milestones',async()=>{
  const {sql,db,add,all}=fixture()
  const ref=add(1,live,'refund.succeeded')
  await syncOrderEvents(db,live,'prod',ref)
  add(1)
  await Promise.all([1,2,3].map(()=>syncOrderEvents(db,live,'prod',ref)))
  await syncOrderEvents(db,live,'prod')
  assert.deepEqual(all().map(e=>e.name).sort(),['purchase','refund'])
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM waffo_entries').get().n,2)
  sql.close()
})
test('bounded repair catches up without reprocessing the first page',async()=>{
  const {sql,db,add,all}=fixture()
  for(let i=0;i<36;i++)add(i)
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,25)
  await syncOrderEvents(db,live,'prod')
  assert.equal(all().length,36)
  sql.close()
})

test('recordCheckoutStarted is idempotent, contains no PII, marks non-prod as probe, and fails open on DB error',async()=>{
  const {sql,db,all}=fixture()
  const ref='12345678-1234-4234-8234-123456789abc'
  assert.equal(await recordCheckoutStarted(db,{ref,sku:'pro',mode:'prod',versionId:'ver_lb_test123',probe:false}),true)
  assert.equal(await recordCheckoutStarted(db,{ref,sku:'pro',mode:'prod',versionId:'ver_lb_test123',probe:false}),true)
  assert.equal(all().length,1)
  const [row]=all()
  assert.equal(row.id,'evt_waffo_checkout_started_12345678123442348234123456789abc')
  assert.equal(row.name,'checkout_started')
  assert.equal(row.path,'/api/pay/checkout')
  assert.equal(row.sid,'')
  assert.deepEqual(JSON.parse(row.props),{
    provider:'waffo',mode:'prod',plan_id:'pro',offer_id:'pro',order_id:ref,
    surface:'account_checkout',moment:'page',variant:'lb_pro_anchor_v1',site_version_id:'ver_lb_test123'
  })

  const refTest='abcdef12-1234-4234-8234-123456789def'
  assert.equal(await recordCheckoutStarted(db,{ref:refTest,sku:'pro',mode:'test',probe:false}),true)
  const testRow=all().find(r=>r.id.endsWith('abcdef12123442348234123456789def'))
  assert.equal(JSON.parse(testRow.props).probe,1)
  sql.close()

  const broken=fixture(false)
  assert.equal(await recordCheckoutStarted(broken.db,{ref,sku:'pro',mode:'prod'}),false)
  broken.sql.close()
})

test('POST /api/pay/checkout writes server checkout_started only after verified Waffo session creation and honors DNT/GPC',async()=>{
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  sql.exec(events)
  const DB={prepare(q){
    const s=sql.prepare(q)
    return {first:()=>s.get(),bind:(...a)=>({first:()=>s.get(...a),all:()=>({results:s.all(...a)}),run:()=>({meta:s.run(...a)})})}
  }}
  const origin='https://'+site
  const config={origin,mode:'prod',merchant:'test-merchant',store:'store',products:{pro:'PROD_test'},webhookVerified:true,open:true}
  const env={SHIPSITE_ENVIRONMENT:'production',SHIPSITE_VERSION_ID:'ver_lb_hlo680',NEXT_PUBLIC_SITE_URL:origin,DB,WAFFO_CHECKOUT:JSON.stringify(config),WAFFO_PRIVATE_KEY:'fixture'}
  const token='a'.repeat(64)
  sql.prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(
    createHash('sha256').update(token).digest('hex'),'owner-secret','M***@example.org','conf-1',Date.now()+60000,'chal-1'
  )
  const postCheckout=(extraHeaders={},deps={})=>payment(new Request(origin+'/api/pay/checkout',{
    method:'POST',
    headers:{origin,'content-type':'application/json',cookie:'__Host-purchase='+token,...extraHeaders},
    body:JSON.stringify({sku:'pro',confirmation:'conf-1'}),
  }),env,deps)

  // 1. Waffo failure -> 503, zero checkout_started rows
  const errRes=await postCheckout({},{createSession:async()=>{throw Error('waffo_down')}})
  assert.equal(errRes.status,503)
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name='checkout_started'").get().n,0)

  // 2. Invalid redirect domain -> 502, zero checkout_started rows
  const badRes=await postCheckout({},{createSession:async()=>({checkoutUrl:'https://evil.example.org/pay'})})
  assert.equal(badRes.status,502)
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name='checkout_started'").get().n,0)

  // 3. DNT / GPC -> checkout still succeeds (200), zero checkout_started rows written
  for (const privacy of [{dnt:'1'},{'sec-gpc':'1'}]) {
    const okDnt=await postCheckout(privacy,{createSession:async()=>({checkoutUrl:'https://checkout.waffo.ai/session/dnt'})})
    assert.equal(okDnt.status,200)
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name='checkout_started'").get().n,0)

  // 4. Verified Waffo session creation -> 200 and exactly 1 server checkout_started row with no PII
  const okRes=await postCheckout({},{createSession:async()=>({checkoutUrl:'https://checkout.waffo.ai/session/ok'})})
  assert.equal(okRes.status,200)
  const body=await okRes.json()
  assert.equal(body.redirect,'https://checkout.waffo.ai/session/ok')
  const rows=sql.prepare("SELECT * FROM shipsite_events WHERE name='checkout_started'").all()
  assert.equal(rows.length,1)
  const props=JSON.parse(rows[0].props)
  assert.deepEqual(props,{
    provider:'waffo',mode:'prod',plan_id:'pro',offer_id:'pro',order_id:body.ref,
    surface:'account_checkout',moment:'page',variant:'lb_pro_anchor_v1',site_version_id:'ver_lb_hlo680'
  })
  assert.ok(!JSON.stringify(rows[0]).includes('owner-secret'))
  assert.ok(!JSON.stringify(rows[0]).includes('M***@example.org'))
  assert.ok(!JSON.stringify(rows[0]).includes('checkout.waffo.ai'))

  // 5. Probe header marks probe:1 without blocking checkout
  const probeRes=await postCheckout({'x-shipsite-probe':'1'},{createSession:async()=>({checkoutUrl:'https://checkout.waffo.ai/session/probe'})})
  assert.equal(probeRes.status,200)
  const probeRow=sql.prepare("SELECT * FROM shipsite_events WHERE name='checkout_started' ORDER BY rowid DESC LIMIT 1").get()
  assert.equal(JSON.parse(probeRow.props).probe,1)
  sql.close()
})
