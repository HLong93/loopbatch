'use client'
import { useEffect, useRef, useState } from 'react'
import {
  CHECKOUT_CLICK_WINDOW_EVENT,
  EXIT_SURVEY_OPTIONS,
  createExitSurveyController,
  shouldTriggerMobileUpwardExit,
  type ExitSurveyReason,
} from '@/lib/pricing-microscope'

export type PricingExitSurveyProps = {
  surface: 'pricing_page' | 'batch_pro'
  path: '/pricing/' | '/batch/'
  source?: 'pricing_exit_bubble' | 'batch_exit_bubble'
  disabled?: boolean
}

export default function PricingExitSurvey({
  surface,
  path,
  source,
  disabled = false,
}: PricingExitSurveyProps) {
  const resolvedSource = source ?? (surface === 'pricing_page' ? 'pricing_exit_bubble' : 'batch_exit_bubble')
  const controllerRef = useRef<ReturnType<typeof createExitSurveyController> | null>(null)
  const mountedAtRef = useRef<number>(0)
  const hideTimerRef = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  if (!controllerRef.current && typeof window !== 'undefined') {
    controllerRef.current = createExitSurveyController({
      path,
      surface,
      source: resolvedSource,
    })
  }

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

  return (
    <aside className="bp-exit-survey" role="region" aria-label="Quick 1-tap question">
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
