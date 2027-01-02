'use client'
import { useEffect, useId, useRef, useState } from 'react'

export type EmailReportTrackSummary = {
  original: string
  filename: string
  bpm: number
  confirmed?: boolean
}

export type EmailReportSourcePath =
  | '/'
  | '/batch/'
  | '/pitch-shift-bpm-calculator/'
  | '/tempo-change-calculator/'
  | '/half-time-double-time/'
  | '/metronome/'
  | '/ableton-find-bpm-of-clip/'
  | '/vs-tunebat/'
  | '/mp3-bpm-calculator/'

export type EmailReportCardProps = {
  sourcePath: EmailReportSourcePath
  tracks?: EmailReportTrackSummary[]
  pattern?: string
  cheatSheetMode?: boolean
  tag?: string
  heading?: string
  intro?: string
  submitLabel?: string
}

export type EmailReportPayload = {
  email: string
  website: string
  sourcePath: EmailReportSourcePath
  marketingOptIn: boolean
  summary: {
    sourcePath: EmailReportSourcePath
    pattern: string
    checklistOnly: boolean
    trackCount: number
    tracks: EmailReportTrackSummary[]
  }
}

export type EmailReportStatus = {
  kind: 'ok' | 'unsent' | 'error'
  text: string
}

export const UNSENT_STATUS_MESSAGE =
  "Your request was saved, but the email wasn't sent yet. Copy your checklist below."

export const SENT_STATUS_MESSAGE =
  'Sent! Check your inbox for your LoopBatch BPM/Key checklist & summary.'

export const CHECKLIST_STEPS = [
  '1. Confirm half-time vs double-time against your DAW bar grid before renaming.',
  '2. Keep filenames collision-safe ({name}_{bpm}BPM) so repeated stems never overwrite each other.',
  '3. For full 50-loop packs with Key, Camelot codes, and mapping.csv, open https://audiobpmcalculator.com/batch/',
] as const

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function buildEmailReportPayload({
  email,
  website,
  sourcePath,
  marketingOptIn,
  checklistOnly,
  pattern,
  tracks = [],
}: {
  email: string
  website: string
  sourcePath: EmailReportSourcePath
  marketingOptIn: boolean
  checklistOnly: boolean
  pattern?: string
  tracks?: EmailReportTrackSummary[]
}): EmailReportPayload {
  const includedTracks = checklistOnly
    ? []
    : tracks.slice(0, 50).map((t) => ({
        original: t.original,
        filename: t.filename,
        bpm: t.bpm,
        confirmed: Boolean(t.confirmed),
      }))
  return {
    email: email.trim(),
    website,
    sourcePath,
    marketingOptIn,
    summary: {
      sourcePath,
      pattern: pattern || 'suffix',
      checklistOnly,
      trackCount: includedTracks.length,
      tracks: includedTracks,
    },
  }
}

export function formatEmailReportOutcome(emailed: boolean): EmailReportStatus {
  return emailed
    ? { kind: 'ok', text: SENT_STATUS_MESSAGE }
    : { kind: 'unsent', text: UNSENT_STATUS_MESSAGE }
}

export function buildLocalChecklistText({
  sourcePath,
  tracks = [],
  checklistOnly = false,
}: {
  sourcePath: EmailReportSourcePath
  tracks?: EmailReportTrackSummary[]
  checklistOnly?: boolean
}): string {
  const lines: string[] = [
    'Your LoopBatch BPM & Key Batch Checklist',
    '',
    ...CHECKLIST_STEPS,
  ]
  const included = checklistOnly ? [] : tracks.slice(0, 50)
  if (included.length > 0) {
    lines.push('', `Session summary (${included.length} loop${included.length === 1 ? '' : 's'} from ${sourcePath}):`)
    for (const item of included) {
      const orig = typeof item.original === 'string' ? item.original.slice(0, 120) : ''
      const out = typeof item.filename === 'string' ? item.filename.slice(0, 120) : ''
      const bpm = Number.isFinite(Number(item.bpm)) ? `${Number(item.bpm)} BPM` : ''
      if (orig || out) {
        lines.push(`- ${orig}${out ? ` -> ${out}` : ''}${bpm ? ` (${bpm})` : ''}`)
      }
    }
  }
  lines.push('', 'Audio stays locally in your browser — LoopBatch never uploads your audio files.')
  return lines.join('\n')
}

