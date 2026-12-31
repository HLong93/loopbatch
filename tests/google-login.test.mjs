import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,exportJWK,SignJWT} from 'jose'
import {account,client} from '../billing/account.mjs'
import {site} from '../billing/catalog.mjs'

test('a second account page cannot invalidate the first Google sign-in',async t=>{
  const origin='https://'+site
  const {publicKey,privateKey}=await generateKeyPair('RS256')
  const jwk={...await exportJWK(publicKey),kid:'unit',alg:'RS256'}
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs')
    return Response.json({keys:[jwk]})
  })
  const db={prepare:()=>({bind:(...args)=>args}),batch:t.mock.fn()}
  const page=async()=>{
    const res=await account(new Request(origin+'/api/pay/account?sku=pro'),db,'account')
    const html=await res.text()
    const nonce=html.match(/nonce:'([a-f0-9]{64})'/)[1]
    const cookie=res.headers.getSetCookie().find(c=>c.startsWith('__Host-gsi'))
    assert.match(cookie,/HttpOnly; Path=\/; SameSite=Lax; Secure; Max-Age=600/)
    return {nonce,cookie:cookie.split(';')[0],html}
  }
  const first=await page(),second=await page()
  const credential=await new SignJWT({nonce:first.nonce,sub:'sample'})
    .setProtectedHeader({alg:'RS256',kid:'unit'}).setIssuer('https://accounts.google.com')
    .setAudience(client).setIssuedAt().setExpirationTime('5m').sign(privateKey)
  const login=(cookie,challenge=first.nonce)=>account(new Request(origin+'/api/pay/login',{
    method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
    body:JSON.stringify({credential,challenge})}),db,'login')
  assert.equal((await login(second.cookie)).status,401)
  const jar=new Map([first.cookie,second.cookie].map(c=>c.split('=')))
  const cookies=Array.from(jar,kv=>kv.join('=')).join('; ')
  assert.equal((await login(cookies,second.nonce)).status,401)
  assert.equal(db.batch.mock.calls.length,0)
  const success=await login(cookies)
  assert.equal(success.status,200)
  assert.equal(db.batch.mock.calls.length,1)
  const cleared=success.headers.getSetCookie().filter(c=>c.includes('Max-Age=0'))
  assert.equal(cleared.length,1)
  assert.equal(cleared[0].split('=')[0],first.cookie.split('=')[0])
  assert.ok(first.html.includes("challenge:'"+first.nonce+"'"))
})
