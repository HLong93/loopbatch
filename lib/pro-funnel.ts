// HLO-379 & HLO-680: keep Pro offer navigation, verified visibility, and real
// purchase clicks strictly separated. Checkout creation is a server fact, never
// inferred from a button, account navigation, or return URL.
export type Surface = 'page' | 'panel'
export type ProSurface = 'pricing_pro' | 'batch_pro' | 'account_checkout'
export type ProEntrySource = 'pricing_pro' | 'pricing_free' | 'direct_anchor' | 'direct_batch'
export type ProAnchorMode = 'passive' | 'explicit'
export type ProCheckoutErrorReason =
  | 'storage_blocked'
  | 'already_owned'
  | 'account_changed'
  | 'not_ready'
  | 'invalid_checkout'
  | 'temporarily_unavailable'
  | 'invalid_redirect'
  | 'receipt_unconfirmed'
  | 'network_error'

export const PRO_ANCHOR_VARIANT = 'lb_pro_anchor_v1'
export const PRO_OFFER_ID = 'pro'
export const PRO_PLAN_ID = 'pro'

// Boolean-only marker stored on the current browser history entry (history.state)
// so reloading or pressing browser Back to the same entry never double-counts
// paywall_shown, while a fresh /pricing/ -> /batch/#pro navigation creates a new
// history entry and is still counted. No tracking ID, cookie, or storage is used.
export const ENTRY_PAYWALL_SHOWN_KEY = '__lbProPaywallShown'

function readEntryPaywallShown(): boolean {
  try {
    if (typeof window === 'undefined') return false
    const state = window.history?.state
    return Boolean(state && typeof state === 'object' && Reflect.get(state, ENTRY_PAYWALL_SHOWN_KEY) === true)
  } catch {
    return false
  }
}

function markEntryPaywallShown(): void {
  try {
    if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') return
    const current = window.history.state
    if (current && typeof current === 'object' && Reflect.get(current, ENTRY_PAYWALL_SHOWN_KEY) === true) return
    const base = current && typeof current === 'object' && !Array.isArray(current) ? current : {}
    window.history.replaceState({...base, [ENTRY_PAYWALL_SHOWN_KEY]: true}, '')
  } catch {
    /* History state is best-effort and must never interrupt viewing or checkout. */
  }
}

type Hit = {v: 1, surface: Surface} & (
  | {event: 'paywall_impression'}
  | {event: 'paywall_cta_click', cta_kind: 'nav_pricing_click' | 'buy_cta_click'}
)

type EventProps = Record<string, string | number | boolean>
type Emit = (name: string, props: EventProps) => void

function post(hit: Hit) {
  void fetch('/_funnel', {
    method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', keepalive: true, body: JSON.stringify(hit),
  }).catch(() => {})
}

export function isPrivacyOptedOut(): boolean {
  try {
    if (typeof window === 'undefined') return true
    const nav = window.navigator as Navigator & {globalPrivacyControl?: boolean, msDoNotTrack?: string}
    const dnt = [nav.doNotTrack, nav.msDoNotTrack, Reflect.get(window, 'doNotTrack')]
    return !!nav.globalPrivacyControl || dnt.some(value => /^(1|yes)$/i.test(String(value)))
  } catch {
    return true
  }
}

export function isAutomatedClient(): boolean {
  try {
    if (typeof window === 'undefined') return false
    const nav = window.navigator
    return !!nav.webdriver || /bot\b|headless|crawler|spider|lighthouse|playwright/i.test(nav.userAgent || '')
  } catch {
    return false
  }
}

export function resolveBatchEntrySource(
  loc?: {hash?: string; origin?: string},
  referrer?: string,
): ProEntrySource {
  const hash = loc?.hash ?? (typeof window !== 'undefined' ? window.location.hash : '')
  const origin = loc?.origin ?? (typeof window !== 'undefined' ? window.location.origin : '')
  const ref = referrer ?? (typeof document !== 'undefined' ? document.referrer : '')
  let fromPricing = false
  if (ref && origin) {
    try {
      const parsed = new URL(ref)
      fromPricing = parsed.origin === origin && /^\/pricing\/?$/.test(parsed.pathname)
    } catch {
      fromPricing = false
    }
  }
  if (fromPricing) return hash === '#pro' ? 'pricing_pro' : 'pricing_free'
  return hash === '#pro' ? 'direct_anchor' : 'direct_batch'
}

