import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {generateKeyPair,SignJWT} from 'jose'
import {payment} from './payment.mjs'
import {verify,client} from './account.mjs'
import {site,prices} from './catalog.mjs'

test('Google signature, audience, issuer, expiry, challenge and stable subject',async()=>{
 const {publicKey,privateKey}=await generateKeyPair('RS256')
 async function check(extra={}){
   const iat=Math.floor(Date.now()/1000)
   const jwt=await new SignJWT({sub:'123',iat,exp:iat+300,iss:'https://accounts.google.com',aud:client,nonce:'one',...extra})
    .setProtectedHeader({alg:'RS256'}).sign(privateKey)
   return verify(jwt,'one',publicKey)
 }
 const a=await check()
 assert.equal(a.owner,(await check({email:'other@example.org'})).owner)
 assert.notEqual(a.owner,(await check({sub:'456'})).owner)
 for(const bad of [{aud:'other'},{iss:'other'},{exp:1},{nonce:'other'},{azp:'other'}])await assert.rejects(check(bad))
})
test('guest, checkout gate, order isolation, cross-device recovery, refunds and logout',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 const db={prepare(q){const s=sql.prepare(q);return {bind(...a){return {first:()=>s.get(...a),all:()=>({results:s.all(...a)}),run:()=>({meta:s.run(...a)})}}}}}
 const origin='https://'+site,sku=Object.keys(prices)[0],scope=site+'|prod|store'
 const env={DB:db,WAFFO_PRIVATE_KEY:'test',WAFFO_CHECKOUT:JSON.stringify({origin,mode:'prod',store:'store',merchant:'m',webhookVerified:true,open:true,products:{[sku]:'PROD_example'}})}
 const request=(route,cookie='',body,from=origin)=>payment(new Request(origin+'/api/pay/'+route,{headers:{origin:from,cookie,'Content-Type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body)}),env)
 const plan=async c=>(await request('plan',c)).json()
 const guest=await plan()
 assert.equal(guest.ready,true)
 assert.equal(guest.account,null)
 const page=await request('account?sku='+sku)
 assert.equal(page.status,200)
 assert.match(await page.text(),/google.accounts.id.initialize/)
 assert.equal((await request('checkout','',{sku})).status,401)
 assert.equal((await request('login',page.headers.get('set-cookie').split(';')[0],{credential:'invalid'})).status,401)
 assert.equal((await request('login','',{},'https://example.net')).status,403)
 const session=(char,owner,age=3600000)=>{
   const token=char.repeat(64)
   sql.prepare('INSERT INTO purchase_sessions VALUES(?,?,?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),owner,'masked',char,Date.now()+age,char)
   return '__Host-purchase='+token
 }
 const a=session('a','user1'),b=session('b','user1'),c=session('c','user2'),expired=session('d','user1',-1)
 assert.equal((await request('checkout',a,{sku,confirmation:'c'})).status,409)
 assert.equal((await request('checkout',expired,{sku})).status,401)
 assert.equal(sql.prepare('SELECT count(*) AS n FROM waffo_intents').get().n,0)
 sql.prepare('INSERT INTO waffo_intents VALUES(?,?,?,?,?,?,?,?)').run('ref',scope,'user1',sku,'p',100,1,null)
 const entry=kind=>sql.prepare('INSERT INTO waffo_entries VALUES(?,?,?,?,?,?,?)').run(scope,kind,'ev','ref','p',1,Date.now()+500000)
 assert.equal((await plan(a)).active,false)
 entry('order.completed')
 for(const who of [a,b])assert.equal((await plan(who)).active,true)
 for(const who of [c,expired,''])assert.equal((await plan(who)).active,false)
 assert.equal((await request('logout',a,{})).status,200)
 assert.equal((await plan(a)).account,null)
 assert.equal((await plan(b)).active,true)
 entry('refund.succeeded')
 assert.equal((await plan(b)).active,false)
})
