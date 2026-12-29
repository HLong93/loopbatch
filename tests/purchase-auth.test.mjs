import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import worker from '../worker.mjs'
import { site } from '../billing/catalog.mjs'

const origin='https://'+site
const firstParty={origin,'x-requested-with':'fetch'}
function setup(){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('../billing/schema.sql',import.meta.url),'utf8'))
  const DB={prepare(q){
    const s=sql.prepare(q)
    return {first:()=>s.get(),bind:(...a)=>({first:()=>s.get(...a),all:()=>({results:s.all(...a)}),run:()=>({meta:s.run(...a)})})}
  }}
  const config={origin,mode:'prod',merchant:'test-merchant',store:'store',products:{pro:'PROD_test'},webhookVerified:true,open:true}
  const env={SHIPSITE_ENVIRONMENT:'production',NEXT_PUBLIC_SITE_URL:origin,DB,WAFFO_CHECKOUT:JSON.stringify(config),WAFFO_PRIVATE_KEY:'fixture'}
  function call(route,init={},extra={},host=origin){
    return worker.fetch(new Request(host+'/api/'+route,init),{...env,...extra},{})
  }
  return {sql,call,config}
}

test('Direct sign-in matches the production account page and preserves bridge and preview isolation',async()=>{
  const {call,config,sql}=setup()
  const ready=await call('auth/config')
  assert.deepEqual(await ready.json(),{sign_in_ready:true,unified_broker:false})
  assert.match(ready.headers.get('cache-control'),/no-store/)
  assert.equal((await (await call('_shipsite/unified-status')).json()).bridge_bound,false)
  for(const extra of [{SHIPSITE_ENVIRONMENT:'preview'},{DB:null},{WAFFO_CHECKOUT:'bad'},{WAFFO_CHECKOUT:JSON.stringify({...config,mode:'test'})}]){
    assert.equal((await (await call('auth/config',{},extra)).json()).sign_in_ready,false)
    assert.equal((await call('auth/google/start',{},extra)).status,503)
  }
  assert.equal((await (await call('auth/config',{},{},'https://preview.example.org')).json()).sign_in_ready,false)
  const broker={SHIPSITE_SIGN_IN_BROKER:'https://broker.example.org/start',SHIPSITE_SIGN_IN_BROKER_KEY:'a'.repeat(36)}
  assert.equal((await (await call('auth/config',{},broker)).json()).unified_broker,true)
  for(const path of ['/pricing/','/batch/','/','//example.org','https://example.org','/api/pay/checkout','/"><script>']){
    const res=await call('auth/google/start?returnTo='+encodeURIComponent(path))
    assert.equal(res.status,302)
    const account=new URL(res.headers.get('location'))
    assert.equal(account.origin+account.pathname,origin+'/api/pay/account')
    const expected=['/pricing/','/batch/','/'].includes(path)?path:'/batch/'
    assert.equal(account.searchParams.get('returnTo'),expected)
    const page=await call(account.pathname.slice(5)+account.search)
    assert.equal(page.status,200)
    assert.match(page.headers.get('content-security-policy'),/accounts\.google\.com/)
    const html=await page.text()
    assert.ok(html.includes('href="'+expected+'">Return to site'))
    assert.match(html,/google\.accounts\.id\.initialize/)
  }
  sql.exec('DROP TABLE purchase_sessions')
  assert.equal((await (await call('auth/config')).json()).sign_in_ready,false)
  assert.equal((await call('auth/google/start')).status,503)
})

test('Use the current purchase identity and one-time Pro grant, with no checkout fields or other user data',async()=>{
  const {sql,call}=setup()
  assert.equal((await call('auth/me')).status,401)
  const session=(letter,owner,ttl)=>{
    const token=letter.repeat(64)
    sql.prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),owner,'M***@example.org','private-'+letter,Date.now()+ttl,letter)
    return {cookie:'__Host-purchase='+token}
  }
  const a=session('a','owner1',60000),b=session('b','owner2',60000),expired=session('e','owner1',-50)
  assert.equal((await call('auth/me',{headers:expired})).status,401)
  const me=async headers=>(await call('auth/me',{headers})).json()
  const scope=site+'|prod|store'
  sql.prepare('INSERT INTO waffo_intents VALUES(?,?,?,?,?,?,?,?)').run('ref',scope,'owner1','pro','p',499,1,null)
  const entry=kind=>sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,kind,'ev','ref','p',1,Date.now()+60000)
  assert.equal((await me(a)).plan,'free')
  entry('order.completed')
  assert.deepEqual(await me(a),{signedIn:true,user:{name:'M***@example.org'},plan:'pro',subscription:false})
  assert.equal((await me(b)).plan,'free')
  entry('refund.succeeded')
  assert.equal((await me(a)).plan,'free')
  assert.equal((await call('auth/logout',{headers:a})).status,405)
  for(const h of [a,{...a,origin},{...a,...firstParty,origin:'https://example.net'}]){
    assert.equal((await call('auth/logout',{method:'POST',headers:h})).status,403)
  }
  assert.equal((await me(a)).signedIn,true)
  const out=await call('auth/logout',{method:'POST',headers:{...a,...firstParty}})
  assert.equal(out.status,200)
  assert.match(out.headers.get('set-cookie'),/Max-Age=0/)
  assert.equal((await call('auth/me',{headers:a})).status,401)
  assert.equal((await (await call('pay/plan',{headers:a})).json()).account,null)
  assert.equal((await me(b)).signedIn,true)
})