export function shouldActivateProAnchor(options: {
  mode: ProAnchorMode
  activeElement: Element | null
  body: Element | null
  documentElement: Element | null
  card: Pick<Element, 'contains'>
}): boolean {
  if (options.mode === 'explicit') return true
  const {activeElement, body, documentElement, card} = options
  if (activeElement === null || activeElement === body || activeElement === documentElement) return true
  return card.contains(activeElement)
}

export type ViewportRect = {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

export type ProAnchorGeometryInput = {
  scrollY: number
  viewportWidth: number
  viewportHeight: number
  scrollHeight: number
  headerBottom: number
  cardRect: Pick<ViewportRect, 'top' | 'bottom' | 'height'>
  headingRect: ViewportRect
  buyRect?: Pick<ViewportRect, 'top' | 'bottom'> | null
}

export type ProAnchorScrollPlan = {
  targetTop: number
  headingOccludedTop: boolean
  headingOccludedBottom: boolean
  headingClippedHorizontally: boolean
  scrollDrifted: boolean
  needsScroll: boolean
}

export function planProAnchorScroll(input: ProAnchorGeometryInput): ProAnchorScrollPlan {
  const headerBottom = Math.max(0, input.headerBottom)
  const maxScrollY = Math.max(0, input.scrollHeight - input.viewportHeight)
  const cardDocTop = input.scrollY + input.cardRect.top
  const headingDocTop = input.scrollY + input.headingRect.top
  const headingDocBottom = input.scrollY + input.headingRect.bottom

  const cardGap = 16
  const minHeadingGap = 8
  const minHeadingClearance = 2
  const maxTopComfort = Math.max(0, headingDocTop - headerBottom - minHeadingGap)
  const maxTopClear = Math.max(0, headingDocTop - headerBottom - minHeadingClearance)

  let top = Math.min(Math.max(0, cardDocTop - headerBottom - cardGap), maxTopComfort)

  if (input.buyRect) {
    const buyDocBottom = input.scrollY + input.buyRect.bottom
    const margin = 16
    const buyBottomAfterScroll = buyDocBottom - top
    if (buyBottomAfterScroll > input.viewportHeight - margin) {
      const needed = buyBottomAfterScroll - (input.viewportHeight - margin)
      const maxShiftByCard = Math.max(0, input.cardRect.height * 0.38)
      const maxShiftKeepingHeadingClear = Math.max(0, maxTopClear - top)
      top += Math.min(needed, maxShiftByCard, maxShiftKeepingHeadingClear)
    }
  }

  const headingBottomAfterScroll = headingDocBottom - top
  if (headingBottomAfterScroll > input.viewportHeight - minHeadingGap) {
    const raiseForBottom = headingDocBottom - (input.viewportHeight - minHeadingGap)
    const hardMaxTopForHeading = Math.max(0, headingDocTop - headerBottom)
    top = Math.min(Math.max(top, raiseForBottom), hardMaxTopForHeading)
  }

  const targetTop = Math.floor(Math.max(0, Math.min(top, maxScrollY)))
  const headingOccludedTop = input.headingRect.top < headerBottom
  const headingOccludedBottom = input.headingRect.bottom > input.viewportHeight
  const headingClippedHorizontally =
    input.headingRect.width <= 0 ||
    input.headingRect.height <= 0 ||
    input.headingRect.left < 0 ||
    input.headingRect.right > input.viewportWidth
  const scrollDrifted = Math.abs(input.scrollY - targetTop) >= 2
  const needsScroll = headingOccludedTop || headingOccludedBottom || scrollDrifted

  return {
    targetTop,
    headingOccludedTop,
    headingOccludedBottom,
    headingClippedHorizontally,
    scrollDrifted,
    needsScroll,
  }
}

export function elementVisibleRatio(el: HTMLElement, headerHeight = 0): number {
  if (!el.isConnected || el.closest?.('[hidden],[aria-hidden=true]')) return 0
  if (el.checkVisibility && !el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})) return 0
  const rect = el.getBoundingClientRect?.()
  if (!rect || rect.width <= 0 || rect.height <= 0) return 0
  const vh = typeof window !== 'undefined' ? window.innerHeight : 0
  const vw = typeof window !== 'undefined' ? window.innerWidth : 0
  if (vh <= 0 || vw <= 0) return 0
  const top = Math.max(headerHeight, rect.top)
  const bottom = Math.min(vh, rect.bottom)
  const left = Math.max(0, rect.left)
  const right = Math.min(vw, rect.right)
  const visibleArea = Math.max(0, bottom - top) * Math.max(0, right - left)
  return visibleArea / (rect.width * rect.height)
}

