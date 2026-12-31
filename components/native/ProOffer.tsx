'use client'
import {useEffect, useRef, useState} from 'react'
import {checkout, useBilling} from '@/lib/billing'
import {mayReport, track} from '@/lib/shipsite-events'
import {
  PRO_ANCHOR_VARIANT,
  PRO_OFFER_ID,
  makeProAnchorFunnel,
  watchProVisibility,
  type ProEntrySource,
} from '@/lib/pro-funnel'
import config from '@/lib/site-config.json'

const trustItems = ['One-Time Payment', 'No Subscription', '100% Local Audio Processing']
type Billing = ReturnType<typeof useBilling>

function forSale(plan: Billing) {
  return plan.loaded && plan.ready === true && plan.products.includes('pro') &&
    !plan.returning && plan.receiptStatus !== 'pending' && !plan.grants.includes('pro')
}

function allowed() {
  // Respect runtimePrivacy, consent, DNT/GPC, and iframe/owner/test exclusions.
  // Automated browsers (webdriver/Playwright) stay observable with probe:1 via
  // shipsite-events and are never forwarded to vendor tags or production counts.
  const policy = config.runtimePrivacy
  const w = window as Window & {__shipsiteConsent?: boolean, __shipsiteTest?: boolean, __shipsiteOwner?: boolean}
  if (w.__shipsiteConsent === false || w.__shipsiteTest || w.__shipsiteOwner || !mayReport()) return false
  if (window.top !== window) return false
  return (policy.analytics === 'aggregate' && policy.requiresConsent === false) ||
    (policy.analytics === 'session' && policy.requiresConsent === true && w.__shipsiteConsent === true)
}

const proOfferTags = {
  'data-shipsite-moment': 'page',
  'data-shipsite-offer': PRO_OFFER_ID,
  'data-shipsite-variant': PRO_ANCHOR_VARIANT,
}

export function PricingPro({title, body}: {title: string, body: string}) {
  const billing = useBilling()
  const owned = billing.grants.includes('pro')
  const signedIn = !!billing.account
  const [funnel] = useState(() => makeProAnchorFunnel({
    surface: 'pricing_pro',
    source: 'pricing_pro',
    allowed,
    emit: (name, props) => track(name, props),
  }))
  return <article className="tier-pro" {...proOfferTags}>
    <div className="tier-card-head"><h3>{title}</h3></div>
    <div className="price-lockup"><span className="price-num">$4.99</span><span className="price-period">one-time · 50 loops</span></div>
    <p>{body}</p>
    <ul className="pro-trust" aria-label="Purchase terms">{trustItems.map(item => <li key={item}>{item}</li>)}</ul>
    <div className="pro-cta-stack">
      {owned ? <>
        <a href="/batch/#pro" className="ss-primary" data-pro-action="open" data-product="pro" {...proOfferTags}>
          Open Pro in Batch Rename
        </a>
        <p className="pro-next-note">Pro is active on your account.</p>
      </> : <>
        <a href="/batch/#pro" className="ss-primary" data-pro-action="nav" data-product="pro" {...proOfferTags}
          onClick={e => { if (e.isTrusted && !e.defaultPrevented) funnel.trackOfferOpen() }}>
          Review Pro — $4.99 once
        </a>
        <p className="pro-next-note">
          {signedIn
            ? 'Next: review Pro in Batch Rename.'
            : 'Next: review Pro in Batch Rename. Sign in with Google to pay.'}
        </p>
      </>}
    </div>
  </article>
}

export type BatchProProps = {
  billing: Billing
  demo: boolean
  proTarget: boolean
  anchorSeq: number
  collapsed: boolean
  entrySource: ProEntrySource
  onDismissFree: () => void
  onExpandPro: () => void
}

