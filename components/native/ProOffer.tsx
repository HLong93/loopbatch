'use client'
import {useEffect, useRef, useState} from 'react'
import {checkout, useBilling} from '@/lib/billing'
import {mayReport, track} from '@/lib/shipsite-events'
import {
  PRO_ANCHOR_VARIANT,
  PRO_OFFER_ID,
  makeProAnchorFunnel,
  planProAnchorScroll,
  shouldActivateProAnchor,
  watchProVisibility,
  type ProAnchorMode,
  type ProEntrySource,
} from '@/lib/pro-funnel'
import {describeBatchProOffer, type BatchLimitAssessment} from '@/lib/batch-offer'
import {emitPricingMicroscope, notifyCheckoutIntent} from '@/lib/pricing-microscope'
import PricingExitSurvey from './PricingExitSurvey'
import config from '@/lib/site-config.json'
import './batch-pricing.css'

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

function measureFixedHeaderBottom(): number {
  const header = document.querySelector('header')
  if (!header) return 0
  const rect = header.getBoundingClientRect()
  if (rect.height <= 0 || rect.bottom <= 0) return 0
  const position = typeof window.getComputedStyle === 'function'
    ? window.getComputedStyle(header).position
    : 'sticky'
  if (position === 'fixed' || position === 'sticky') {
    return rect.top <= 1 ? Math.max(0, rect.bottom) : 0
  }
  return 0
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
      <span className="bp-meter-val">3 loops</span>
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
  const owned = billing.grants.includes('pro')
  const signedIn = !!billing.account
  const viewReportedRef = useRef(false)
  const [funnel] = useState(() => makeProAnchorFunnel({
    surface: 'pricing_pro',
    source: 'pricing_pro',
    allowed,
    emit: (name, props) => track(name, props),
  }))

  useEffect(() => {
    if (!viewReportedRef.current) {
      viewReportedRef.current = true
      emitPricingMicroscope(
        'pricing_view',
        {sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro'},
        {path: '/pricing/'},
      )
    }
  }, [])

  useEffect(() => {
    if (owned) notifyCheckoutIntent()
  }, [owned])

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) funnel.resetOfferOpen()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [funnel])

  return <article className="bp-bay bp-bay-pro" {...proOfferTags}>
    <div className="bp-bay-head">
      <h3>{title}</h3>
      <span className="bp-bay-tag">Sample pack export</span>
    </div>
    <div className="bp-price-row">
      <span className="bp-price-num">$4.99</span>
      <span className="bp-price-terms">paid once in USD · no subscription</span>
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
      <li><CheckIcon /><span>Batch up to <strong>50 loops per ZIP</strong> (up to 64 MB total, 8 MB / 30s per loop)</span></li>
      <li><CheckIcon /><span>Auto-detected, editable <strong>Key &amp; Camelot</strong> tags on every loop</span></li>
      <li><CheckIcon /><span>Custom filename templates like <code>{'{name}_{bpm}BPM_{camelot}_{key}'}</code></span></li>
      <li><CheckIcon /><span>Byte-identical audio copies plus a spreadsheet-ready <code>mapping.csv</code></span></li>
    </ul>
    <div className="bp-bay-action">
      {owned ? <>
        <a href="/batch/#pro" className="ss-primary bp-cta" data-pro-action="open" data-product="pro" {...proOfferTags}>
          Open Pro in Batch Rename
        </a>
        <p className="bp-action-note">Pro is active on your account. 100% browser-local audio.</p>
      </> : <>
        <a href="/batch/#pro" className="ss-primary bp-cta" data-pro-action="nav" data-product="pro" {...proOfferTags}
          onClick={e => {
            if (e.isTrusted && !e.defaultPrevented) {
              funnel.trackOfferOpen()
              notifyCheckoutIntent()
              emitPricingMicroscope(
                'checkout_click',
                {sku: 'pro', surface: 'pricing_pro', source: 'pricing_pro'},
                {path: '/pricing/'},
              )
            }
          }}>
          Unlock 50-Loop Pro — $4.99 once
        </a>
        <p className="bp-action-note">
          {signedIn
            ? 'Opens the Pro panel in Batch Rename so you can check out once via Waffo. Zero audio uploads.'
            : 'Opens the Pro panel in Batch Rename. Sign in with Google to pay once via Waffo or restore a past purchase. Zero audio uploads.'}
        </p>
      </>}
    </div>
  </article>
}