export function isOfferElementVisible(card: HTMLElement, control: HTMLElement): boolean {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return false
  if (control.matches?.(':disabled,[aria-disabled=true]')) return false
  const header = document.querySelector?.('header')?.getBoundingClientRect().height ?? 0
  return elementVisibleRatio(card, header) >= 0.5 && elementVisibleRatio(control, header) >= 0.5
}

export function makeProAnchorFunnel(options: {
  surface: 'pricing_pro' | 'batch_pro'
  source: ProEntrySource
  allowed: () => boolean
  emit: Emit
}) {
  const {surface, allowed, emit} = options
  const persistShown = surface === 'batch_pro'
  let currentSource: ProEntrySource = options.source
  let opened = false
  let shown = persistShown && readEntryPaywallShown()
  let activated = false

  function hasShown(): boolean {
    if (!shown && persistShown && readEntryPaywallShown()) shown = true
    return shown
  }

  function permitted(): boolean {
    try {
      if (typeof window === 'undefined' || allowed() !== true) return false
      return !isPrivacyOptedOut()
    } catch {
      return false
    }
  }

  function baseProps(): EventProps {
    const props: EventProps = {
      surface,
      moment: 'page',
      offer_id: PRO_OFFER_ID,
      variant: PRO_ANCHOR_VARIANT,
      source: currentSource,
    }
    if (isAutomatedClient()) props.probe = 1
    return props
  }

  function setSource(next: ProEntrySource) {
    currentSource = next
  }

  function resetOfferOpen() {
    opened = false
  }

  function trackOfferOpen(): boolean {
    if (surface !== 'pricing_pro' || opened || !permitted()) return false
    opened = true
    try {
      emit('offer_open', baseProps())
      return true
    } catch {
      return false
    }
  }

  function trackPaywallShown(): boolean {
    if (surface !== 'batch_pro' || hasShown() || !permitted()) return false
    shown = true
    markEntryPaywallShown()
    try {
      emit('paywall_shown', baseProps())
      return true
    } catch {
      return false
    }
  }

  function trackCtaClick(cardVisibleNow?: () => boolean): boolean {
    if (surface !== 'batch_pro' || activated || !permitted()) return false
    // Backfill one paywall_shown if the card is genuinely visible on a fast click.
    if (!hasShown() && cardVisibleNow?.() === true) {
      shown = true
      markEntryPaywallShown()
      try {
        emit('paywall_shown', baseProps())
      } catch {
        /* Measurement must never block checkout navigation. */
      }
    }
    activated = true
    try {
      emit('cta_click', {...baseProps(), plan_id: PRO_PLAN_ID})
      return true
    } catch {
      return false
    }
  }

  function trackCheckoutError(reason: ProCheckoutErrorReason): boolean {
    if (!permitted()) return false
    try {
      emit('checkout_error', {...baseProps(), plan_id: PRO_PLAN_ID, reason})
      return true
    } catch {
      return false
    }
  }

  return {
    permitted,
    setSource,
    resetOfferOpen,
    trackOfferOpen,
    trackPaywallShown,
    trackCtaClick,
    trackCheckoutError,
    hasShown,
    hasActivated: () => activated,
  }
}

