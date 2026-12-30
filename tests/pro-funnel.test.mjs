import assert from 'node:assert/strict'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {api} from '../backend/api.mjs'
import {render} from '../billing/sign-in.mjs'

test('first-party collector accepts both funnel steps but not a client-created checkout record',async()=>{
  const rows=[]
  const DB={prepare:()=>({bind:(...values)=>({run:()=>rows.push(values)})})}
  for(const name of ['paywall_cta_click','checkout_start','checkout_started']){
    const req=new Request('https://example.test/api/_site/events',{method:'POST',body:JSON.stringify({
      name,path:'/batch/',props:{operation:'unlock',offer_id:'pro',moment:'export',probe:1}
    })})
    assert.equal((await api(req,{DB})).status,name==='checkout_started'?400:200)
  }
  assert.deepEqual(rows.map(row=>row[1]),['paywall_cta_click','checkout_start'])
  assert.equal(JSON.parse(rows[0][3]).operation,'unlock')
})

// Exercise the standalone account document without Google, a live order or a real redirect.
async function submit(privacy={},blockAnalytics=false){
  const html=render({site:'example.test',landing:'/batch/',prices:{pro:499},client:'local',nonce:'test',route:'account',challengeHash:'test',sku:'pro'})
  const script=html.match(/<script nonce="test">([\s\S]+?)<\/script>/)[1]
  const elements={},events=[],orders=[]
  const plan={account:{label:'private',confirmation:'private'},products:['pro'],grants:[]}
  const fetch=async(url,options)=>{
    if(url==='/api/_site/events'){
      if(blockAnalytics)throw Error('offline')
      events.push(options)
    }
    if(url==='/api/pay/checkout')orders.push(JSON.parse(options.body))
    return Response.json(url==='/api/pay/plan'?plan:{})
  }
  runInNewContext(script,{window:{},document:{getElementById:id=>elements[id]??={}},navigator:{webdriver:true,...privacy},
    fetch,URL,AbortSignal,sessionStorage:{removeItem(){}}})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(events.length,0)
  await elements.pay.onclick()
  assert.deepEqual(orders,[{sku:'pro',confirmation:'private'}])
  return events
}

test('only the final Waffo attempt reports checkout_start, without account or order data',async()=>{
  const events=await submit()
  assert.equal(events.length,1)
  assert.equal(events[0].credentials,'omit')
  assert.equal(events[0].referrerPolicy,'no-referrer')
  assert.deepEqual(JSON.parse(events[0].body),{name:'checkout_start',path:'/api/pay/account',
    props:{offer_id:'pro',plan_id:'pro',provider:'waffo',moment:'page',probe:1}})
})

test('DNT, GPC and blocked measurement never interrupt checkout',async()=>{
  for(const privacy of [{doNotTrack:'1'},{doNotTrack:'yes'},{globalPrivacyControl:true}])assert.deepEqual(await submit(privacy),[])
  assert.deepEqual(await submit({},true),[])
})
