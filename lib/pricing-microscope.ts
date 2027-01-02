// HLO-1438: First-party pricing microscope emitter & exit-survey controller.
// Posts directly to /api/events so event names (especially checkout_click)
// are never rewritten by lib/shipsite-funnel.js aliases and never forwarded
// to third-party analytics vendors. Cookie-free, zero PII.
import { isAutomatedClient, isPrivacyOptedOut } from './pro-funnel.ts'

export const PRICING_EVENTS_ENDPOINT = '/api/events'
export const PRICING_EXIT_SURVEY_STORAGE_KEY = 'lb_pricing_exit_survey_v1'
export const EXIT_SURVEY_MIN_DWELL_MS = 15_000
export const CHECKOUT_CLICK_WINDOW_EVENT = 'loopbatch:checkout-click'

export type PricingMicroscopeEventName =
  | 'pricing_view'
  | 'sample_open'
  | 'checkout_click'
  | 'auth_wall_hit'
  | 'waffo_redirect'
  | 'pricing_exit_survey'

export type ExitSurveyReason =
  | 'too_expensive'
  | 'want_sample'
  | 'no_google_login'
  | 'one_time_only'
  | 'just_browsing'

export type MicroscopeSurface =
  | 'pricing_page'
  | 'pricing_pro'
  | 'pricing_sample'
  | 'batch_pro'
  | 'batch_sample'
  | 'pro_card'
  | 'account_checkout'

export type MicroscopeSource =
  | 'pricing_pro'
  | 'pricing_free'
  | 'direct_anchor'
  | 'direct_batch'
  | 'pricing_exit_bubble'
  | 'batch_exit_bubble'
  | 'pro_card'

export type MicroscopeProps = {
  sku?: 'pro'
  surface?: MicroscopeSurface
  source?: MicroscopeSource
  provider?: 'waffo'
  reason?: ExitSurveyReason | 'sign_in_prompt' | 'sign_in_cancelled' | 'sign_in_failed' | 'session_expired' | 'google_script_error'
  probe?: 1
}

export type MicroscopePayload = {
  name: PricingMicroscopeEventName
  path: string
  props: MicroscopeProps
}

const VALID_EXIT_REASONS = new Set<string>([
  'too_expensive',
  'want_sample',
  'no_google_login',
  'one_time_only',
  'just_browsing',
])

const VALID_SURFACES = new Set<string>([
  'pricing_page',
  'pricing_pro',
  'pricing_sample',
  'batch_pro',
  'batch_sample',
  'pro_card',
  'account_checkout',
])

const VALID_SOURCES = new Set<string>([
  'pricing_pro',
  'pricing_free',
  'direct_anchor',
  'direct_batch',
  'pricing_exit_bubble',
  'batch_exit_bubble',
  'pro_card',
])

const VALID_AUTH_REASONS = new Set<string>([
  'sign_in_prompt',
  'sign_in_cancelled',
  'sign_in_failed',
  'session_expired',
  'google_script_error',
])

export const EXIT_SURVEY_OPTIONS: ReadonlyArray<{
  reason: 'too_expensive' | 'want_sample' | 'no_google_login' | 'just_browsing'
  label: string
}> = [
  { reason: 'too_expensive', label: 'Price feels high' },
  { reason: 'want_sample', label: 'Want to see a full sample first' },
  { reason: 'no_google_login', label: "Don't want to sign in first" },
  { reason: 'just_browsing', label: 'Just exploring for now' },
]

type MicroscopeWindow = {
  top?: unknown
  location?: { pathname?: string }
  navigator?: Navigator
  __shipsiteConsent?: boolean
  __shipsiteTest?: boolean
  __shipsiteOwner?: boolean
  dispatchEvent?: (event: Event) => boolean
  sessionStorage?: StorageLike
}

export type StorageLike = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export function canEmitMicroscope(targetWin?: MicroscopeWindow | null): boolean {
  const w = targetWin ?? (typeof window === 'undefined' ? null : (window as unknown as MicroscopeWindow))
  if (!w) return false
  if (w.top !== undefined && w.top !== w) return false
  if (w.__shipsiteConsent === false || w.__shipsiteTest || w.__shipsiteOwner) return false
  if (isPrivacyOptedOut()) return false
  return true
}