export function watchProVisibility(
  card: HTMLElement,
  control: HTMLElement,
  funnel: ReturnType<typeof makeProAnchorFunnel>,
) {
  const visible = new Set<Element>()
  let timer: number | undefined

  function reset() {
    window.clearTimeout(timer)
    timer = undefined
  }

  function eligible() {
    return document.visibilityState === 'visible' && funnel.permitted() && visible.size === 2 &&
      !control.matches(':disabled,[aria-disabled=true]') && [card, control].every(el =>
        el.isConnected && !el.closest('[hidden],[aria-hidden=true]') &&
        (el.checkVisibility?.({checkOpacity: true, checkVisibilityCSS: true}) ?? true))
  }

  function isVisibleNow() {
    if (visible.size === 2 && eligible()) return true
    return funnel.permitted() && isOfferElementVisible(card, control)
  }

  if (typeof IntersectionObserver !== 'function' || funnel.hasShown()) {
    return {stop: () => {}, isVisibleNow}
  }

  function update(entries: IntersectionObserverEntry[] = []) {
    if (funnel.hasShown()) {
      reset()
      observer.disconnect()
      visible.clear()
      return
    }
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) visible.add(entry.target)
      else { visible.delete(entry.target); reset() }
    }
    if (!eligible()) return reset()
    if (timer !== undefined) return
    const scheduled = timer = window.setTimeout(() => {
      const pending = observer.takeRecords()
      if (pending.length) update(pending)
      if (timer !== scheduled) return
      if (!eligible()) return reset()
      funnel.trackPaywallShown()
      observer.disconnect()
      visible.clear()
    }, 1000)
  }

  const header = document.querySelector?.('header')?.getBoundingClientRect().height ?? 0
  const observer = new IntersectionObserver(update, {threshold: 0.5, rootMargin: `-${header}px 0px 0px`})
  const refresh = () => { reset(); update() }
  observer.observe(card)
  observer.observe(control)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('storage', refresh)
  window.addEventListener('shipsite:analytics-consent', refresh)
  window.addEventListener('pagehide', reset)
  window.addEventListener('pageshow', refresh)

  return {
    isVisibleNow,
    stop: () => {
      reset()
      observer.disconnect()
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('shipsite:analytics-consent', refresh)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('pageshow', refresh)
    },
  }
}

// Legacy HLO-379 tracker exports retained for backward compatibility.
export function makeProTracker(surface: Surface, allowed: () => boolean, send = post) {
  let shown = false, activated = false
  function permitted() {
    try {
      if (typeof window === 'undefined' || allowed() !== true) return false
      return !isPrivacyOptedOut()
    } catch { return false }
  }
  function trackHit(event: Hit['event']) {
    if (!permitted() || (surface !== 'page' && surface !== 'panel')) return
    try {
      if (event === 'paywall_impression' && !shown && !activated) {
        shown = true
        send({v: 1, event, surface})
      } else if (event === 'paywall_cta_click' && !activated) {
        activated = true
        send({v: 1, event, surface, cta_kind: surface === 'page' ? 'nav_pricing_click' : 'buy_cta_click'})
      }
    } catch { /* A failed measurement is never retried or allowed to block an action. */ }
  }
  return {permitted, track: trackHit}
}

// Require *both* the offer and its enabled control, not just a visible heading.
export function watchProOffer(card: HTMLElement, control: HTMLElement, tracker: ReturnType<typeof makeProTracker>) {
  if (typeof IntersectionObserver !== 'function') return
  const visible = new Set<Element>()
  let timer: number | undefined
  function reset() {
    window.clearTimeout(timer)
    timer = undefined
  }
  function eligible() {
    return document.visibilityState === 'visible' && tracker.permitted() && visible.size === 2 &&
      !control.matches(':disabled,[aria-disabled=true]') && [card, control].every(el =>
        el.isConnected && !el.closest('[hidden],[aria-hidden=true]') &&
        (el.checkVisibility?.({checkOpacity: true, checkVisibilityCSS: true}) ?? true))
  }
  function update(entries: IntersectionObserverEntry[] = []) {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) visible.add(entry.target)
      else { visible.delete(entry.target); reset() }
    }
    if (!eligible()) return reset()
    if (timer !== undefined) return
    const scheduled = timer = window.setTimeout(() => {
      const pending = observer.takeRecords()
      if (pending.length) update(pending)
      if (timer !== scheduled) return
      if (!eligible()) return reset()
      tracker.track('paywall_impression')
      observer.disconnect()
      visible.clear()
    }, 1000)
  }
  // The sticky site header obscures the top of the viewport.
  const header = document.querySelector?.('header')?.getBoundingClientRect().height ?? 0
  const observer = new IntersectionObserver(update, {threshold: 0.5, rootMargin: `-${header}px 0px 0px`})
  const refresh = () => { reset(); update() }
  observer.observe(card)
  observer.observe(control)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('storage', refresh)
  window.addEventListener('shipsite:analytics-consent', refresh)
  window.addEventListener('pagehide', reset)
  window.addEventListener('pageshow', refresh)
  return () => {
    reset()
    observer.disconnect()
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('storage', refresh)
    window.removeEventListener('shipsite:analytics-consent', refresh)
    window.removeEventListener('pagehide', reset)
    window.removeEventListener('pageshow', refresh)
  }
}
