import {recordServerEvent} from './api.mjs'
const previewHost = 'loopbatch-preview.qq1411919280.workers.dev'
const paypal = 'https://api-m.sandbox.paypal.com'
const cookie = '__Host-loopbatch'
const price = {currency_code:'USD',value:'4.99'}
const matches = a => a?.currency_code === price.currency_code && a.value === price.value
const random = () => crypto.randomUUID()
const uuid = s => typeof s==='string' && /^[a-f0-9-]{36}$/.test(s)
async function hash(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
function reply(body,status=200,headers={}){
 return Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',...headers}})
}
const fail=(status,error)=>reply({error},status)
async function provider(env){
 async function call(path,options){
  const response=await fetch(paypal+path,{...options,redirect:'manual',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('sandbox unavailable')
  return response.json()
 }
 const auth=btoa(`${env.PAYMENT_TEST_CLIENT_ID}:${env.PAYMENT_TEST_CLIENT_SECRET}`)
 const token=await call('/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+auth,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'})
 if(!token.access_token)throw Error('unavailable')
 return (path='',body,id)=>call('/v2/checkout/orders'+path,{
  method:body?'POST':'GET',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json',Prefer:'return=representation',...(id?{'PayPal-Request-Id':id}:{})},body:JSON.stringify(body)
 })
}
function bound(order,row){
 const units=order.purchase_units
 return order.id===row.oid && order.intent==='CAPTURE' && units?.length===1 && units[0].custom_id===row.tag && matches(units[0].amount)
}
export function settled(order,row){
 if(!bound(order,row)||order.status!=='COMPLETED')return false
 const payments=order.purchase_units[0].payments, captures=payments?.captures
 return captures?.length===1 && !payments.refunds?.length && !!captures[0].id && captures[0].status==='COMPLETED' && matches(captures[0].amount)
}
export function approval(order){
 const link=order.links?.find(l=>['approve','payer-action'].includes(l.rel))
 if(!link)return null
 const url=new URL(link.href)
 return url.protocol==='https:' && url.host==='www.sandbox.paypal.com' && !url.username && !url.password && url.searchParams.get('token')===order.id ? url.href : null
}
export async function previewApi(req,env){
 const url=new URL(req.url),h=req.headers,origin=url.origin
 if(env.SHIPSITE_ENVIRONMENT!=='preview'||url.protocol!=='https:'||url.host!==previewHost)return fail(404,'not_found')
 if(req.method!=='POST'||url.search||h.get('origin')!==origin||h.get('content-type')!=='application/json'||h.get('x-loopbatch')!=='owner'||(h.has('sec-fetch-site')&&h.get('sec-fetch-site')!=='same-origin'))return fail(403,'forbidden')
 if(!env.DB?.prepare||!env.SHIPSITE_PROJECT_ID||!env.PAYMENT_TEST_CLIENT_ID||!env.PAYMENT_TEST_CLIENT_SECRET)return fail(503,'unavailable')
 const action=url.pathname.slice('/api/preview/'.length)
 if(!['unlock','status','create','cancel','capture','export'].includes(action))return fail(404,'not_found')
 if(Number(h.get('content-length')||Infinity)>2048)return fail(413,'size')
 let input
 try{input=await req.json()}catch{return fail(400,'invalid')}
 if(!input||typeof input!=='object')return fail(400,'invalid')
 try{
  const db=env.DB, now=Date.now()
  const record=(name,order_id)=>recordServerEvent(db,name,url.pathname,{
   plan_id:'pro',offer_id:'pro',order_id,provider:'paypal',mode:'sandbox',probe:1
  })
  const sql=(q,...values)=>db.prepare(q).bind(...values)
  // DDL stays here, behind BOTH guards: shared migrations also run on production.
  await db.prepare('CREATE TABLE IF NOT EXISTS lb_test_limits (key TEXT PRIMARY KEY, until_ms INTEGER, hits INTEGER)').run()
  const minute=action==='unlock'?600000:60000, bucket=Math.floor(now/minute)
  const key=await hash([h.get('cf-connecting-ip'),bucket,action].join(':'))
  const limit=await sql('INSERT INTO lb_test_limits VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits',key,now+minute).first()
  if(limit.hits>(action==='unlock'?6:action==='create'?4:45))return fail(429,'slow_down')
  await db.prepare(`CREATE TABLE IF NOT EXISTS lb_test_sessions (
   sid TEXT PRIMARY KEY, recovery TEXT UNIQUE, expires INTEGER, phase TEXT, oid TEXT UNIQUE,
   nonce TEXT, tag TEXT, request_id TEXT, capture_id TEXT, lease INTEGER DEFAULT 0)`).run()
  await sql('DELETE FROM lb_test_limits WHERE until_ms<?',now).run()
  await sql('DELETE FROM lb_test_sessions WHERE expires<=?',now).run()
  const raw=h.get('cookie')?.match(/(?:^|; *)__Host-loopbatch=([a-f0-9-]{36})(?:;|$)/)?.[1]
  const sid=await hash(raw||'')
  const row=raw && await sql('SELECT * FROM lb_test_sessions WHERE sid=? AND expires>?',sid,now).first()
  const status=r=>({paid:r.phase==='paid',pending:r.phase==='pending'||r.phase==='capturing',expires:r.expires,...(['pending','capturing'].includes(r.phase)?{resume:{state:r.nonce,token:r.oid},canCancel:r.phase==='pending'}:{})})
  if(action==='unlock'){
   if(typeof input.code!=='string'||await hash(input.code.trim())!=='baeadd940d5338958d8980a144bbd486bc21cf3c3dadb708734b10580e5b7b20')return fail(401,'invalid_code')
   const secret=random(), next=await hash(secret), proof=random(), recovery=await hash(proof)
   // Recovery requires both the owner code and a separate per-tab random proof. Never trust an order ID as a credential.
   const old=row || (uuid(input.proof)&&await sql('SELECT * FROM lb_test_sessions WHERE recovery=? AND expires>?',await hash(input.proof),now).first())
   const session=old ? await sql('UPDATE lb_test_sessions SET sid=?,recovery=? WHERE sid=? AND expires>? RETURNING *',next,recovery,old.sid,now).first() : await sql("INSERT INTO lb_test_sessions(sid,recovery,expires,phase) VALUES(?,?,?,'free') RETURNING *",next,recovery,now+7200000).first()
   if(!session)return fail(409,'retry')
   return reply({...status(session),proof},200,{'Set-Cookie':`${cookie}=${secret}; Max-Age=${Math.ceil((session.expires-now)/1000)}; Path=/; HttpOnly; Secure; SameSite=Lax`})
  }
  if(!row)return fail(401,'locked')
  if(action==='status')return reply(status(row))
  if(action==='export'&&row.phase==='paid'&&!input.qa&&row.oid)await record('first_paid_use',row.oid)
  if(action==='export')return input.qa===true||row.phase==='paid'?reply(status(row)):fail(403,'not_paid')
  const conflict=()=>fail(409,'order_mismatch')
  if(action==='create'){
   if(row.phase!=='free'&&!(row.phase==='creating'&&row.lease<now))return conflict()
   const retry=row.phase==='creating'
   const nonce=retry?row.nonce:random(),tag=`${env.SHIPSITE_PROJECT_ID}:preview:pro:once:USD4.99:${nonce}`
   const locked=await sql(`UPDATE lb_test_sessions SET phase='creating',nonce=?,tag=?,request_id=?,capture_id=?,lease=? WHERE sid=? AND (phase='free' OR (phase='creating' AND lease<?)) RETURNING *`,nonce,tag,retry?row.request_id:random(),retry?row.capture_id:random(),now+45000,sid,now).first()
   if(!locked)return conflict()
   try{
    const call=await provider(env)
    const back=origin+'/batch/?state='+nonce+'&result='
    const order=await call('',{intent:'CAPTURE',purchase_units:[{custom_id:tag,amount:price}],payment_source:{paypal:{experience_context:{shipping_preference:'NO_SHIPPING',user_action:'PAY_NOW',return_url:back+'return',cancel_url:back+'cancel'}}}},locked.request_id)
    const link=approval(order)
    if(!link||!/^[A-Z0-9]{8,32}$/.test(order.id)||!['CREATED','PAYER_ACTION_REQUIRED'].includes(order.status))throw Error('invalid order')
    if(!await sql("UPDATE lb_test_sessions SET phase='pending',oid=?,lease=0 WHERE sid=? AND nonce=? AND phase='creating' RETURNING sid",order.id,sid,nonce).first())return conflict()
    await record('checkout_started',order.id)
    return reply({link})
   }catch{
    await sql("UPDATE lb_test_sessions SET lease=0 WHERE sid=? AND nonce=? AND phase='creating'",sid,nonce).run()
    return fail(502,'sandbox_error')
   }
  }
  if(!row.oid||!row.tag?.startsWith(env.SHIPSITE_PROJECT_ID+':preview:pro:once:USD4.99:')||input.token!==row.oid||input.state!==row.nonce)return conflict()
  if(action==='cancel'){
   const cancelled=await sql("UPDATE lb_test_sessions SET phase='free',oid=NULL,nonce=NULL WHERE sid=? AND oid=? AND phase='pending' RETURNING sid",sid,row.oid).first()
   return cancelled?reply({cancelled:true}):conflict()
  }
  const claim=await sql(`UPDATE lb_test_sessions SET lease=? WHERE sid=? AND oid=? AND phase IN ('pending','capturing') AND lease<? RETURNING *`,now+60000,sid,row.oid,now).first()
  if(!claim)return conflict()
  try{
   const call=await provider(env), path='/'+row.oid
   let order=await call(path)
   if(!bound(order,row))return conflict()
   if(order.status==='APPROVED'){
    if(!await sql("UPDATE lb_test_sessions SET phase='capturing' WHERE sid=? AND oid=? AND phase IN ('pending','capturing') AND expires>? RETURNING sid",sid,row.oid,Date.now()).first())return conflict()
    order=await call(path+'/capture',{},row.capture_id)
   }else if(claim.phase!=='capturing')return fail(409,'not_approved')
   if(!settled(order,row))return fail(409,'unverified')
   const granted=await sql("UPDATE lb_test_sessions SET phase='paid' WHERE sid=? AND oid=? AND phase='capturing' AND expires>? RETURNING *",sid,row.oid,Date.now()).first()
   if(granted)await record('purchase',row.oid)
   return granted?reply(status(granted)):conflict()
  }catch{return fail(502,'sandbox_error')}
  finally{await sql('UPDATE lb_test_sessions SET lease=0 WHERE sid=? AND oid=?',sid,row.oid).run()}
 }catch{return fail(503,'unavailable')}
}
