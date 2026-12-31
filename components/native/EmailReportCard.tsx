'use client'
import { useId, useState } from 'react'

export type EmailReportTrackSummary = {
  original: string
  filename: string
  bpm: number
  confirmed?: boolean
}

export type EmailReportCardProps = {
  sourcePath: '/' | '/batch/'
  tracks?: EmailReportTrackSummary[]
  pattern?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function EmailReportCard({ sourcePath, tracks = [], pattern }: EmailReportCardProps) {
  const emailId = useId()
  const optInId = useId()
  const hpId = useId()
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const trackCount = tracks.length
  const subtitle = trackCount > 0
    ? `Includes your ${trackCount} analyzed ${trackCount === 1 ? 'loop' : 'loops'} plus the BPM & Key naming checklist.`
    : 'Get the local BPM & Key batch renaming checklist sent to your inbox.'

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setStatus({ kind: 'error', text: 'Enter a valid email address so we know where to send your checklist.' })
      return
    }
    setSubmitting(true)
    setStatus(null)
    try {
      const response = await fetch('/api/email-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmed,
          website,
          sourcePath,
          marketingOptIn,
          summary: {
            sourcePath,
            pattern: pattern || 'suffix',
            trackCount,
            tracks: tracks.slice(0, 50).map((t) => ({
              original: t.original,
              filename: t.filename,
              bpm: t.bpm,
              confirmed: Boolean(t.confirmed),
            })),
          },
        }),
      })
      const data = await response.json().catch(() => null) as { ok?: boolean; emailed?: boolean; error?: string } | null
      if (!response.ok || !data?.ok) {
        setStatus({
          kind: 'error',
          text: data?.error === 'invalid_email'
            ? 'Please check the email address format and try again.'
            : 'Could not save your request right now. Please try again in a moment.',
        })
        return
      }
      setStatus({
        kind: 'ok',
        text: data.emailed
          ? 'Sent! Check your inbox for your LoopBatch BPM/Key checklist & summary.'
          : 'Saved! Your LoopBatch BPM/Key checklist & summary request is queued for delivery.',
      })
      setEmail('')
      setWebsite('')
      setMarketingOptIn(false)
    } catch {
      setStatus({ kind: 'error', text: 'Network error while sending. Check your connection and try again.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <aside className="email-report-card" data-clarity-mask="true" aria-label="Email BPM and Key batch report">
      <div className="email-report-head">
        <span className="email-report-tag">LOCAL WORKFLOW SUMMARY</span>
        <h3>Email me my BPM/Key batch checklist &amp; summary</h3>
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
            {submitting ? 'Sending…' : 'Email my checklist'}
          </button>
        </div>
        <label className="email-report-optin" htmlFor={optInId}>
          <input
            id={optInId}
            type="checkbox"
            checked={marketingOptIn}
            disabled={submitting}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
          />
          <span>Send me occasional LoopBatch workflow tips (unsubscribe anytime)</span>
        </label>
        <p className="email-report-privacy">
          Audio files never leave your browser. Only the email address and text summary you submit are sent.
        </p>
        {status && (
          <p
            className={`email-report-status is-${status.kind}`}
            role={status.kind === 'error' ? 'alert' : 'status'}
          >
            {status.text}
          </p>
        )}
      </form>
    </aside>
  )
}
