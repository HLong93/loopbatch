'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import {
  CHECKOUT_CLICK_WINDOW_EVENT,
  EXIT_SURVEY_CTA_SELECTOR,
  EXIT_SURVEY_OPTIONS,
  EXIT_SURVEY_SECONDARY_SELECTOR,
  chooseExitSurveySlot,
  createExitSurveyController,
  shouldTriggerMobileUpwardExit,
  type ExitSurveyPlacement,
  type ExitSurveyReason,
  type ViewportRect,
} from '@/lib/pricing-microscope'

export type PricingExitSurveyProps = {
  surface: 'pricing_page' | 'batch_pro'
  path: '/pricing/' | '/batch/'
  source?: 'pricing_exit_bubble' | 'batch_exit_bubble'
  disabled?: boolean
}

function measureHeaderBottom(): number {
  const header = document.querySelector('header')
  if (!header) return 0
  const rect = header.getBoundingClientRect()
  if (rect.height <= 0 || rect.bottom <= 0) return 0
  const pos = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(header).position : 'sticky'
  return pos === 'fixed' || pos === 'sticky' ? (rect.top <= 1 ? Math.max(0, rect.bottom) : 0) : 0
}

function collectVisibleRects(selector: string): ViewportRect[] {
  const rects: ViewportRect[] = []
  const nodes = document.querySelectorAll<HTMLElement>(selector)
  for (const node of nodes) {
    const r = node.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) continue
    rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })
  }
  return rects
}

function computeDomPlacement(asideEl: HTMLElement | null): ExitSurveyPlacement {
  const vw = window.innerWidth || 1280
  const vh = window.innerHeight || 720
  const isMobile = vw <= 640
  const measured = asideEl?.getBoundingClientRect()
  const bubbleWidth = measured && measured.width > 0 ? measured.width : isMobile ? vw - 24 : Math.min(396, vw - 32)
  const bubbleHeight = measured && measured.height > 0 ? measured.height : isMobile ? 164 : 108
  return chooseExitSurveySlot({
    viewportWidth: vw,
    viewportHeight: vh,
    bubbleWidth,
    bubbleHeight,
    headerBottom: measureHeaderBottom(),
    protectedRects: collectVisibleRects(EXIT_SURVEY_CTA_SELECTOR),
    secondaryRects: collectVisibleRects(EXIT_SURVEY_SECONDARY_SELECTOR),
  })
}