export default function EmailReportCard({
  sourcePath,
  tracks = [],
  pattern,
  cheatSheetMode = false,
  tag: tagProp,
  heading: headingProp,
  intro: introProp,
  submitLabel: submitLabelProp,
}: EmailReportCardProps) {
  const emailId = useId()
  const checklistOnlyId = useId()
  const optInId = useId()
  const hpId = useId()
  const copyTimerRef = useRef<number | null>(null)
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [checklistOnly, setChecklistOnly] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<EmailReportStatus | null>(null)
  const [showFallback, setShowFallback] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const trackCount = tracks.length
  const loopWord = trackCount === 1 ? 'track filename & BPM' : 'track filenames & BPMs'
  const cardTag = tagProp ?? (cheatSheetMode ? 'FREE DAW CHEAT SHEET' : 'LOCAL WORKFLOW SUMMARY')
  const cardHeading =
    headingProp ??
    (cheatSheetMode
      ? 'Get the DAW BPM Batch Naming Cheat Sheet'
      : 'Email me my BPM/Key batch checklist & summary')
  const submitLabel = submitLabelProp ?? (cheatSheetMode ? 'Email my cheat sheet' : 'Email my checklist')
  const subtitle =
    introProp ??
    (cheatSheetMode
      ? 'Collision-safe {name}_{bpm}BPM_{camelot}_{key} rules, half/double-time checks, and DAW folder templates — emailed free.'
      : trackCount > 0
        ? checklistOnly
          ? `Checklist only: omits your ${trackCount} analyzed ${trackCount === 1 ? 'track filename' : 'track filenames'} and sends only the BPM & Key naming checklist.`
          : `Sends the BPM & Key naming checklist plus your ${trackCount} analyzed ${loopWord}.`
        : checklistOnly
          ? 'Checklist only: sends only the local BPM & Key batch renaming checklist with no track filenames.'
          : 'Get the local BPM & Key batch renaming checklist sent to your inbox.')

  const disclosure = cheatSheetMode
    ? `Audio never leaves your device. Submitting sends only your email address to receive the ${headingProp ?? 'DAW BPM Batch Naming Cheat Sheet'}.`
    : checklistOnly
      ? 'Audio files stay on this device. Checklist-only mode sends only your email address—no analyzed track filenames or BPM values.'
      : trackCount > 0
        ? `Audio files stay on this device. Submitting sends your email address along with your ${trackCount} analyzed ${trackCount === 1 ? 'track filename and BPM' : 'track filenames and BPMs'}.`
        : 'Audio files stay on this device. Submitting sends your email address and any analyzed track filenames and BPM values unless Checklist only is checked.'

  const effectiveChecklistOnly = cheatSheetMode ? true : checklistOnly
  const checklistText = buildLocalChecklistText({ sourcePath, tracks, checklistOnly: effectiveChecklistOnly })

  async function onCopyChecklist() {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable')
      await navigator.clipboard.writeText(checklistText)
      setCopyState('copied')
      copyTimerRef.current = window.setTimeout(() => {
        setCopyState('idle')
        copyTimerRef.current = null
      }, 2400)
    } catch {
      setCopyState('failed')
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setStatus({ kind: 'error', text: 'Enter a valid email address so we know where to send your checklist.' })
      return
    }
    setSubmitting(true)
    setStatus(null)
    setCopyState('idle')
    try {
      const payload = buildEmailReportPayload({
        email: trimmed,
        website,
        sourcePath,
        marketingOptIn,
        checklistOnly: effectiveChecklistOnly,
        pattern,
        tracks,
      })
      const response = await fetch('/api/email-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => null) as { ok?: boolean; emailed?: boolean; error?: string } | null
      if (!response.ok || !data?.ok) {
        const isInvalidEmail = data?.error === 'invalid_email'
        setStatus({
          kind: 'error',
          text: isInvalidEmail
            ? 'Please check the email address format and try again.'
            : 'Could not save your request right now. Copy your checklist below or try again in a moment.',
        })
        if (!isInvalidEmail) setShowFallback(true)
        return
      }
      const emailed = Boolean(data.emailed)
      setStatus(formatEmailReportOutcome(emailed))
      setShowFallback(!emailed)
      setEmail('')
      setWebsite('')
      setMarketingOptIn(false)
    } catch {
      setStatus({
        kind: 'error',
        text: 'Network error while sending. Copy your checklist below or check your connection and try again.',
      })
      setShowFallback(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <aside className="email-report-card" data-clarity-mask="true" aria-label="Email BPM and Key batch report">
      <div className="email-report-head">
        <span className="email-report-tag">{cardTag}</span>
        <h3>{cardHeading}</h3>
        <p>{subtitle}</p>
      </div>
      <form className="email-report-form" data-email-report="true" data-clarity-mask="true" onSubmit={onSubmit} noValidate>
        <div className="email-report-hp" aria-hidden="true">
          <label htmlFor={hpId}>Website</label>
          <input
            id={hpId}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>
        <div className="email-report-row">
          <label className="email-report-label" htmlFor={emailId}>
            <span>Email address</span>
            <input
              id={emailId}
              data-clarity-mask="true"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="producer@studio.com"
              value={email}
              disabled={submitting}
              aria-invalid={status?.kind === 'error' ? true : undefined}
              onChange={(e) => {
                setEmail(e.target.value)
                if (status) setStatus(null)
              }}
              required
            />
          </label>
          <button type="submit" className="ss-primary email-report-submit" disabled={submitting}>
            {submitting ? 'Sending…' : submitLabel}
          </button>
        </div>
        {!cheatSheetMode && (
          <label className="email-report-optin" htmlFor={checklistOnlyId}>
            <input
              id={checklistOnlyId}
              name="checklistOnly"
              type="checkbox"
              checked={checklistOnly}
              disabled={submitting}
              onChange={(e) => setChecklistOnly(e.target.checked)}
            />
            <span>Checklist only (omit track filenames)</span>
          </label>
        )}
        <label className="email-report-optin" htmlFor={optInId}>
          <input
            id={optInId}
            name="marketingOptIn"
            type="checkbox"
            checked={marketingOptIn}
            disabled={submitting}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
          />
          <span>Send me occasional LoopBatch workflow tips (unsubscribe anytime)</span>
        </label>
        <p className="email-report-privacy">{disclosure}</p>
        {status && (
          <p
            className={`email-report-status is-${status.kind}`}
            role={status.kind === 'error' ? 'alert' : 'status'}
            style={
              status.kind === 'unsent'
                ? { background: '#231b0d', border: '1px solid #854d0e', color: '#fde68a' }
                : undefined
            }
          >
            {status.text}
          </p>
        )}
        {showFallback && (
          <div
            data-checklist-fallback="true"
            data-clarity-mask="true"
            style={{
              display: 'grid',
              gap: '10px',
              padding: '12px',
              borderRadius: '10px',
              background: '#090b10',
              border: '1px solid #262c3a',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <strong style={{ fontSize: '0.84rem', color: '#e5e7eb' }}>
                Local checklist{!checklistOnly && trackCount > 0 ? ` (${trackCount} ${trackCount === 1 ? 'loop' : 'loops'})` : ''}
              </strong>
              <button
                type="button"
                className="ss-secondary"
                data-email-copy-checklist="true"
                onClick={onCopyChecklist}
                style={{ minHeight: '44px', padding: '10px 14px', fontSize: '0.84rem' }}
              >
                {copyState === 'copied' ? 'Checklist copied' : 'Copy checklist'}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: '10px',
                borderRadius: '8px',
                background: '#0e1118',
                border: '1px solid #1f2430',
                fontFamily: 'var(--pm)',
                fontSize: '0.78rem',
                lineHeight: 1.5,
                color: '#cbd5e1',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxHeight: '14rem',
                overflowY: 'auto',
              }}
            >
              {checklistText}
            </pre>
            {copyState !== 'idle' && (
              <p
                role={copyState === 'failed' ? 'alert' : 'status'}
                style={{
                  margin: 0,
                  fontSize: '0.8rem',
                  color: copyState === 'failed' ? '#fca5a5' : '#6ee7b7',
                }}
              >
                {copyState === 'copied'
                  ? 'Checklist copied to your clipboard.'
                  : 'Clipboard access was blocked. Select and copy the checklist above.'}
              </p>
            )}
          </div>
        )}
      </form>
    </aside>
  )
}