export function buildMicroscopePayload(
  name: PricingMicroscopeEventName,
  path: string,
  props: MicroscopeProps = {},
  options: { probe?: boolean } = {},
): MicroscopePayload {
  const clean: MicroscopeProps = {}
  if (props.sku === 'pro') clean.sku = 'pro'
  if (typeof props.surface === 'string' && VALID_SURFACES.has(props.surface)) {
    clean.surface = props.surface
  }
  if (typeof props.source === 'string' && VALID_SOURCES.has(props.source)) {
    clean.source = props.source
  }
  if (props.provider === 'waffo') clean.provider = 'waffo'
  if (name === 'pricing_exit_survey' && typeof props.reason === 'string' && VALID_EXIT_REASONS.has(props.reason)) {
    clean.reason = props.reason
  } else if (name === 'auth_wall_hit' && typeof props.reason === 'string' && VALID_AUTH_REASONS.has(props.reason)) {
    clean.reason = props.reason
  }
  const markProbe = options.probe ?? isAutomatedClient()
  if (markProbe) clean.probe = 1
  return { name, path, props: clean }
}

export type EmitOptions = {
  path?: string
  fetchImpl?: typeof fetch
  allowed?: () => boolean
  probe?: boolean
}

export function emitPricingMicroscope(
  name: PricingMicroscopeEventName,
  props: MicroscopeProps = {},
  options: EmitOptions = {},
): boolean {
  const allow = options.allowed ? options.allowed() : canEmitMicroscope()
  if (!allow) return false
  const fallbackPath = typeof window !== 'undefined' ? window.location.pathname || '/' : '/'
  const path = options.path ?? fallbackPath
  if (!/^\/[a-z0-9/-]*$/.test(path)) return false
  const payload = buildMicroscopePayload(name, path, props, { probe: options.probe })
  const send = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null)
  if (!send) return false
  try {
    void send(PRICING_EVENTS_ENDPOINT, {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {})
    return true
  } catch {
    return false
  }
}

export function notifyCheckoutIntent(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(CHECKOUT_CLICK_WINDOW_EVENT))
    }
  } catch {
    /* Never block checkout navigation. */
  }
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    return window.sessionStorage
  } catch {
    return null
  }
}

function readConsumed(storage: StorageLike | null): boolean {
  if (!storage) return false
  try {
    const val = storage.getItem(PRICING_EXIT_SURVEY_STORAGE_KEY)
    return val === 'shown' || val === 'submitted' || val === 'dismissed'
  } catch {
    return false
  }
}

function writeConsumed(storage: StorageLike | null, value: 'shown' | 'submitted' | 'dismissed'): void {
  if (!storage) return
  try {
    storage.setItem(PRICING_EXIT_SURVEY_STORAGE_KEY, value)
  } catch {
    /* Storage unavailable (private mode / blocked); in-memory cap still applies. */
  }
}

export type ExitSurveyControllerOptions = {
  path: '/pricing/' | '/batch/'
  surface: 'pricing_page' | 'batch_pro'
  source: 'pricing_exit_bubble' | 'batch_exit_bubble'
  minDwellMs?: number
  storage?: StorageLike | null
  emit?: typeof emitPricingMicroscope
}

export type ExitSurveyState = {
  open: boolean
  submitted: boolean
  dismissed: boolean
  consumed: boolean
  checkoutClicked: boolean
}

