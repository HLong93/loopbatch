import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { validTarget } from './checkout-target.mjs'
import { render } from './sign-in.mjs'
import { site, prices, landing } from './catalog.mjs'

const sku = Object.keys(prices)[0]
const html = render({site, prices, sku, landing, route:'account', nonce:'mock'})
const script = html.match(/<script nonce="mock">([\s\S]*?)<\/script>/)[1]
const allowed = [
  'https://pancake.waffo.ai', 'https://checkout.waffo.ai',
  'https://checkout-sandbox.waffo.ai', 'https://cashier.waffo.com',
  'https://waffo.ai', 'https://waffo.com', 'https://a.b.waffo.com'
]
const rejected = [
  'http://checkout.waffo.ai', 'https://notwaffo.ai', 'https://waffo.com.example.org',
  'https://waffo.ai@example.org', 'https://user:pass@checkout.waffo.ai',
  'https://checkout.waffo.ai:8443', 'https://example.org/?next=waffo.ai'
]

async function navigate(redirect) {
  const elements = {}, destinations = []
  const context = {
    URL, AbortSignal, addEventListener(){}, navigator:{}, location:{origin:'https://'+site, assign:url=>destinations.push(url)},
    document:{getElementById:id=>elements[id]??={}},
    sessionStorage:{removeItem(){},setItem(){}}, localStorage:{getItem:()=>null},
    fetch:async path=>({ok:true,json:async()=>path==='/api/pay/checkout'
      ? {redirect,ref:'12345678-1234-1234-1234-123456789abc'}
      : {account:{label:'mock',confirmation:'mock'},products:[sku],grants:[],receiptStatus:'pending'}})
  }
  context.window = context
  await runInNewContext(script,context)
  await elements.pay.onclick()
  return destinations
}

for (const origin of [...allowed,...rejected]) {
  test('checkout redirect '+origin,async()=>{
    const url = origin+'/pay?session=a%2Bb&x=2#token=mock%2Fvalue'
    const ok = allowed.includes(origin)
    assert.equal(validTarget(new URL(url)),ok)
    assert.deepEqual(await navigate(url),ok?[url]:[])
  })
}