export type BatchProProps = {
  billing: Billing
  demo: boolean
  limitAttempt?: BatchLimitAssessment | null
  exported?: boolean
  proTarget?: boolean
  anchorSeq?: number
  anchorMode?: ProAnchorMode
  collapsed?: boolean
  entrySource?: ProEntrySource
  onDismissFree?: () => void
  onExpandPro?: () => void
}

export function BatchPro({
  billing,
  demo,
  limitAttempt = null,
  exported = false,
  proTarget = false,
  anchorSeq = 0,
  anchorMode = 'passive',
  collapsed = false,
  entrySource = 'direct_batch',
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
  const viewReportedRef = useRef(false)
  const initialExplicitSeqRef = useRef(anchorMode === 'explicit' ? anchorSeq : 0)
  const [opening, setOpening] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const lock = useRef<number | undefined>(undefined)

  useEffect(() => {
    funnel.setSource(entrySource)
  }, [entrySource, funnel])

  useEffect(() => {
    if (!available || demo || collapsed || viewReportedRef.current) return
    viewReportedRef.current = true
    emitPricingMicroscope(
      'pricing_view',
      {sku: 'pro', surface: 'batch_pro', source: entrySource},
      {path: '/batch/'},
    )
  }, [available, demo, collapsed, entrySource])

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

  // Direct #pro arrival, reload, or explicit in-page Pro jump: scroll & focus heading ONCE.
  // Passive/async arrivals never steal focus if the user already focused another control;
  // explicit activations (e.g. clicking/tapping/Enter on "Jump to Pro" or "Review Pro")
  // intentionally move focus to #batch-pro-heading and scroll #pro into view.
  // Subsequent scroll alignment inspects actual viewport rects (header/heading/card/buy)
  // rather than cached document offsets, overriding Chromium compositor scroll restoration
  // and font-swap reflows without ever re-focusing or fighting user input.
  useEffect(() => {
    if (!billing.loaded || !proTarget || collapsed || anchorSeq <= 0 || focusedSeqRef.current === anchorSeq) return
    const el = card.current
    const heading = headingRef.current
    if (!el || !heading) return
    focusedSeqRef.current = anchorSeq
    const effectiveMode: ProAnchorMode =
      anchorMode === 'explicit' && anchorSeq !== initialExplicitSeqRef.current
        ? 'explicit'
        : 'passive'
    if (!shouldActivateProAnchor({
      mode: effectiveMode,
      activeElement: document.activeElement,
      body: document.body,
      documentElement: document.documentElement,
      card: el,
    })) return

    heading.focus({preventScroll: true})

    let cancelled = false
    let rafId = 0
    let followUpRafId = 0
    let settleTimer: number | undefined
    let windowEndTimer: number | undefined
    let adjustments = 0
    const MAX_ADJUSTMENTS = 10

    const canAdjust = () => {
      if (cancelled || !el.isConnected || !heading.isConnected) return false
      return shouldActivateProAnchor({
        mode: 'passive',
        activeElement: document.activeElement,
        body: document.body,
        documentElement: document.documentElement,
        card: el,
      })
    }

    const alignNow = (preferInstant: boolean, outOfFrameOnly = false) => {
      if (!canAdjust() || adjustments >= MAX_ADJUSTMENTS) return false
      const buyEl = el.querySelector<HTMLElement>('[data-pro-action="buy"]')
      const headerBottom = measureFixedHeaderBottom()
      const cardRect = el.getBoundingClientRect()
      const headingRect = heading.getBoundingClientRect()
      const buyRect = buyEl?.getBoundingClientRect() ?? null
      const plan = planProAnchorScroll({
        scrollY: window.scrollY,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
        headerBottom,
        cardRect,
        headingRect,
        buyRect,
      })
      const outOfFrame =
        plan.headingOccludedTop ||
        plan.headingOccludedBottom ||
        cardRect.top < headerBottom + 4 ||
        (buyRect !== null && (buyRect.top < headerBottom || buyRect.bottom > window.innerHeight))
      if (outOfFrameOnly ? !outOfFrame : !plan.needsScroll) return false
      adjustments++
      const instant =
        preferInstant ||
        anchorSeq === 1 ||
        effectiveMode === 'explicit' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({top: plan.targetTop, behavior: instant ? 'instant' : 'smooth'})
      return true
    }

    const scheduleAlign = () => {
      if (cancelled || rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        alignNow(true, true)
      })
    }

    const disarm = () => {
      if (cancelled) return
      cancelled = true
      if (rafId) window.cancelAnimationFrame(rafId)
      if (followUpRafId) window.cancelAnimationFrame(followUpRafId)
      rafId = 0
      followUpRafId = 0
      window.clearTimeout(settleTimer)
      window.clearTimeout(windowEndTimer)
      settleTimer = undefined
      windowEndTimer = undefined
      window.removeEventListener('wheel', disarm, true)
      window.removeEventListener('touchstart', disarm, true)
      window.removeEventListener('pointerdown', disarm, true)
      window.removeEventListener('keydown', disarm, true)
      window.removeEventListener('scroll', onPassiveScroll)
      window.removeEventListener('scrollend', onPassiveScroll)
      window.removeEventListener('load', scheduleAlign)
    }

    const onPassiveScroll = () => {
      if (!canAdjust()) {
        disarm()
        return
      }
      scheduleAlign()
    }

    alignNow(false, false)
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      alignNow(true, true)
      if (cancelled) return
      followUpRafId = window.requestAnimationFrame(() => {
        followUpRafId = 0
        alignNow(true, true)
      })
    })

    window.addEventListener('wheel', disarm, {passive: true, capture: true})
    window.addEventListener('touchstart', disarm, {passive: true, capture: true})
    window.addEventListener('pointerdown', disarm, {passive: true, capture: true})
    window.addEventListener('keydown', disarm, {passive: true, capture: true})

    if (effectiveMode === 'passive') {
      window.addEventListener('scroll', onPassiveScroll, {passive: true})
      window.addEventListener('scrollend', onPassiveScroll, {passive: true})
      if (document.readyState !== 'complete') {
        window.addEventListener('load', scheduleAlign, {once: true})
      }
      document.fonts?.ready?.then(() => {
        if (!cancelled) scheduleAlign()
      }).catch(() => {})
      settleTimer = window.setTimeout(() => {
        settleTimer = undefined
        if (!cancelled) alignNow(true, true)
      }, 250)
      windowEndTimer = window.setTimeout(disarm, 900)
    } else {
      windowEndTimer = window.setTimeout(disarm, 120)
    }

    return disarm
  }, [billing.loaded, proTarget, collapsed, anchorSeq, anchorMode])

  // BFCache return to /batch/#pro: if persisted restore leaves heading occluded, realign
  // from actual rects without stealing focus from another control.
  useEffect(() => {
    if (!billing.loaded || !proTarget || collapsed) return
    let rafId = 0
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      const el = card.current
      const heading = headingRef.current
      if (!el || !heading) return
      if (!shouldActivateProAnchor({
        mode: 'passive',
        activeElement: document.activeElement,
        body: document.body,
        documentElement: document.documentElement,
        card: el,
      })) return
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        if (!el.isConnected || !heading.isConnected) return
        const buyEl = el.querySelector<HTMLElement>('[data-pro-action="buy"]')
        const plan = planProAnchorScroll({
          scrollY: window.scrollY,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          scrollHeight: document.documentElement.scrollHeight,
          headerBottom: measureFixedHeaderBottom(),
          cardRect: el.getBoundingClientRect(),
          headingRect: heading.getBoundingClientRect(),
          buyRect: buyEl?.getBoundingClientRect() ?? null,
        })
        if (plan.headingOccludedTop || plan.headingOccludedBottom) {
          window.scrollTo({top: plan.targetTop, behavior: 'instant'})
        }
      })
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [billing.loaded, proTarget, collapsed])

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

  if (!billing.loaded) {
    const offer = describeBatchProOffer(limitAttempt, exported)
    return <aside
      className={`bp-batch-pro is-loading${proTarget ? ' is-target' : ''}`}
      id="pro"
      ref={card}
      aria-label="LoopBatch Pro — $4.99 one-time"
      data-pro-ssr="true"
    >
      <div className="bp-batch-pro-compare">
        <div className="bp-batch-pro-head">
          <h2>{offer.heading}</h2>
          <p>{offer.body}</p>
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
              <td>Up to 50 loops · 64 MB total</td>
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
        <button type="button" className="ss-primary bp-cta" disabled>
          Checking Pro status…
        </button>
        <p className="bp-buy-note">
          No subscription. Sign in with Google to pay once via Waffo or restore a past purchase.
        </p>
        <noscript>
          <p className="bp-buy-note">
            Enable JavaScript to check out, or <a href="/pricing/">compare Free vs Pro ($4.99 once)</a>.
          </p>
        </noscript>
        <ul className="bp-trust-list" aria-label="Purchase and privacy guarantees">
          <li><ShieldLocalIcon /><span>Zero upload: all audio stays inside your browser</span></li>
          <li><OnceIcon /><span>One-time $4.99 unlock, never a subscription</span></li>
          <li><RestoreIcon /><span>Pay via Waffo or <a href="/api/auth/google/start?returnTo=%2Fbatch%2F" data-shipsite-google-login="true">restore Pro with Google</a></span></li>
        </ul>
      </div>
    </aside>
  }

  if (collapsed) {
    return <aside className="bp-batch-pro-collapsed" id="pro" ref={card} aria-label="LoopBatch Pro">
      <span>Need larger packs? LoopBatch Pro handles up to 50 loops per batch ($4.99 once).</span>
      <button type="button" className="ss-secondary" onClick={onExpandPro}>Review Pro — $4.99 once</button>
    </aside>
  }

  if (!available) {
    return <aside className="bp-batch-unavailable" id="pro" ref={card} role="status">
      <h2 id="batch-pro-heading" ref={headingRef} tabIndex={-1}>LoopBatch Pro is unavailable right now</h2>
      <p>LoopBatch Pro ($4.99 once for up to 50 loops per batch, 64 MB total, Key/Camelot tags, and mapping.csv) is unavailable right now. You can still rename up to 3 loops free.</p>
      {onDismissFree && <div className="bp-batch-unavailable-actions">
        <button type="button" className="bp-free-link" onClick={onDismissFree}>Keep using 3 loops free</button>
      </div>}
    </aside>
  }

  const offer = describeBatchProOffer(limitAttempt, exported)
  return <aside
    className={`bp-batch-pro${offer.highlighted ? ' is-limit-hit' : ''}${proTarget ? ' is-target' : ''}`}
    id="pro"
    ref={card}
    aria-labelledby="batch-pro-heading"
    {...proOfferTags}
  >
    <div className="bp-batch-pro-compare">
      <div className="bp-batch-pro-head">
        <h2 id="batch-pro-heading" ref={headingRef} tabIndex={-1}>{offer.heading}</h2>
        <p>{offer.body}</p>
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
            <td>Up to 50 loops · 64 MB total</td>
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
      <button type="button" className="ss-primary bp-cta" data-pro-action="buy" data-product="pro" {...proOfferTags}
        disabled={opening} onClick={async e => {
          if (!e.isTrusted || e.defaultPrevented || lock.current !== undefined) return
          // Guard the synchronous navigation gap against double-clicks and allow recovery if blocked.
          lock.current = window.setTimeout(reset, 4000)
          setOpening(true)
          setCheckoutError('')
          funnel.trackCtaClick(() => visibleCheckRef.current())
          notifyCheckoutIntent()
          emitPricingMicroscope(
            'checkout_click',
            {sku: 'pro', surface: 'batch_pro', source: entrySource},
            {path: '/batch/'},
          )
          const outcome = await checkout('pro', {silentAlert: true})
          if (outcome === 'storage_blocked') {
            reset()
            setCheckoutError('Checkout requires first-party cookies and tab storage. Enable them for this site and try again.')
            funnel.trackCheckoutError('storage_blocked')
          }
        }}>{opening ? 'Opening account…' : 'Continue with Pro — $4.99 once'}</button>
      <p className="bp-buy-note">
        {signedIn
          ? `No subscription. Pay once via Waffo as ${billing.account!.label}.`
          : 'No subscription. Sign in with Google to pay via Waffo.'}
      </p>
      {checkoutError && <p className="bp-checkout-error" role="alert">{checkoutError}</p>}
      <ul className="bp-trust-list" aria-label="Purchase and privacy guarantees">
        <li><ShieldLocalIcon /><span>Zero upload: all audio stays inside your browser</span></li>
        <li><OnceIcon /><span>One-time $4.99 unlock, never a subscription</span></li>
        {signedIn ? (
          <li><RestoreIcon /><span>Signed in as {billing.account!.label} · <a href="/api/pay/account">Account settings</a></span></li>
        ) : (
          <li><RestoreIcon /><span>Pay via Waffo or <a href="/api/auth/google/start?returnTo=%2Fbatch%2F" data-shipsite-google-login="true">restore Pro with Google</a></span></li>
        )}
      </ul>
      {onDismissFree && <button type="button" className="bp-free-link" onClick={onDismissFree}>Keep using 3 loops free</button>}
    </div>
    <PricingExitSurvey surface="batch_pro" path="/batch/" source="batch_exit_bubble" disabled={!available || demo || collapsed} />
  </aside>
}
