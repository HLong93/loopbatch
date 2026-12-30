// One counter per Shanghai day, release, placement and step in the existing
// first-party store. No visitor, session, order, request URL or per-hit log.
const reply = status => new Response(null, {status, headers: {'Cache-Control': 'no-store'}})
const denied = value => /^(1|yes)$/i.test(value || '')

function valid(hit) {
  if (hit?.v !== 1 || !['page', 'panel'].includes(hit.surface)) return false
  if (hit.event === 'paywall_impression') return Object.keys(hit).length === 3
  return hit.event === 'paywall_cta_click' && Object.keys(hit).length === 4 &&
    hit.cta_kind === (hit.surface === 'page' ? 'nav_pricing_click' : 'buy_cta_click')
}

export async function proFunnel(req, env, over) {
  const url = new URL(req.url), h = req.headers
  if (req.method !== 'POST') return reply(405)
  if (url.search || h.get('origin') !== url.origin || denied(h.get('sec-gpc')) || denied(h.get('dnt'))) return reply(403)
  // Only the project's canonical production binding can write live counts.
  const live = env.SHIPSITE_ENVIRONMENT === 'production'
  if (live && (url.origin !== env.NEXT_PUBLIC_SITE_URL || url.origin !== 'https://audiobpmcalculator.com')) return reply(403)
  if (!/^text\/plain(?:;\s*charset=utf-8)?$/i.test(h.get('content-type') || '')) return reply(415)
  if (over('pro-funnel', 180, 60000)) return reply(429)
  // Fetch with a string body has a known byte length. Reject streaming bodies.
  const length = Number(h.get('content-length'))
  if (!Number.isInteger(length) || length < 1 || length > 256) return reply(413)
  let hit
  try {
    const bytes = await req.arrayBuffer()
    if (bytes.byteLength !== length) return reply(400)
    hit = JSON.parse(new TextDecoder().decode(bytes))
  } catch { return reply(400) }
  if (!valid(hit)) return reply(400)
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const release = env.CF_VERSION_METADATA?.id || 'unversioned'
  const probe = !live || h.has('x-shipsite-qa-visit') || h.get('x-shipsite-probe') === '1'
  const page = hit.surface === 'page'
  const id = ['pro_v1', day, release, hit.surface, hit.event, Number(probe)].join(':')
  const props = {v: 1, site: 'loopbatch', day, release, probe: Number(probe), event: hit.event, surface: hit.surface,
    cta_kind: hit.cta_kind, offer_id: 'pro', moment: 'page', variant: page ? 'pricing_to_batch_v1' : 'batch_buy_v1', count: 1}
  try {
    await env.DB.prepare(`INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid)
      VALUES(?,'pro_funnel_daily',?,?,?,'') ON CONFLICT(id) DO UPDATE SET
      props=json_set(props,'$.count',json_extract(props,'$.count')+1)`)
      .bind(id, page ? '/pricing/' : '/batch/', JSON.stringify(props), day + 'T00:00:00+08:00').run()
    return reply(204)
  } catch { return reply(503) }
}