export function createExitSurveyController(options: ExitSurveyControllerOptions) {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage
  const minDwellMs = options.minDwellMs ?? EXIT_SURVEY_MIN_DWELL_MS
  const emit = options.emit ?? emitPricingMicroscope

  let open = false
  let submitted = false
  let dismissed = false
  let checkoutClicked = false
  let consumed = readConsumed(storage)

  function getState(): ExitSurveyState {
    return { open, submitted, dismissed, consumed, checkoutClicked }
  }

  function canTrigger(elapsedMs: number): boolean {
    return elapsedMs >= minDwellMs && !consumed && !checkoutClicked && !open && !submitted && !dismissed
  }

  function tryTrigger(elapsedMs: number): boolean {
    if (!canTrigger(elapsedMs)) return false
    consumed = true
    open = true
    writeConsumed(storage, 'shown')
    return true
  }

  function markCheckoutClicked(): void {
    checkoutClicked = true
    open = false
  }

  function dismiss(): void {
    open = false
    dismissed = true
    consumed = true
    writeConsumed(storage, 'dismissed')
  }

  function submit(reason: string): boolean {
    if (!VALID_EXIT_REASONS.has(reason)) return false
    if (submitted) return false
    submitted = true
    consumed = true
    writeConsumed(storage, 'submitted')
    emit(
      'pricing_exit_survey',
      {
        sku: 'pro',
        surface: options.surface,
        source: options.source,
        reason: reason as ExitSurveyReason,
      },
      { path: options.path },
    )
    return true
  }

  return {
    getState,
    canTrigger,
    tryTrigger,
    markCheckoutClicked,
    dismiss,
    submit,
  }
}

export function shouldTriggerMobileUpwardExit(input: {
  maxScrollY: number
  currentScrollY: number
  upwardBurstPx: number
}): boolean {
  return input.maxScrollY >= 200 && (input.upwardBurstPx >= 120 || input.currentScrollY <= 80)
}

export const EXIT_SURVEY_CTA_SELECTOR =
  '[data-pro-action="nav"], [data-pro-action="buy"], [data-pro-action="open"]'

export const EXIT_SURVEY_SECONDARY_SELECTOR =
  '.bp-bay-action, .bp-bay-pro .bp-features, main h1, .asf-topbar-meters, .asf-privacy-badge, #ai-set-flow-title, button.ss-primary'

export const EXIT_SURVEY_DESKTOP_MAX_HEIGHT_PX = 118

export type ViewportRect = {
  left: number
  top: number
  right: number
  bottom: number
}

export type ExitSurveySlot = 'bottom-right' | 'top-right' | 'bottom-left' | 'top-left'

export type ExitSurveyPlacement = {
  slot: ExitSurveySlot
  topPx?: number
  bottomPx?: number
  rect: ViewportRect
  overlapsProtected: boolean
  protectedOverlapArea: number
  secondaryOverlapArea: number
}

export function rectOverlapArea(a: ViewportRect, b: ViewportRect, pad = 0): number {
  const left = Math.max(a.left, b.left - pad)
  const right = Math.min(a.right, b.right + pad)
  const top = Math.max(a.top, b.top - pad)
  const bottom = Math.min(a.bottom, b.bottom + pad)
  if (right <= left || bottom <= top) return 0
  return (right - left) * (bottom - top)
}

function isRectInViewport(r: ViewportRect, vw: number, vh: number): boolean {
  return (
    r.right > r.left &&
    r.bottom > r.top &&
    r.right > 0 &&
    r.bottom > 0 &&
    r.left < vw &&
    r.top < vh
  )
}

