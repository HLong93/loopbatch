import {purchaseAuth} from './purchase-auth.mjs'
import {proFunnel} from './pro-funnel.mjs'
import {previewApi} from "./preview.mjs"
import {PRICING_MICROSCOPE_EVENTS,isProbeRequest,sanitizeMicroscopeEvent} from './siteEvents.mjs'
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})
const error=(error,status=400)=>json({error},status)
const VERSION_ID_RE=/^ver_[a-zA-Z0-9_.-]{1,124}$/
const denied=v=>/^(1|yes)$/i.test(v||'')
function fallbackVersionId(env){
 const explicit=typeof env?.SHIPSITE_VERSION_ID==='string'?env.SHIPSITE_VERSION_ID.trim():''
 if(VERSION_ID_RE.test(explicit)&&explicit.length<=120)return explicit
 const cfId=typeof env?.CF_VERSION_METADATA?.id==='string'?env.CF_VERSION_METADATA.id.replace(/[^a-zA-Z0-9]/g,'').slice(0,12):''
 if(cfId){const derived=`ver_${cfId}`;if(VERSION_ID_RE.test(derived))return derived}
 return undefined
}
const rates=new Map()
function over(key,limit,ms){const now=Date.now(),times=(rates.get(key)||[]).filter(t=>t>now-ms);if(times.length>=limit)return true; times.push(now);if(rates.size>5000)rates.delete(rates.keys().next().value);rates.set(key,times);return false}
async function digest(text){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('')}
export async function api(req,env){
 const {pathname:p,origin}=new URL(req.url),h=req.headers,db=env.DB
 if(p==='/_funnel')return proFunnel(req,env,over)
 if(p.startsWith("/api/preview/"))return previewApi(req,env)
 if(req.method==='POST'&&h.get('origin')&&h.get('origin')!==origin)return error('invalid_origin',403)
 if(p.startsWith('/api/auth/'))return purchaseAuth(req,env)
 if(p==='/api/pay/status')return json({ready:false,keysBound:false,mode:'setup',project:env.SHIPSITE_PROJECT_ID,products:[]})
 if(p==='/api/pay/plan')return json({plan:'free',active:false,plans:{free:{files:1},pro:{files:50}}})
 if(p==='/api/pay/webhook')return error('invalid_signature',400)
 if(['/api/pay/return','/api/pay/portal','/api/pay/checkout'].includes(p))return error('sales_paused',403)
 const isEventsPath=p==='/api/_site/events'||p==='/api/events'
 if(req.method!=='POST'||(!isEventsPath&&p!=='/api/_site/contact'))return error('not_found',404)
 const ip=h.get('cf-connecting-ip')||'local',raw=await req.text();if(raw.length>20000)return error('payload_too_large',413)
 let b;try{b=JSON.parse(raw)}catch{return error('invalid_input')}
 if(!b||typeof b!=='object')return error('invalid_input')
 if(p==='/api/_site/contact'){
 if(h.get('origin')!==origin)return error('invalid_origin',403)
 const clean=k=>typeof b[k]==='string'?b[k].trim():''
 const email=clean('email'),message=clean('message'),name=clean('name'),subject=clean('subject')
 if(!/^\S+@[^@\s]+\.\S+$/.test(email)||email.length>254||!message||message.length>4000||name.length>100||subject.length>160)return error('invalid_input')
 const key=await digest(JSON.stringify([ip,email.toLowerCase(),message.replace(/\s+/g,' ')])),now=Date.now()
 if(await db.prepare('SELECT id FROM shipsite_contact_messages WHERE dedupe_hash=? AND created_at>?').bind(key,now-300000).first())return json({ok:true},201)
 if(over('short'+ip,5,600000)||over('day'+ip,20,86400000))return error('rate_limited',429)
 await db.prepare('INSERT INTO shipsite_contact_messages(id,name,email,subject,message,dedupe_hash,created_at,path,payload) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM shipsite_contact_messages WHERE dedupe_hash=? AND created_at>?)').bind('msg_'+crypto.randomUUID().replaceAll('-','').slice(0,16),name,email,subject,message,key,now,'/contact/',JSON.stringify({name,email,message}),key,now-300000).run()
 return json({ok:true},201)
 }
 if(over('events'+(h.get('x-shipsite-qa-visit')||ip),180,60000))return error('rate_limited',429)
 const {name,path}=b
 if(typeof name!=='string'||typeof path!=='string'||!/^\/[a-z0-9/-]*$/.test(path))return error('invalid_input')
 if(PRICING_MICROSCOPE_EVENTS.has(name)){
  const sanitized=sanitizeMicroscopeEvent(name,path,b.props,h,env,fallbackVersionId,VERSION_ID_RE)
  if(!sanitized.ok)return error(sanitized.error,400)
  if(denied(h.get('dnt'))||denied(h.get('sec-gpc')))return json({ok:true})
  await db.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind('evt_'+crypto.randomUUID().replaceAll('-','').slice(0,16),name,path,JSON.stringify(sanitized.props),new Date().toISOString(),'').run()
  return json({ok:true})
 }
 if(!/^[a-z][a-z0-9_]{1,39}$/.test(name)||['purchase','checkout_start','checkout_started','checkout_completed','refund','first_paid_use','checkout_redirect','purchase_confirmed','pro_funnel_daily','paywall_impression','paywall_cta_click','buy_cta_click','nav_pricing_click'].includes(name))return error('invalid_input')
 if(denied(h.get('dnt'))||denied(h.get('sec-gpc')))return json({ok:true})
 const props={};for(const [key,val] of Object.entries(b.props||{}))if(/^(ref|plan_id|offer_id|order_id|provider|sample|demo|attempt_id|site_version_id|probe|retry|operation|capability|tool|reason|error|source|surface|plan|where|moment|offer|variant|experiment|utm_source|utm_medium|utm_campaign|utm_content|format|duration|product|route|state|code)$/.test(key)&&['number','boolean','string'].includes(typeof val)&&String(val).length<=120&&!String(val).includes('@'))props[key]=val
 if(typeof props.site_version_id!=='string'||!VERSION_ID_RE.test(props.site_version_id)){
  delete props.site_version_id
  const fallback=fallbackVersionId(env)
  if(fallback)props.site_version_id=fallback
 }
 if(!['wait','limit','result','export','return','page'].includes(props.moment))delete props.moment
 if(name==="page_view"&&b.props?.entrance===true)props.entrance=true
 if(isProbeRequest(h,props,env))props.probe=1
 await db.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind('evt_'+crypto.randomUUID().replaceAll('-','').slice(0,16),name,path,JSON.stringify(props),new Date().toISOString(),'').run()
 return json({ok:true})
}

export async function recordServerEvent(db,name,path,props){
 try {
  if(!db?.prepare)return
  // Deterministic primary key makes simultaneous exports idempotent.
  const id=`evt_sandbox_${name}_${props.order_id}`
  await db.prepare('INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,?,?,?,?,?)').bind(id,name,path,JSON.stringify(props),new Date().toISOString(),'').run()
 }catch{/* Measurement must never interrupt checkout or export. */}
}
