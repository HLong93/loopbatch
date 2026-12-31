// The verified Waffo ledger is the source of truth. A crash or an unavailable
// measurement table must not withhold access or cause a duplicate purchase.
// Never copy a buyer, email, browser cookie, checkout URL or raw notice here.
const recentAttempts = new WeakMap()
const pageSize = 25
const VERSION_ID_RE = /^ver_[a-zA-Z0-9_.-]{1,124}$/

export async function recordCheckoutStarted(db, {ref, sku, mode, versionId, probe = false}) {
  if (!db?.prepare || typeof ref !== 'string' || !/^[a-f0-9-]{36}$/i.test(ref) || typeof sku !== 'string' || !sku) {
    return false
  }
  const id = 'evt_waffo_checkout_started_' + ref.replaceAll('-', '')
  const props = {
    provider: 'waffo',
    mode: mode === 'prod' ? 'prod' : 'test',
    plan_id: sku,
    offer_id: sku,
    order_id: ref,
    surface: 'account_checkout',
    moment: 'page',
    variant: 'lb_pro_anchor_v1',
  }
  if (typeof versionId === 'string' && VERSION_ID_RE.test(versionId)) props.site_version_id = versionId
  if (probe || props.mode !== 'prod') props.probe = 1
  try {
    await db.prepare(
      `INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES(?,'checkout_started','/api/pay/checkout',?,?,'')`,
    ).bind(id, JSON.stringify(props), new Date().toISOString()).run()
    return true
  } catch {
    console.warn('waffo_checkout_event_write_failed')
    return false
  }
}

export async function syncOrderEvents(db,scope,mode,ref) {
  // A delivery retries its own order even if a status refresh recently ran.
  // No additional event queue or scheduled job. A status check can repair
  // missing records, including ones written by an earlier version.
  if (!ref && (recentAttempts.get(db) || 0) > Date.now()) return
  const args = [mode, mode, scope]
  if (ref) args.push(ref)
  try {
    const result=await db.prepare(`
      INSERT OR IGNORE INTO shipsite_events(id,name,path,props,occurred_at,sid)
      SELECT
        'evt_waffo_' || replace(e.kind,'.','_') || '_' || replace(i.ref,'-',''),
        CASE e.kind WHEN 'order.completed' THEN 'purchase' ELSE 'refund' END,
        '/api/pay/webhook',
        json_patch(
          json_object('provider','waffo','mode',?,'plan_id',i.sku,'offer_id',i.sku,
                      'order_id',i.provider_order,'payment_id',e.payment),
          CASE WHEN ?='prod' THEN '{}' ELSE '{"probe":1}' END
        ),
        strftime('%Y-%m-%dT%H:%M:%fZ',e.occurred/1000.0,'unixepoch'),''
      FROM waffo_entries e JOIN waffo_intents i ON i.scope=e.scope AND i.ref=e.ref
      WHERE e.scope=? AND e.kind IN ('order.completed','refund.succeeded')
        AND i.provider_order IS NOT NULL
        AND e.occurred>0
        ${ref ? 'AND e.ref=?' : ''}
        AND NOT EXISTS (
          SELECT 1 FROM shipsite_events s WHERE s.id='evt_waffo_' || replace(e.kind,'.','_') || '_' || replace(i.ref,'-','')
        )
      LIMIT ${pageSize}
    `).bind(...args).run()
    if (!ref && result.meta.changes<pageSize) recentAttempts.set(db,Date.now()+60000)
    return true
  } catch {
    recentAttempts.delete(db)
    // Acknowledge the digital delivery after its durable commit. Never send
    // provider or customer data to application logs.
    console.warn('waffo_order_event_sync_pending')
    return false
  }
}
