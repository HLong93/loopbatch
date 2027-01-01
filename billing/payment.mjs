import {validTarget} from './checkout-target.mjs'
import {account,identity} from './account.mjs'
import { Buffer } from 'node:buffer'
import {WaffoPancake, verifyWebhook} from '@waffo/pancake-ts'
import {site, prices, landing} from './catalog.mjs'
import {recordCheckoutStarted, syncOrderEvents} from './order-events.mjs'

const VERSION_ID_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/
const optOut = value => /^(1|yes)$/i.test(value || '')
function resolveVersionId(env) {
  const explicit = typeof env?.SHIPSITE_VERSION_ID === 'string' ? env.SHIPSITE_VERSION_ID.trim() : ''
  if (VERSION_ID_RE.test(explicit) && explicit.length <= 120) return explicit
  const cfId = typeof env?.CF_VERSION_METADATA?.id === 'string' ? env.CF_VERSION_METADATA.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) : ''
  if (cfId) {
    const derived = `ver_${cfId}`
    if (VERSION_ID_RE.test(derived)) return derived
  }
  return undefined
}

const reply = (value, status=200, headers={}) => Response.json(value,{status,
  headers:{'cache-control':'private, no-store','x-robots-tag':'noindex',...headers}})
const error = (reason,status=400) => reply({error:reason},status)
const cents = x => /^\d{1,7}(\.\d{1,2})?$/.test(String(x)) ? Math.round(Number(x)*100) : -1
const digest = async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex')
const orders = "SELECT i.ref,i.sku,MAX(e.expires) AS until_ms,(SELECT COUNT(*) FROM waffo_uses u WHERE u.ref=i.ref) AS used FROM waffo_intents i JOIN waffo_entries e ON i.ref=e.ref AND i.scope=e.scope WHERE i.scope=? AND i.owner=? AND e.kind='order.completed' AND e.expires>? AND NOT EXISTS(SELECT 1 FROM waffo_entries r WHERE r.ref=i.ref AND r.kind='refund.succeeded') GROUP BY i.ref"

async function handleNotice(req,db,scope,config){
  const raw=await req.text()
  if(raw.length>65536) return error('too_large',413)
  let e
  try {
    e=verifyWebhook(raw,req.headers.get('X-Waffo-Signature'),{environment:config.mode})
  }catch{return error('invalid_signature',401)}
  if(e.mode!==config.mode || e.storeId!==config.store) return error('wrong_store',403)
  const d=e.data, refund=e.eventType==='refund.succeeded'
  if(!refund && e.eventType!=='order.completed')return reply({ignored:true})
  if(!d?.orderMerchantExternalId || !d.orderId || !d.paymentId || !e.eventId) return error('missing_order')
  const order=await db.prepare('SELECT * FROM waffo_intents WHERE ref=? AND scope=?').bind(d.orderMerchantExternalId,scope).first()
  if(!order) return error('unmatched_order',409)
  if(order.provider_order && order.provider_order!==d.orderId) return error('order_mismatch',409)
  const date=Date.parse(e.timestamp)
  if(!Number.isFinite(date))return error('bad_time')
  if(refund){
    if(d.refundStatus!=='succeeded')return error('unconfirmed_refund')
  }else{
    if(d.orderStatus!=='completed'||d.paymentStatus!=='succeeded'||e.eventId!==d.paymentId||
       d.currency!=='USD'||(d.productMetadata?.sku!==order.sku && !(site==='audiobpmcalculator.com' && !d.productMetadata?.sku && d.productName==='LoopBatch Pro'))||
       (d.productMetadata?.site && d.productMetadata.site!==site)||d.orderMetadata?.product!==order.product||
       d.orderMetadata?.site!==site||d.orderMetadata?.sku!==order.sku||
       cents(d.listPrice?.subtotal??d.subtotal)!==order.cents||
       cents(d.chargedAmount)!==order.cents+cents(d.listPrice?.taxAmount??d.taxAmount??0)||
       cents(d.listPrice?.taxAmount??d.taxAmount??0)<0) return error('payment_mismatch',422)
  }
  const expires=order.sku==='weekend'?date+72*3600*1000:253402300799000
  // The durable event itself grants access. A refund arriving before the sale remains terminal.
  const results=await db.batch([
    db.prepare('UPDATE waffo_intents SET provider_order=? WHERE ref=? AND (provider_order IS NULL OR provider_order=?)').bind(d.orderId,order.ref,d.orderId),
    db.prepare('INSERT INTO waffo_entries SELECT scope,?,?,ref,?,?,? FROM waffo_intents WHERE ref=? AND provider_order=? ON CONFLICT(scope,kind,event) DO NOTHING').bind(e.eventType,e.eventId,d.paymentId,date,expires,order.ref,d.orderId)
  ])
  if(!results[0].meta.changes)return error('conflict',409)
  // Mirror the committed ledger. Notification retries are safe and can also repair a missing event.
  await syncOrderEvents(db,scope,config.mode,order.ref)
  return reply({received:true})
}

