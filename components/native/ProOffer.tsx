'use client'
import {useEffect, useRef, useState} from 'react'
import {checkout, useBilling} from '@/lib/billing'
import {mayReport} from '@/lib/shipsite-events'
import {makeProTracker, watchProOffer, type Surface} from '@/lib/pro-funnel'
import config from '@/lib/site-config.json'
import './batch-pricing.css'

type Billing = ReturnType<typeof useBilling>
function forSale(plan: Billing) {
  return plan.loaded && plan.ready === true && plan.products.includes('pro') &&
    !plan.returning && plan.receiptStatus !== 'pending' && !plan.grants.includes('pro')
}

function allowed() {
  // Only the site's explicitly configured, identifier-free first-party counts.
  // Optional tag permissions do not enable this bridge or receive its events.
  const policy = config.runtimePrivacy
  const w = window as Window & {__shipsiteConsent?: boolean, __shipsiteTest?: boolean, __shipsiteOwner?: boolean}
  if (w.__shipsiteConsent === false || w.__shipsiteTest || w.__shipsiteOwner || !mayReport()) return false
  if (process.env.NEXT_PUBLIC_BUILD_ENV === 'production' &&
      (window.top !== window || navigator.webdriver || /bot\b|headless|crawler|spider|lighthouse|playwright/i.test(navigator.userAgent))) return false
  return (policy.analytics === 'aggregate' && policy.requiresConsent === false) ||
    (policy.analytics === 'session' && policy.requiresConsent === true && w.__shipsiteConsent === true)
}

// Keep the audited placement tags but do not opt into the generated kit's
// instant wall / click delegates. They would count twice and decorate the URL.
function useOffer(surface: Surface, active: boolean) {
  const [tracker] = useState(() => makeProTracker(surface, allowed))
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = card.current, control = el?.querySelector<HTMLElement>('[data-pro-action]')
    if (active && el && control) return watchProOffer(el, control, tracker)
  }, [active, tracker])
  const tags = {
    'data-shipsite-moment': 'page', 'data-shipsite-offer': 'pro',
    'data-shipsite-variant': surface === 'page' ? 'pricing_to_batch_v1' : 'batch_buy_v1',
  }
  // An immediately usable link is still navigation during a slow plan check.
  // Only allow an impression or a buy intent for a verified sellable plan.
  return {card, tags, click: () => { if (surface === 'page' || active) tracker.track('paywall_cta_click') }}
}

export function CheckIcon() {
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.2 8.4l3 3 6.6-6.8" />
  </svg>
}

export function ShieldLocalIcon() {
  return <svg className="bp-trust-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 1.8l5 2v4.1c0 3.1-2.1 5.4-5 6.3-2.9-.9-5-3.2-5-6.3V3.8l5-2z" />
    <path d="M5.8 8.2l1.5 1.5 3-3.2" />
  </svg>
}

export function OnceIcon() {
  return <svg className="bp-trust-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6" />
    <path d="M5.6 8.2l1.7 1.7 3.3-3.6" />
  </svg>
}

export function RestoreIcon() {
  return <svg className="bp-trust-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 8a4.5 4.5 0 1 1 1.3 3.2" />
    <path d="M3.5 4.5V8H7" />
  </svg>
}

export function CapacityMeter({compact = false}: {compact?: boolean}) {
  return <div className="bp-meter" aria-label="Batch capacity comparison: 3 loops on Free versus 50 loops on Pro">
    <div className="bp-meter-row">
      <span className="bp-meter-tier">Free</span>
      <span className="bp-meter-track" aria-hidden="true"><span className="bp-meter-fill is-free" /></span>
      <span className="bp-meter-val">{compact ? '3 loops' : '3 loops'}</span>
    </div>
    <div className="bp-meter-row is-pro">
      <span className="bp-meter-tier">Pro</span>
      <span className="bp-meter-track" aria-hidden="true"><span className="bp-meter-fill is-pro" /></span>
      <span className="bp-meter-val">{compact ? '50 loops (16×)' : '50 loops per batch'}</span>
    </div>
  </div>
}

export function PricingPro({title}: {title: string; body?: string}) {
  const billing = useBilling()
  const {card, tags, click} = useOffer('page', forSale(billing))
  return <article className="bp-bay bp-bay-pro" ref={card} {...tags}>
    <div className="bp-bay-head">
      <h3>{title}</h3>
      <span className="bp-bay-tag">Full pack export</span>
    </div>
    <div className="bp-price-row">
      <span className="bp-price-num">$4.99</span>
      <span className="bp-price-terms">paid once in USD, no subscription</span>
    </div>
    <div className="bp-bay-meter">
      <div className="bp-bay-meter-head">
        <span className="bp-bay-meter-count"><strong>50</strong><span>loops per batch</span></span>
        <span className="bp-bay-meter-ratio">16× Free capacity</span>
      </div>
      <span className="bp-meter-track" aria-hidden="true"><span className="bp-meter-fill is-pro" /></span>
    </div>
    <div className="bp-specimen" aria-label="Example Pro filename and manifest output">
      <span className="bp-specimen-label">Pro output inside LoopBatch-Pro.zip</span>
      <code className="bp-specimen-file">Break_<span className="bp-tok-bpm">120BPM</span>_<span className="bp-tok-key">8A</span>_<span className="bp-tok-key">Am</span>.wav</code>
      <span className="bp-specimen-meta">Includes <code>mapping.csv</code> with Original, Exported, BPM, Key, Camelot</span>
    </div>
    <ul className="bp-features">
      <li><CheckIcon /><span>Tag up to <strong>50 loops per batch</strong> (up to 64 MB total)</span></li>
      <li><CheckIcon /><span>Auto-detected, editable <strong>Key &amp; Camelot</strong> tags for every loop</span></li>
      <li><CheckIcon /><span>Custom templates like <code>{'{name}_{bpm}BPM_{camelot}_{key}'}</code></span></li>
      <li><CheckIcon /><span>Byte-identical ZIP copies plus a ready-to-import <strong>CSV manifest</strong></span></li>
    </ul>
    <div className="bp-bay-action">
      <a href="/batch/#pro" className="ss-primary bp-cta" data-pro-action="nav" data-product="pro" {...tags}
        onClick={e => { if (e.isTrusted && !e.defaultPrevented) click() }}>Open Pro in Batch ($4.99 once)</a>
      <p className="bp-action-note">100% browser-local audio. Sign in with Google on Batch to pay via Waffo or restore.</p>
    </div>
  </article>
}

