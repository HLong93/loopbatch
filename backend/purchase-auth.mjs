import { site } from '../billing/catalog.mjs'
import { accountReturn, client } from '../billing/account.mjs'
import { payment, purchaseSetup } from '../billing/payment.mjs'

const headers = { 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow' }
const reply = (body, status=200) => Response.json(body, {status,headers})

// worker.mjs gives a bound Shipsite broker priority. Without it, use the same
// verified Google identity and session as checkout. Never accept broker callbacks.
export async function purchaseAuth(req,env){
  const url=new URL(req.url)
  const path=url.pathname.replace(/\/+$/,'')
  const config=path==='/api/auth/config'
  const logout=path==='/api/auth/logout'
  if(!config && !logout && path!=='/api/auth/me' && path!=='/api/auth/google/start')
    return reply({error:'not_found'},404)
  if(req.method!==(logout?'POST':'GET'))return reply({error:'method'},405)
  if(logout && (req.headers.get('origin')!==url.origin ||
      req.headers.get('x-requested-with')!=='fetch'))return reply({error:'origin'},403)

  let available=false
  if(env.SHIPSITE_ENVIRONMENT==='production' && url.origin==='https://'+site && client){
    try{
      const {db,installed}=purchaseSetup(url,env)
      if(installed){
        if(config || path==='/api/auth/google/start'){
          // Verify the session schema without reading any customer's identity.
          await db.prepare('SELECT id,owner,label,confirmation,expires,challenge FROM purchase_sessions LIMIT 0').first()
        }
        available=true
      }
    }catch{ /* Report an unavailable sign-in without revealing provider configuration. */ }
  }
  if(config)return reply({sign_in_ready:available,unified_broker:false})
  if(!available)return reply({error:'sign_in_unavailable'},503)
  if(path==='/api/auth/google/start'){
    const account=new URL('/api/pay/account',url.origin)
    account.searchParams.set('returnTo',accountReturn(url.searchParams.get('returnTo')))
    return new Response(null,{status:302,headers:{...headers,Location:account.href}})
  }

  const cookie=req.headers.get('cookie')||''
  if(logout){
    return payment(new Request(url.origin+'/api/pay/logout',{method:'POST',
      headers:{cookie,origin:url.origin,'content-type':'application/json'},body:'{}'}),env)
  }
  const plan=await payment(new Request(url.origin+'/api/pay/plan',{headers:{cookie}}),env)
  if(!plan.ok)return reply({error:'account_unavailable'},503)
  const data=await plan.json()
  if(!data.account)return reply({signedIn:false},401)
  return reply({signedIn:true,user:{name:data.account.label},plan:data.plan,subscription:false})
}
