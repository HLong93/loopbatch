import {createRemoteJWKSet,jwtVerify} from 'jose'
import {site,landing,prices} from './catalog.mjs'
import {render} from './sign-in.mjs'

export const client='135806063748-pgsa1hua5e276q03crrdgilgbnjq1cnn.apps.googleusercontent.com'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const key='__Host-purchase', challenge='__Host-gsi'
const challengeCookie=id=>challenge+'-'+id.slice(0,24)
const random=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('')
const cookie=(name,value,age)=>name+'='+value+'; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age='+age
const read=(req,name)=>(req.headers.get('cookie')||'').split(/; */).find(v=>v.startsWith(name+'='))?.slice(name.length+1)
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Referrer-Policy':'strict-origin','X-Content-Type-Options':'nosniff'}
const fail=(status=401)=>Response.json({error:'sign_in_required'},{status,headers})

export async function identity(req,db){
  const token=read(req,key)
  if(!/^[a-f0-9]{64}$/.test(token||''))return null
  return db.prepare('SELECT owner,label,confirmation FROM purchase_sessions WHERE id=? AND expires>?')
    .bind(await hash(token),Date.now()).first()
}

export async function verify(credential,nonce,publicKeys=keys){
  const {payload}=await jwtVerify(credential,publicKeys,{
    algorithms:['RS256'],audience:client,issuer:['https://accounts.google.com','accounts.google.com'],
    requiredClaims:['sub','iat','exp','nonce'],maxTokenAge:'10m',clockTolerance:5
  })
  if(payload.nonce!==nonce||payload.aud!==client||!payload.sub||typeof payload.sub!=='string'||
    (payload.azp&&payload.azp!==client))throw Error('invalid identity')
  return {owner:await hash(site+'|google|'+payload.sub),
    label:payload.email_verified===true&&typeof payload.email==='string'?payload.email.replace(/^(.).*@/,'$1***@'):'Google account'}
}

// Only fixed local pages can appear in the account page's return link.
export function accountReturn(path){
  return ['/', '/batch/', '/pricing/', '/contact/'].includes(path) ? path : landing
}

export async function account(req,db,route){
  const url=new URL(req.url)
  if(url.origin!=='https://'+site||!db)return fail(503)
  if(route==='account'||route==='privacy'){
    if(req.method!=='GET')return fail(405)
    const nonce=random(),secret=random()
    const h=new Headers({...headers,'Content-Type':'text/html; charset=utf-8',
      'Cross-Origin-Opener-Policy':'same-origin-allow-popups',
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; script-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; img-src data: https://*.googleusercontent.com"})
    const challengeHash=await hash(secret)
    if(route==='account'){
      // Separate tabs and background page loads must not rotate another page's nonce.
      const pending=(req.headers.get('cookie')||'').split(/; */).map(c=>c.split('=')[0])
        .filter(name=>/^__Host-gsi-[a-f0-9]{24}$/.test(name))
      for(const name of pending.slice(0,-7))h.append('Set-Cookie',cookie(name,'',0))
      h.append('Set-Cookie',cookie(challengeCookie(challengeHash),secret,600))
    }
    const sku=url.searchParams.get('sku')
    return new Response(render({site,landing:accountReturn(url.searchParams.get('returnTo')),prices,client,nonce,route,challengeHash,sku:Object.hasOwn(prices,sku)?sku:''}),{headers:h})
  }
  if(req.method!=='POST'||req.headers.get('origin')!==url.origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(403)
  if(route==='logout'){
    const token=read(req,key)
    if(token)await db.prepare('DELETE FROM purchase_sessions WHERE id=?').bind(await hash(token)).run()
    return Response.json({ok:true},{headers:{...headers,'Set-Cookie':cookie(key,'',0)}})
  }
  let user,challengeHash,name
  try{
    const {credential,challenge:id}=await req.json()
    if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))return fail()
    name=challengeCookie(id)
    const secret=read(req,name)
    if(!/^[a-f0-9]{64}$/.test(secret||'')||await hash(secret)!==id)return fail()
    if(typeof credential!=='string'||credential.length>8192)return fail()
    challengeHash=id
    user=await verify(credential,challengeHash)
  }catch{return fail()}
  const token=random(),ttl=30*86400
  await db.batch([
    db.prepare('DELETE FROM purchase_sessions WHERE expires<=?').bind(Date.now()),
    db.prepare('INSERT INTO purchase_sessions(id,owner,label,confirmation,expires,challenge) VALUES(?,?,?,?,?,?)')
      .bind(await hash(token),user.owner,user.label,random(),Date.now()+ttl*1000,challengeHash)
  ])
  const h=new Headers(headers)
  h.append('Set-Cookie',cookie(key,token,ttl))
  h.append('Set-Cookie',cookie(name,'',0))
  return Response.json({ok:true},{headers:h})
}