export function BatchPro({billing, demo, limitAttempted = 0, exported = false}: {billing: Billing; demo: boolean; limitAttempted?: number; exported?: boolean}) {
  const available = forSale(billing)
  // Sample rows do not qualify as customer activity. Keep the CTA functional.
  const {card, tags, click} = useOffer('panel', available && !demo)
  const [opening, setOpening] = useState(false)
  const lock = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!billing.loaded || location.hash !== '#pro' || !card.current) return
    // A slow plan response must not pull someone away from the free controls.
    if (document.activeElement !== document.body && document.activeElement !== card.current) return
    card.current.focus({preventScroll: true})
    card.current.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
  }, [billing.loaded, card])
  function reset() {
    window.clearTimeout(lock.current)
    lock.current = undefined
    setOpening(false)
  }
  useEffect(() => {
    window.addEventListener('pageshow', reset)
    return () => { window.clearTimeout(lock.current); window.removeEventListener('pageshow', reset) }
  }, [])
  if (!billing.loaded) return null
  if (!available) return <aside className="bp-batch-unavailable" id="pro" tabIndex={-1} ref={card} role="status">LoopBatch Pro ($4.99 once for 50-loop batches, Key/Camelot tags, and CSV export) is unavailable right now. You can still rename up to 3 loops free.</aside>
  const highlighted = limitAttempted > 0 || exported
  const heading = limitAttempted > 3
    ? `Tag all ${limitAttempted} loops in one batch with Pro`
    : exported
      ? 'ZIP downloaded. Ready for 50-loop packs with Key & CSV?'
      : 'Need full sample packs? Step up from 3 to 50 loops'
  return <aside className={`bp-batch-pro${highlighted ? ' is-limit-hit' : ''}`} id="pro" tabIndex={-1} ref={card} aria-label="LoopBatch Pro" {...tags}>
    <div className="bp-batch-pro-compare">
      <div className="bp-batch-pro-head">
        <h2>{heading}</h2>
        <p>Keep your existing audio bytes untouched while adding Key, Camelot codes, and a CSV reference sheet.</p>
      </div>
      <CapacityMeter compact />
      <table className="bp-diff-ledger" aria-label="Free versus Pro batch differences">
        <thead>
          <tr><th scope="col">Included</th><th scope="col">Free ($0)</th><th scope="col">Pro ($4.99 once)</th></tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Batch size</th>
            <td>3 loops</td>
            <td>50 loops per batch</td>
          </tr>
          <tr>
            <th scope="row">Filename</th>
            <td><code>Loop_<span className="bp-tok-bpm">124BPM</span>.wav</code></td>
            <td><code>Loop_<span className="bp-tok-bpm">124BPM</span>_<span className="bp-tok-key">11A</span>_<span className="bp-tok-key">F#m</span>.wav</code></td>
          </tr>
          <tr>
            <th scope="row">Export</th>
            <td>ZIP only</td>
            <td>ZIP + <code className="bp-tok-csv">mapping.csv</code> (BPM, Key, Camelot)</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div className="bp-batch-pro-buy">
      <div className="bp-batch-price">
        <strong>$4.99</strong>
        <span>Paid once, no renewal</span>
      </div>
      <button type="button" className="ss-primary bp-cta" data-pro-action="buy" data-product="pro" {...tags}
        disabled={opening} onClick={e => {
          if (!e.isTrusted || e.defaultPrevented || lock.current !== undefined) return
          // The existing handler assigns the account URL synchronously. Guard the
          // navigation gap too, then allow recovery if the browser blocked it.
          lock.current = window.setTimeout(reset, 4000)
          setOpening(true)
          click()
          void checkout('pro')
        }}>{opening ? 'Opening account…' : 'Continue with Pro ($4.99 once)'}</button>
      <ul className="bp-trust-list" aria-label="Purchase and privacy guarantees">
        <li><ShieldLocalIcon /><span>Zero upload: all audio stays inside your browser</span></li>
        <li><OnceIcon /><span>One-time $4.99 unlock, never a subscription</span></li>
        <li><RestoreIcon /><span>Pay via Waffo or <a href="/api/auth/google/start?returnTo=%2Fbatch%2F" data-shipsite-google-login="true">restore Pro with Google</a></span></li>
      </ul>
    </div>
  </aside>
}
