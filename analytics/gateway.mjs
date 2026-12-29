// Google tag gateway. See developers.google.com/tag-platform/tag-manager/gateway/setup-guide?setup=manual
// Restrict this deployment to its own public stream. Only Tag traffic is relayed.
const site = 'audiobpmcalculator.com'
const tag = 'G-2VBRL2N59L'
const origin = 'https://' + site
const backend = 'https://' + tag.toLowerCase() + '.fps.goog'
const prefix = '/metrics/'
const paths = new Set(['ga/g/c', 'ga/g/collect', 'g/collect'])
const milestones = new Set(['page_view','user_engagement','task_start','task_complete','task_error','tool_job','export','paywall_shown','cta_click','checkout_failure_return','checkout_cancel_return','login_start','sample_share_created','sample_share_opened','sample_share_available'])
// No arbitrary custom dimensions, user IDs, ecommerce payloads, page title,
// referrer, deep link, form values or advertising identifiers.
const tools = new Set(['/', '/batch/', '/tap-tempo/', '/pricing/', '/loop-length-calculator/', '/bpm-to-ms/', '/tempo-change-calculator/', '/metronome/', '/swing-calculator/', '/half-time-double-time/', '/sample-name-generator/', '/samples-to-ms/'])
const fields = new Set((
  'v tid gtm gtb fp gcd gcs npa dma dma_cps pscdl rcb ngs tag_exp ' +
  '_p _s _ss _fv _ee _et _tu _eu _uip _gsid _nsi _dbg cid sid sct seg ' +
  'tfd sr ul frm uaa uab uafvl uamb uap uapv uaw gap.gtb en'
).split(' '))
const base = {'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}
const empty = (status=204) => new Response(null, {status,headers:base})

function filter(raw, batch=false) {
  const clean=new URLSearchParams()
  for (const [key,value] of raw) {
    if (!fields.has(key) || (batch && /^(tid|gcs|gcd|npa|cid|sid)$/.test(key))) continue
    if (key==='en' && !milestones.has(value)) return null
    if (clean.has(key)) return null
    clean.set(key,value)
  }
  return clean
}

export async function googleGateway(request, send=fetch) {
  const url = new URL(request.url)
  if (url.origin!==origin || !url.pathname.startsWith(prefix)) return empty(404)
  const path=url.pathname.slice(prefix.length)
  const ping=path==='healthy' || (!path && url.search==='?validate_geo=healthy')
  const script=!path && !url.search
  // The same Google tag can encode the collection path and query on
  // the first line of a POST to the script URL, followed by batched hits.
  const envelope=script && request.method==='POST'
  const hit=envelope || paths.has(path)
  if (!hit && !ping && !script) return empty(404)
  if (request.method!=='GET' && !(hit && request.method==='POST')) return empty(405)
  const h=request.headers
  if (h.get('DNT')==='1' || h.get('Sec-GPC')==='1') return empty()
  if ((h.has('Origin') && h.get('Origin')!==origin) ||
      (h.has('Sec-Fetch-Site') && !['same-origin','none'].includes(h.get('Sec-Fetch-Site')))) return empty(403)
  const target=new URL(backend+url.pathname)
  const headers=new Headers()
  // Never copy request headers wholesale. The purchase cookie must stay on the site.
  if (h.get('User-Agent')) headers.set('User-Agent',h.get('User-Agent'))
  if (request.cf?.country) headers.set('X-Forwarded-Country',request.cf.country)
  if (request.cf?.regionCode) headers.set('X-Forwarded-Region',request.cf.regionCode)
  if (ping) target.search=url.search==='?validate_geo=healthy' ? url.search : ''
  let body
  if (hit) {
    let params=url.searchParams
    let text=''
    if (request.method==='POST' && request.body) {
      const limit=32768
      if (Number(h.get('Content-Length')||0)>limit) return empty(413)
      const reader=request.body.getReader()
      const buf=new Uint8Array(limit)
      let used=0
      try {
        for (;;) {
          const {value,done}=await reader.read()
          if (done) break
          if (used+value.byteLength>limit) {
            await reader.cancel()
            return empty(413)
          }
          buf.set(value,used)
          used+=value.byteLength
        }
        text=new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,used))
      } catch { return empty(400) }
    }
    if (envelope) {
      const lines=text.split(/\r?\n/)
      const head=lines.shift()
      const sep=head.indexOf('?')
      const route=head.slice(1,sep)
      if (sep<2 || !head.startsWith('/') || !paths.has(route)) return empty()
      // Map only the approved route. The destination host is always fixed.
      target.pathname=prefix+route
      params=new URLSearchParams(head.slice(sep+1))
      text=lines.join('\n')
    }
    const p=filter(params)
    // Ad storage denied, analytics storage granted. Never infer consent from a visit.
    if (!p || p.get('v')!=='2' || p.get('tid')!==tag || p.get('gcs')!=='G101') return empty()
    // Only keep the exact public tool URL. Do not include query strings or fragments.
    const dl=params.get('dl')||''
    const path=dl.startsWith(origin+'/') ? dl.slice(origin.length) : '/'
    p.set('dl',origin+(tools.has(path) ? path : '/'))
    p.set('dt',site)
    p.set('npa','1')
    target.search=p.toString()
    headers.set('Origin',origin)
    headers.set('Referer',origin+'/')
    if (text) {
      if (!p.has('en')) {
        const lines=text.split(/\r?\n/).map(l=>filter(new URLSearchParams(l),true)).filter(l=>l?.has('en'))
        if (!lines.length) return empty()
        body=lines.map(l=>l.toString()).join('\n')
      } else {
        const extra=filter(new URLSearchParams(text),true)
        if (!extra || extra.has('en')) return empty()
        body=extra.toString()
      }
      headers.set('Content-Type','text/plain;charset=UTF-8')
    }
    if (!body && !p.has('en')) return empty()
  }
  try {
    const response=await send(target.href,{headers,method:request.method,body,redirect:'manual',signal:AbortSignal.timeout(12000)})
    if (!response.ok) return empty(502)
    if (hit) return new Response(null,{status:204,headers:{...base,'x-ga-upstream':String(response.status)}})
    if (ping) {
      const message=(await response.text()).trim()
      if (message!=='ok') return empty(502)
      return new Response('ok',{headers:{...base,'content-type':'text/plain'}})
    }
    if (!/javascript/i.test(response.headers.get('Content-Type')||'')) return empty(502)
    return new Response(response.body,{headers:{...base,'content-type':'application/javascript;charset=utf-8'}})
  } catch { return empty(502) }
}
