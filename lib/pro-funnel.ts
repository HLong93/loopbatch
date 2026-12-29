// HLO-379: only the two approved Pro placements. A payment redirect is a
// server fact, never inferred from a button, account navigation or return URL.
export type Surface = 'page' | 'panel'
type Hit = {v: 1, surface: Surface} & (
  | {event: 'paywall_impression'}
  | {event: 'paywall_cta_click', cta_kind: 'nav_pricing_click' | 'buy_cta_click'}
)

function post(hit: Hit) {
  void fetch('/_funnel', {
    method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'no-referrer',
    redirect: 'error', keepalive: true, body: JSON.stringify(hit),
  }).catch(() => {})
}

export function makeProTracker(surface: Surface, allowed: () => boolean, send = post) {
  let shown = false, activated = false
  function permitted() {
    try {
      if (typeof window === 'undefined' || allowed() !== true) return false
      const nav = window.navigator as Navigator & {globalPrivacyControl?: boolean, msDoNotTrack?: string}
      const dnt = [nav.doNotTrack, nav.msDoNotTrack, Reflect.get(window, 'doNotTrack')]
      return !nav.globalPrivacyControl && !dnt.some(value => /^(1|yes)$/i.test(String(value)))
    } catch { return false }
  }
  function track(event: Hit['event']) {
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
  return {permitted, track}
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