export function chooseExitSurveySlot(input: {
  viewportWidth: number
  viewportHeight: number
  bubbleWidth: number
  bubbleHeight: number
  headerBottom?: number
  protectedRects?: ReadonlyArray<ViewportRect>
  secondaryRects?: ReadonlyArray<ViewportRect>
  ctaPadding?: number
}): ExitSurveyPlacement {
  const vw = Math.max(1, input.viewportWidth)
  const vh = Math.max(1, input.viewportHeight)
  const isMobile = vw <= 640
  const edge = isMobile ? 12 : 16
  const bw = Math.min(Math.max(1, input.bubbleWidth), Math.max(1, vw - edge * 2))
  const bh = Math.max(1, input.bubbleHeight)
  const ctaPadding = input.ctaPadding ?? 8
  const safeTop = Math.max(edge, Math.ceil(Math.max(0, input.headerBottom ?? 0)) + (isMobile ? 10 : 12))

  const protectedRects = (input.protectedRects ?? []).filter((r) => isRectInViewport(r, vw, vh))
  const secondaryRects = (input.secondaryRects ?? []).filter((r) => isRectInViewport(r, vw, vh))

  type Candidate = {
    slot: ExitSurveySlot
    topPx?: number
    bottomPx?: number
    rect: ViewportRect
    pref: number
  }

  const rightLeft = isMobile ? edge : Math.max(edge, vw - edge - bw)
  const bottomTop = Math.max(safeTop, vh - edge - bh)

  const candidates: Candidate[] = [
    {
      slot: 'bottom-right',
      bottomPx: edge,
      rect: { left: rightLeft, top: bottomTop, right: rightLeft + bw, bottom: bottomTop + bh },
      pref: 0,
    },
    {
      slot: 'top-right',
      topPx: safeTop,
      rect: { left: rightLeft, top: safeTop, right: rightLeft + bw, bottom: safeTop + bh },
      pref: 1,
    },
  ]

  if (!isMobile) {
    // If a lower-right secondary element (e.g. AI DJ Set-Flow badge on /batch/#pro)
    // collides with bottom-right while top-right is occupied by the Pro CTA, offer a
    // gently raised bottom-right anchor sitting cleanly above that lower-right badge.
    const brRect = candidates[0].rect
    const collidingBottomSecondary = secondaryRects.filter((r) => rectOverlapArea(brRect, r, 4) > 0)
    if (collidingBottomSecondary.length > 0) {
      const highestTop = Math.min(...collidingBottomSecondary.map((r) => r.top))
      const raisedTop = Math.floor(highestTop - 12 - bh)
      const raisedBottomPx = Math.round(vh - (raisedTop + bh))
      if (raisedTop >= safeTop && raisedBottomPx > edge && raisedTop + bh <= vh - edge) {
        candidates.push({
          slot: 'bottom-right',
          bottomPx: raisedBottomPx,
          rect: { left: rightLeft, top: raisedTop, right: rightLeft + bw, bottom: raisedTop + bh },
          pref: 1.5,
        })
      }
    }

    candidates.push(
      {
        slot: 'bottom-left',
        bottomPx: edge,
        rect: { left: edge, top: bottomTop, right: edge + bw, bottom: bottomTop + bh },
        pref: 2,
      },
      {
        slot: 'top-left',
        topPx: safeTop,
        rect: { left: edge, top: safeTop, right: edge + bw, bottom: safeTop + bh },
        pref: 3,
      },
    )
  }

  const scored = candidates.map((cand) => {
    const rawProtected = protectedRects.reduce((sum, r) => sum + rectOverlapArea(cand.rect, r, 0), 0)
    const paddedProtected = protectedRects.reduce(
      (sum, r) => sum + rectOverlapArea(cand.rect, r, ctaPadding),
      0,
    )
    const secondaryArea = secondaryRects.reduce((sum, r) => sum + rectOverlapArea(cand.rect, r, 4), 0)
    return {
      cand,
      rawProtected,
      paddedProtected,
      secondaryArea,
    }
  })

  scored.sort((a, b) => {
    if ((a.rawProtected > 0) !== (b.rawProtected > 0)) return a.rawProtected > 0 ? 1 : -1
    if (a.rawProtected !== b.rawProtected) return a.rawProtected - b.rawProtected
    if ((a.paddedProtected > 0) !== (b.paddedProtected > 0)) return a.paddedProtected > 0 ? 1 : -1
    if (a.paddedProtected !== b.paddedProtected) return a.paddedProtected - b.paddedProtected
    if (a.secondaryArea !== b.secondaryArea) return a.secondaryArea - b.secondaryArea
    return a.cand.pref - b.cand.pref
  })

  const best = scored[0]
  return {
    slot: best.cand.slot,
    topPx: best.cand.topPx,
    bottomPx: best.cand.bottomPx,
    rect: best.cand.rect,
    overlapsProtected: best.rawProtected > 0,
    protectedOverlapArea: best.rawProtected,
    secondaryOverlapArea: best.secondaryArea,
  }
}