export function BatchPro({
  billing,
  demo,
  proTarget,
  anchorSeq,
  collapsed,
  entrySource,
  onDismissFree,
  onExpandPro,
}: BatchProProps) {
  const available = forSale(billing)
  const signedIn = !!billing.account
  const [funnel] = useState(() => makeProAnchorFunnel({
    surface: 'batch_pro',
    source: entrySource,
    allowed,
    emit: (name, props) => track(name, props),
  }))
  const card = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const visibleCheckRef = useRef<() => boolean>(() => false)
  const focusedSeqRef = useRef(0)
  const [opening, setOpening] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const lock = useRef<number | undefined>(undefined)

  useEffect(() => {
    funnel.setSource(entrySource)
  }, [entrySource, funnel])

  useEffect(() => {
    const el = card.current
    const control = el?.querySelector<HTMLElement>('[data-pro-action="buy"]')
    if (!available || demo || collapsed || !el || !control) {
      visibleCheckRef.current = () => false
      return
    }
    const watcher = watchProVisibility(el, control, funnel)
    visibleCheckRef.current = watcher.isVisibleNow
    return () => {
      visibleCheckRef.current = () => false
      watcher.stop()
    }
  }, [available, demo, collapsed, funnel])

  // Direct #pro arrival, reload, or in-page anchor switch: scroll & focus heading ONCE.
  // Never pull focus back after user tabs away or interacts with free controls.
  useEffect(() => {
    if (!billing.loaded || !proTarget || collapsed || anchorSeq <= 0 || focusedSeqRef.current === anchorSeq) return
    const el = card.current
    const heading = headingRef.current
    if (!el || !heading) return
    focusedSeqRef.current = anchorSeq
    const activeEl = document.activeElement
    const focusBusyElsewhere = activeEl !== null && activeEl !== document.body &&
      activeEl !== document.documentElement && !el.contains(activeEl)
    if (focusBusyElsewhere) return
    heading.focus({preventScroll: true})
    const scrollTarget = () => {
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height ?? 0
      const top = Math.max(0, window.scrollY + el.getBoundingClientRect().top - headerHeight - 20)
      const instant = anchorSeq === 1 || matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({top, behavior: instant ? 'instant' : 'smooth'})
    }
    scrollTarget()
    const raf = window.requestAnimationFrame(scrollTarget)
    return () => window.cancelAnimationFrame(raf)
  }, [billing.loaded, proTarget, collapsed, anchorSeq])

  function reset() {
    window.clearTimeout(lock.current)
    lock.current = undefined
    setOpening(false)
  }

  useEffect(() => {
    window.addEventListener('pageshow', reset)
    return () => {
      window.clearTimeout(lock.current)
      window.removeEventListener('pageshow', reset)
    }
  }, [])

  if (!billing.loaded) return null

  if (collapsed) {
    return <aside className="batch-pro batch-pro-collapsed" id="pro" ref={card} aria-label="LoopBatch Pro">
      <span>Need larger packs? LoopBatch Pro handles up to 50 loops per batch ($4.99 once).</span>
      <button type="button" className="ss-secondary" onClick={onExpandPro}>Review Pro — $4.99 once</button>
    </aside>
  }

  if (!available) {
    return <aside className="batch-pro batch-pro-unavailable" id="pro" ref={card} role="status">
      <h2 id="batch-pro-heading" ref={headingRef} tabIndex={-1}>LoopBatch Pro is unavailable right now</h2>
      <p>Pro ($4.99 once for up to 50 loops per batch, 64 MB total, Key/Camelot and mapping.csv) is unavailable right now. You can keep using up to 3 loops free.</p>
      <div className="batch-pro-unavailable-actions">
        <button type="button" className="pro-free-link" onClick={onDismissFree}>Keep using 3 loops free</button>
      </div>
    </aside>
  }

  return <aside
    className={`batch-pro${proTarget ? ' is-target' : ''}`}
    id="pro"
    ref={card}
    aria-labelledby="batch-pro-heading"
    {...proOfferTags}
  >
    <div className="batch-pro-grid">
      <div className="batch-pro-left">
        <div className="batch-pro-head">
          <h2 id="batch-pro-heading" ref={headingRef} tabIndex={-1}>Rename up to 50 loops per batch</h2>
          <p className="batch-pro-lead">Add BPM, key and Camelot. Download a ZIP and mapping.csv.</p>
        </div>
        <div className="pro-comparison">
          <div><strong>Free</strong><span>3 loops · BPM · ZIP</span></div>
          <div><strong>Pro</strong><span>Up to 50 loops · 64 MB total · 8 MB &amp; 30s/file · BPM + key · ZIP + CSV</span></div>
        </div>
        <ul className="pro-trust" aria-label="Purchase terms">{trustItems.map(item => <li key={item}>{item}</li>)}</ul>
      </div>
      <div className="batch-pro-right">
        <div className="batch-pro-price"><strong>$4.99</strong><span>one-time · up to 50 loops</span></div>
        <button type="button" className="ss-primary" data-pro-action="buy" data-product="pro" {...proOfferTags}
          disabled={opening} onClick={async e => {
            if (!e.isTrusted || e.defaultPrevented || lock.current !== undefined) return
            // Guard the synchronous navigation gap against double-clicks and allow recovery if blocked.
            lock.current = window.setTimeout(reset, 4000)
            setOpening(true)
            setCheckoutError('')
            funnel.trackCtaClick(() => visibleCheckRef.current())
            const outcome = await checkout('pro', {silentAlert: true})
            if (outcome === 'storage_blocked') {
              reset()
              setCheckoutError('Checkout requires first-party cookies and tab storage. Enable them for this site and try again.')
              funnel.trackCheckoutError('storage_blocked')
            }
          }}>{opening ? 'Opening account…' : 'Continue with Pro — $4.99 once'}</button>
        <p className="pro-buy-note">
          {signedIn
            ? `No subscription. Pay once via Waffo as ${billing.account!.label}.`
            : 'No subscription. Sign in with Google to pay via Waffo.'}
        </p>
        {checkoutError && <p className="pro-checkout-error" role="alert">{checkoutError}</p>}
        <button type="button" className="pro-free-link" onClick={onDismissFree}>Keep using 3 loops free</button>
      </div>
    </div>
    {signedIn ? (
      <p className="pro-account">
        <span>Signed in as {billing.account!.label}.</span>
        <a href="/api/pay/account">Account settings</a>
      </p>
    ) : (
      <p className="pro-account">
        <span>Already purchased Pro? Restore access on this browser.</span>
        <a href="/api/auth/google/start?returnTo=%2Fbatch%2F" data-shipsite-google-login="true">Google account · Restore purchases</a>
      </p>
    )}
  </aside>
}
