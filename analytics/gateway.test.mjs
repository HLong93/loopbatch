import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {googleGateway} from './gateway.mjs'

const code=readFileSync(new URL('./gateway.mjs',import.meta.url),'utf8')
const host=code.match(/const site = '([^']+)'/)[1]
const id=code.match(/const tag = '([^']+)'/)[1]
const endpoint='https://'+host+'/metrics/'
const collect='ga/g/c?v=2&tid='+id+'&gcs=G101&npa=1'
const make=(path,options={})=>new Request(endpoint+path,options)
const unexpected=()=>assert.fail('Not a permitted tag request')
const requireNotRelayed=async(req,status)=>assert.equal((await googleGateway(req,unexpected)).status,status)
test('only the assigned live stream serves JavaScript, independent of site cookies',async()=>{
 let calls=0
 const r=await googleGateway(make('',{headers:{cookie:'fake=private',authorization:'unrelated',referer:'https://'+host+'/?private=1'}}),async (u,opt)=>{
  calls++
  assert.equal(u,'https://'+id.toLowerCase()+'.fps.goog/metrics/')
  assert.equal(opt.headers.has('cookie')||opt.headers.has('authorization')||opt.headers.has('referer'),false)
  return new Response('/* tag */',{headers:{'content-type':'text/javascript','set-cookie':'sample=1'}})
 })
 assert.equal(calls,1)
 assert.equal(r.headers.get('set-cookie'),null)
 assert.equal(await r.text(),'/* tag */')
 assert.match(r.headers.get('cache-control'),/no-store/)
})
test('no tag on preview, unrecognized path or privacy opt-out',async()=>{
 await requireNotRelayed(new Request('https://example.test/metrics/'),404)
 await requireNotRelayed(make('unrelated'),404)
 await requireNotRelayed(make('',{headers:{'Sec-GPC':'1'}}),204)
 await requireNotRelayed(make(collect+'&en=task_start',{headers:{DNT:'1'}}),204)
 await requireNotRelayed(make('healthy',{method:'POST'}),405)
})
test('no delivery with wrong stream, missing consent or an undeclared event',async()=>{
 for(const q of [collect.replace(id,'G-ANOTHER')+'&en=page_view',collect.replace('G101','G100')+'&en=page_view',collect.replace('&gcs=G101','')+'&en=page_view',collect+'&en=unknown',collect+'&en=page_view&tid='+id]){
  await requireNotRelayed(make(q,{method:'POST'}),204)
 }
})
test('send exactly one page view with only the public root and approved fields',async()=>{
 let calls=0
 const r=await googleGateway(make(collect+'&dl=https://'+host+'/private&dr=https://test.invalid/&dt=Ada&en=page_view&ep.email=hidden&uid=1234',{method:'POST',headers:{cookie:'x=hidden',origin:'https://'+host}}),async (u,opt)=>{
  calls++
  const p=new URL(u).searchParams
  assert.equal(p.get('en'),'page_view')
  assert.equal(p.get('dl'),'https://'+host+'/')
  assert.equal(p.get('dt'),host)
  for(const field of ['uid','dr','ep.email'])assert.equal(p.has(field),false)
  assert.equal(opt.headers.has('cookie'),false)
  return new Response(null,{status:204})
 })
 assert.equal(r.status,204)
 assert.equal(r.headers.get('x-ga-upstream'),'204')
 assert.equal(calls,1)
})
test('batch keeps named milestones, suppresses arbitrary properties and unknown events',async()=>{
 let calls=0
 const body='en=task_start&ep.city=London\nen=irrelevant\nen=task_complete&dl=unwanted&dt=unwanted&dr=unwanted\nen=export&ep.name=private&ep.file_name=example.csv'
 const r=await googleGateway(make(collect,{method:'POST',body}),async(u,opt)=>{
   calls++
   assert.equal(opt.body,'en=task_start\nen=task_complete\nen=export')
   return new Response(null,{status:204})
 })
 assert.equal(calls,1)
 assert.equal(r.status,204)
})
test('honestly report upstream outages, never execute a fallback HTML page',async()=>{
 assert.equal((await googleGateway(make(''),async()=>new Response('error',{status:503}))).status,502)
 assert.equal((await googleGateway(make(''),async()=>new Response('<html>'))).status,502)
 assert.equal((await googleGateway(make(collect+'&en=task_start'),async()=>{throw Error('offline')})).status,502)
 assert.equal(await (await googleGateway(make('healthy'),async()=>new Response('ok'))).text(),'ok')
})
test('safe tool locations only, with no input fields', async()=>{
  for(const path of ['/batch/','/batch/?filename=x','/account/','/tap-tempo/#token','/pricing/']){
    const req=make(collect+'&en=page_view&dl='+encodeURIComponent('https://'+host+path),{method:'POST'})
    const res=await googleGateway(req,async(u)=>{
      const safe=['/batch/','/pricing/'].includes(path) ? path : '/'
      assert.equal(new URL(u).searchParams.get('dl'),'https://'+host+safe)
      return new Response(null,{status:204})
    })
    assert.equal(res.status,204)
  }
})
