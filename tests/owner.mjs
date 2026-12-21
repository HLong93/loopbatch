// node --experimental-strip-types tests/owner.mjs
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {unzipSync} from 'fflate'
import {api} from '../backend/api.mjs'
import {approval,settled} from '../backend/preview.mjs'
import {archive,checkPack} from '../lib/pro-pack.ts'
const db=new DatabaseSync(':memory:')
const DB={prepare(q){const s=db.prepare(q);return {run:()=>s.run(),bind:(...args)=>({run:()=>s.run(...args),first:()=>s.get(...args)})}}}
const env={DB,SHIPSITE_ENVIRONMENT:'preview',SHIPSITE_PROJECT_ID:'test',PAYMENT_TEST_CLIENT_ID:'offline',PAYMENT_TEST_CLIENT_SECRET:'offline'}
const host='https://loopbatch-preview.qq1411919280.workers.dev'
let calls=0
globalThis.fetch=async()=>{calls++;throw Error('offline')}
async function post(action,status,data={},cookie='',vars={},origin=host,source=origin){
 const body=JSON.stringify(data)
 const r=await api(new Request(origin+'/api/preview/'+action,{method:'POST',headers:{origin:source,cookie,'content-length':String(body.length),'content-type':'application/json','x-loopbatch':'owner'},body}),{...env,...vars})
 assert.equal(r.status,status,action);assert.match(r.headers.get('cache-control'),/no-store/);return r.json()
}
for(const a of ['unlock','status','create','capture','cancel','export']){
 await post(a,404,{},'',{SHIPSITE_ENVIRONMENT:'production'})
 await post(a,404,{},'',{},'https://example.org')
 await post(a,403,{},'',{},host,'https://example.org')
 await post(a,503,{},'',{PAYMENT_TEST_CLIENT_ID:''})
}
assert.equal(db.prepare('select count(*) n from sqlite_master').get().n,0)
for(const a of ['unlock','status','create','capture','cancel','export'])await post(a,401,{code:'invalid',qa:true})
const raw=crypto.randomUUID(),cookie='__Host-loopbatch='+raw
const sid=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))).toString('hex')
const state=crypto.randomUUID(),token='TEST123456',tag='test:preview:pro:once:USD4.99:'+state
const params={state,token}
db.prepare('INSERT INTO lb_test_sessions(sid,expires,phase,oid,nonce,tag) VALUES(?,?,?,?,?,?)').run(sid,Date.now()+60000,'pending',token,state,tag)
assert.equal((await post('export',200,{qa:true},cookie)).paid,false)
await post('export',403,{},cookie)
await post('capture',401,params,'__Host-loopbatch='+crypto.randomUUID())
await post('capture',409,{state,token:'OTHER'},cookie)
await post('capture',409,{state:'fake',token},cookie)
await post('cancel',200,params,cookie)
await post('cancel',409,params,cookie)
await post('capture',409,params,cookie)
assert.equal(calls,0)
const amount={currency_code:'USD',value:'4.99'}
for(const wrong of [{...amount,value:'0.01'},{...amount,currency_code:'EUR'}]){
 const unit={custom_id:tag,amount,payments:{captures:[{id:'invalid',status:'COMPLETED',amount:wrong}]}}
 assert.equal(settled({id:token,intent:'CAPTURE',status:'COMPLETED',purchase_units:[unit]},{oid:token,tag}),false)
}
assert.equal(approval({id:token,links:[{rel:'approve',href:'https://www.sandbox.paypal.com.example.org/?token='+token}]}),null)
const audio=readFileSync('public/Funkorama.wav')
const file=new File([audio],'=B2,"é".wav')
checkPack(Array(50).fill(file));assert.throws(()=>checkPack(Array(51).fill(file)))
assert.throws(()=>checkPack(Array(9).fill({name:'a.wav',size:8000000})))
const zip=await archive(Array(4).fill({file,bpm:'120',ready:true}),'../{name}:{bpm}')
const files=unzipSync(new Uint8Array(await zip.arrayBuffer()))
assert.equal(Object.keys(files).length,5)
for(const [name,bytes] of Object.entries(files)){
 if(name==='mapping.csv')assert.match(new TextDecoder().decode(bytes),/"'=B2,""é"".wav",.*120/)
 else {assert.doesNotMatch(name,/[/:]/);assert.ok(audio.equals(bytes))}
}
console.log('Isolation, gate, cancellation, replay, amount, caps, ZIP and CSV passed')