export function purchaseSetup(url,env){
  const db=env.DB, config=JSON.parse(env.WAFFO_CHECKOUT||'{}')
  const production=url.hostname===site
  const installed=db && url.protocol==='https:' && url.origin===config.origin &&
    (production ? config.mode==='prod':config.mode==='test') && config.store && config.merchant
  return {db,config,installed}
}

// CheckoutSessionResult (pancake-ts 0.30.0) specifies UTC expiry, not a fixed cashier route.
function validCheckoutSession({sessionId,expiresAt,checkoutVersion},target){
  if(!validTarget(target) || !/[^/]/.test(target.pathname))return false
  if(typeof sessionId!=='string' || !sessionId.trim())return false
  if(checkoutVersion!==undefined && !['v1','v2'].includes(checkoutVersion))return false
  if(typeof expiresAt!=='string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(expiresAt))return false
  const expiry=Date.parse(expiresAt)
  // Date.parse can normalize impossible calendar dates (e.g. February 30).
  return expiry>Date.now() && new Date(expiry).toISOString().slice(0,19)===expiresAt.slice(0,19)
}

export async function payment(req,env,deps={}){
 try{
  const url=new URL(req.url), route=url.pathname.replace(/\/+$/,'').split('/').pop()
  const {db,config,installed}=purchaseSetup(url,env)
  const scope=[site,config.mode,config.store].join('|')
  const catalog=Object.keys(prices).filter(k=>/^PROD_[A-Za-z0-9_-]+$/.test(config.products?.[k]||''))
  if(['account','privacy','login','logout'].includes(route)){
    if(!installed || url.pathname!=='/api/pay/'+route)return error('setup',503)
    return await account(req,db,route)
  }
  if(route==='webhook'){
    if(req.method!=='POST')return error('method',405)
    if(!installed)return error('setup',503)
    return await handleNotice(req,db,scope,config)
  }
  if(!['status','plan','checkout','use'].includes(route))return error('not_found',404)
  if(req.method!==(['status','plan'].includes(route)?'GET':'POST'))return error('method',405)
  if(req.method==='POST' && (req.headers.get('Origin')!==url.origin || !req.headers.get('content-type')?.startsWith('application/json')))return error('origin',403)
  const bound=!!(installed && env.WAFFO_PRIVATE_KEY)
  const enabled=bound && config.webhookVerified===true && config.open===true && catalog.length>0
  const sid=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-waffo=([0-9a-f]{64})(?:;|$)/)?.[1]
  const session=sid||crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
  const user=installed?await identity(req,db):null
  const owner=user?.owner||await digest(session)
  if(route==='checkout'&&!user)return error('sign_in_required',401)
  const grants=installed?(await db.prepare(orders).bind(scope,owner,Date.now()).all()).results:[]
  const active=[...new Set(grants.map(g=>g.sku))]
  const credits=grants.filter(g=>g.sku==='csv').reduce((sum,g)=>sum+5-g.used,0)
  if(req.method==='GET'){
    const products=enabled?catalog:[]
    if(route==='status' && installed)await syncOrderEvents(db,scope,config.mode)
    const receipt=req.headers.get('X-Checkout-Ref')
    let receiptStatus
    if(receipt && installed && /^[a-f0-9-]{36}$/.test(receipt)){
      const row=await db.prepare(`SELECT i.ref,
        EXISTS(SELECT 1 FROM waffo_entries e WHERE e.ref=i.ref AND e.kind='refund.succeeded') AS refunded,
        EXISTS(SELECT 1 FROM waffo_entries e WHERE e.ref=i.ref AND e.kind='order.completed') AS paid
        FROM waffo_intents i WHERE i.ref=? AND i.owner=? AND i.scope=?`).bind(receipt,owner,scope).first()
      receiptStatus=!row?'unknown':row.refunded?'refunded':
        grants.some(g=>g.ref===receipt)?'confirmed':row.paid?'expired':'pending'
    }
    return reply({account:user?{label:user.label,confirmation:user.confirmation}:null,receiptStatus,ready:enabled,keysBound:bound,mode:installed?config.mode:'setup',project:env.SHIPSITE_PROJECT_ID,
      provider:installed?'waffo':undefined,
      products,grants:active,credits,active:!!active.length,plan:active[0]||'free'})
  }
  if(!installed)return error('not_ready',503)
  let body
  try{body=await req.json()}catch{return error('invalid_json')}
  if(route==='use'){
    if(site!=='bulktechstack.com'||(!sid&&!user)||!/^[a-f0-9-]{36}$/.test(body?.action))return error('invalid_use')
    const prior=await db.prepare('SELECT 1 FROM waffo_uses u JOIN waffo_intents i ON i.ref=u.ref WHERE i.owner=? AND i.scope=? AND u.action=?').bind(owner,scope,body.action).first()
    if(prior)return reply({used:true})
    const result=await db.prepare("INSERT INTO waffo_uses SELECT ref,? FROM ("+orders+") WHERE sku='csv' AND used<5 LIMIT 1").bind(body.action,scope,owner,Date.now()).run()
    return result.meta.changes?reply({used:true}):error('no_credit',409)
  }
  if(!user||body?.confirmation!==user.confirmation)return error('account_changed',409)
  const sku=body?.sku
  if(!enabled || !catalog.includes(sku))return error('not_ready',503)
  if(active.includes(sku)&&sku!=='csv')return error('already_owned',409)
  const product=config.products[sku],ref=crypto.randomUUID()
  await db.prepare('INSERT INTO waffo_intents(ref,scope,owner,sku,product,cents,created) VALUES(?,?,?,?,?,?,?)').bind(ref,scope,owner,sku,product,prices[sku],Date.now()).run()
  const createParams={productId:product,currency:'USD',
    successUrl:url.origin+landing+'?waffo=return',allowPromotionCodes:false,
    orderMerchantExternalId:ref,metadata:{site,sku,product}}
  const response=typeof deps.createSession==='function'
    ? await deps.createSession(createParams,{merchantId:config.merchant,environment:config.mode})
    : await new WaffoPancake({merchantId:config.merchant,privateKey:env.WAFFO_PRIVATE_KEY,environment:config.mode}).checkout.createSession(createParams)
  if(typeof response?.checkoutUrl!=='string')return error('temporarily_unavailable',503)
  const target=new URL(response.checkoutUrl)
  if(!validCheckoutSession(response,target))return error('invalid_checkout',502)
  if(!optOut(req.headers.get('dnt')) && !optOut(req.headers.get('sec-gpc'))){
    await recordCheckoutStarted(db,{
      ref,
      sku,
      mode:config.mode,
      versionId:resolveVersionId(env),
      probe:config.mode!=='prod' || env.SHIPSITE_ENVIRONMENT!=='production' ||
        req.headers.has('x-shipsite-qa-visit') || req.headers.get('x-shipsite-probe')==='1',
    })
  }
  return reply({redirect:target.href,ref})
 }catch{return error('temporarily_unavailable',503)}
}