export default function PricingExitSurvey({
  surface,
  path,
  source,
  disabled = false,
}: PricingExitSurveyProps) {
  const resolvedSource = source ?? (surface === 'pricing_page' ? 'pricing_exit_bubble' : 'batch_exit_bubble')
  const controllerRef = useRef<ReturnType<typeof createExitSurveyController> | null>(null)
  const asideRef = useRef<HTMLElement | null>(null)
  const mountedAtRef = useRef<number>(0)
  const hideTimerRef = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [placement, setPlacement] = useState<Pick<ExitSurveyPlacement, 'slot' | 'topPx' | 'bottomPx'>>({
    slot: 'bottom-right',
    bottomPx: 16,
  })

  if (!controllerRef.current && typeof window !== 'undefined') {
    controllerRef.current = createExitSurveyController({
      path,
      surface,
      source: resolvedSource,
    })
  }

  const updatePlacement = useCallback(() => {
    if (typeof window === 'undefined') return
    const next = computeDomPlacement(asideRef.current)
    setPlacement((prev) =>
      prev.slot === next.slot && prev.topPx === next.topPx && prev.bottomPx === next.bottomPx
        ? prev
        : { slot: next.slot, topPx: next.topPx, bottomPx: next.bottomPx },
    )
  }, [])

  useEffect(() => {
    mountedAtRef.current = Date.now()
    if (!controllerRef.current) {
      controllerRef.current = createExitSurveyController({
        path,
        surface,
        source: resolvedSource,
      })
    }
    const controller = controllerRef.current

    const onCheckoutClick = () => {
      controller.markCheckoutClicked()
      setOpen(false)
    }

    window.addEventListener(CHECKOUT_CLICK_WINDOW_EVENT, onCheckoutClick)
    if (disabled) {
      setOpen(false)
      return () => {
        window.removeEventListener(CHECKOUT_CLICK_WINDOW_EVENT, onCheckoutClick)
        window.clearTimeout(hideTimerRef.current)
      }
    }

    const trigger = () => {
      const elapsed = Date.now() - mountedAtRef.current
      if (controller.tryTrigger(elapsed)) {
        const initial = computeDomPlacement(null)
        setPlacement({ slot: initial.slot, topPx: initial.topPx, bottomPx: initial.bottomPx })
        setOpen(true)
      }
    }

    const onMouseOut = (event: MouseEvent) => {
      if (!event.relatedTarget && event.clientY <= 12) trigger()
    }

    const onMouseLeave = (event: MouseEvent) => {
      if (event.clientY <= 12) trigger()
    }

    let maxScrollY = window.scrollY || 0
    let lastScrollY = maxScrollY
    let upwardBurstPx = 0

    const onScroll = () => {
      const currentScrollY = window.scrollY || 0
      if (currentScrollY > maxScrollY) maxScrollY = currentScrollY
      if (currentScrollY < lastScrollY) {
        upwardBurstPx += lastScrollY - currentScrollY
        if (shouldTriggerMobileUpwardExit({ maxScrollY, currentScrollY, upwardBurstPx })) {
          trigger()
        }
      } else if (currentScrollY > lastScrollY) {
        upwardBurstPx = 0
      }
      lastScrollY = currentScrollY
    }

    document.addEventListener('mouseout', onMouseOut)
    document.addEventListener('mouseleave', onMouseLeave)
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      window.removeEventListener(CHECKOUT_CLICK_WINDOW_EVENT, onCheckoutClick)
      document.removeEventListener('mouseout', onMouseOut)
      document.removeEventListener('mouseleave', onMouseLeave)
      window.removeEventListener('scroll', onScroll)
      window.clearTimeout(hideTimerRef.current)
    }
  }, [disabled, path, resolvedSource, surface])

  useLayoutEffect(() => {
    if (!open || disabled) return
    updatePlacement()
    let rafId = 0
    const schedule = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        updatePlacement()
      })
    }
    window.addEventListener('resize', schedule, { passive: true })
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule)
    }
  }, [disabled, open, submitted, updatePlacement])

  if (!open || disabled) return null

  const handleDismiss = () => {
    window.clearTimeout(hideTimerRef.current)
    controllerRef.current?.dismiss()
    setOpen(false)
  }

  const handlePick = (reason: ExitSurveyReason) => {
    const ok = controllerRef.current?.submit(reason)
    if (!ok) return
    setSubmitted(true)
    hideTimerRef.current = window.setTimeout(() => {
      setOpen(false)
    }, 1600)
  }

  const slotStyle: CSSProperties & Record<string, string> = {}
  if (typeof placement.topPx === 'number') {
    slotStyle['--bp-exit-top'] = `${placement.topPx}px`
  }
  if (typeof placement.bottomPx === 'number') {
    slotStyle['--bp-exit-bottom'] = `${placement.bottomPx}px`
  }

  return (
    <aside
      ref={asideRef}
      className={`bp-exit-survey is-slot-${placement.slot}`}
      data-exit-slot={placement.slot}
      style={slotStyle}
      role="region"
      aria-label="Quick 1-tap question"
    >
      <div className="bp-exit-head">
        <p className="bp-exit-title">Quick 1-tap question: What held you back?</p>
        <button type="button" className="bp-exit-close" aria-label="Dismiss question" onClick={handleDismiss}>
          ×
        </button>
      </div>
      {submitted ? (
        <p className="bp-exit-thanks" role="status">Thanks — noted!</p>
      ) : (
        <div className="bp-exit-pills">
          {EXIT_SURVEY_OPTIONS.map((opt) => (
            <button
              key={opt.reason}
              type="button"
              className="bp-exit-pill"
              data-exit-reason={opt.reason}
              onClick={() => handlePick(opt.reason)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}
