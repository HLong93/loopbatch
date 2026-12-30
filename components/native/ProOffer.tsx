'use client'
import {useEffect, useRef, useState} from 'react'
import {checkout, useBilling} from '@/lib/billing'
import {mayReport} from '@/lib/shipsite-events'
import {makeProTracker, watchProOffer, type Surface} from '@/lib/pro-funnel'
import config from '@/lib/site-config.json'

const trustItems = ['One-Time Payment', 'No Subscription', '100% Local Audio Processing']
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

export function PricingPro({title, body}: {title: string, body: string}) {
  const billing = useBilling()
  const {card, tags, click} = useOffer('page', forSale(billing))
  return <article className="tier-pro" ref={card} {...tags}>
    <div className="tier-card-head"><h3>{title}</h3></div>
    <div className="price-lockup"><span className="price-num">$4.99</span><span className="price-period">one-time · 50 loops</span></div>
    <p>{body}</p>
    <ul className="pro-trust" aria-label="Purchase terms">{trustItems.map(item => <li key={item}>{item}</li>)}</ul>
    <a href="/batch/#pro" className="ss-primary" data-pro-action="nav" data-product="pro" {...tags}
      onClick={e => { if (e.isTrusted && !e.defaultPrevented) click() }}>View Pro in batch — $4.99 once</a>
  </article>
}

export function BatchPro({billing, demo}: {billing: Billing, demo: boolean}) {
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
  if (!available) return <aside id="pro" tabIndex={-1} ref={card} role="status">Pro is unavailable right now. You can still use the free tool.</aside>
  return <aside className="batch-pro" id="pro" tabIndex={-1} ref={card} aria-label="LoopBatch Pro" {...tags}>
    <div className="batch-pro-grid">
      <div className="batch-pro-left">
        <div className="pro-comparison">
          <div><strong>Free</strong><span>3 loops · BPM · ZIP</span></div>
          <div><strong>Pro</strong><span>Up to 50 loops per batch · BPM + key · ZIP + CSV</span></div>
        </div>
        <ul className="pro-trust" aria-label="Purchase terms">{trustItems.map(item => <li key={item}>{item}</li>)}</ul>
      </div>
      <div className="batch-pro-right">
        <div className="batch-pro-price"><strong>$4.99</strong><span>one-time · up to 50 loops</span></div>
        <button type="button" className="ss-primary" data-pro-action="buy" data-product="pro" {...tags}
          disabled={opening} onClick={e => {
            if (!e.isTrusted || e.defaultPrevented || lock.current !== undefined) return
            // The existing handler assigns the account URL synchronously. Guard the
            // navigation gap too, then allow recovery if the browser blocked it.
            lock.current = window.setTimeout(reset, 4000)
            setOpening(true)
            click()
            void checkout('pro')
          }}>{opening ? 'Opening account…' : 'Continue with Pro — $4.99 once'}</button>
      </div>
    </div>
    <p className="pro-account"><span>Sign in with Google to pay via Waffo or restore your purchase.</span><a href="/api/auth/google/start?returnTo=%2Fbatch%2F" data-shipsite-google-login="true">Google account · Restore purchases</a></p>
  </aside>
}
