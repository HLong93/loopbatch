'use client'
import { useEffect, useRef, useState } from 'react'
import type { DecodeFailureDiagnosis } from '@/lib/decode-fallback'
import './decode-fallback.css'

export type DecodeFallbackSurface = 'batch' | 'analyzer' | 'detector'

export type DecodeFallbackCardProps = {
  diagnosis: DecodeFailureDiagnosis
  surface: DecodeFallbackSurface
  busy?: boolean
  onTrySample: () => void
  onChooseAnother?: () => void
}

export default function DecodeFallbackCard({
  diagnosis,
  surface,
  busy = false,
  onTrySample,
  onChooseAnother,
}: DecodeFallbackCardProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    setCopyState('idle')
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    }
  }, [diagnosis.ffmpegCommand])

  async function copyCommand() {
    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current)
      copyTimer.current = null
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable')
      await navigator.clipboard.writeText(diagnosis.ffmpegCommand)
      setCopyState('copied')
      copyTimer.current = window.setTimeout(() => {
        setCopyState('idle')
        copyTimer.current = null
      }, 2000)
    } catch {
      setCopyState('failed')
    }
  }

  const primaryLabel =
    surface === 'batch'
      ? 'Try 3 test loops'
      : surface === 'detector'
        ? 'Try Funkorama demo loop'
        : 'Try 124 BPM test loop'

  const extLabel =
    diagnosis.format.ext !== 'none' && diagnosis.format.ext !== 'other'
      ? `.${diagnosis.format.ext.toUpperCase()}`
      : diagnosis.format.ext === 'other'
        ? 'OTHER EXT'
        : null

  return (
    <aside
      className="df-card"
      role="alert"
      data-decode-fallback="true"
      data-failure-category={diagnosis.category}
      data-failure-code={diagnosis.code}
      data-format-ext={diagnosis.format.ext}
      data-format-mime={diagnosis.format.mime}
      data-clarity-mask="true"
    >
      <div className="df-head">
        <div className="df-meta">
          <span className="df-badge">{diagnosis.badge}</span>
          {extLabel && <span className="df-chip">{extLabel}</span>}
          <span className="df-chip df-chip-zero">ZERO UPLOAD · LOCAL ONLY</span>
        </div>
        <h3 className="df-title">{diagnosis.headline}</h3>
        <p className="df-detail">{diagnosis.message}</p>
        <p className="df-cause">{diagnosis.causeSummary}</p>
      </div>

      <div className="df-guide">
        <span className="df-guide-label">Zero-upload local fix (convert to PCM WAV or MP3)</span>
        <ol className="df-steps">
          {diagnosis.localConvertSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <div className="df-cmd-row">
          <code className="df-cmd">{diagnosis.ffmpegCommand}</code>
          <button
            type="button"
            className="ss-secondary df-copy-btn"
            onClick={copyCommand}
          >
            {copyState === 'copied'
              ? 'Copied command'
              : copyState === 'failed'
                ? 'Copy manually'
                : 'Copy FFmpeg command'}
          </button>
        </div>
      </div>

      <div className="df-actions">
        <button
          type="button"
          className="ss-primary df-try-btn"
          data-shipsite-sample=""
          data-decode-recovery={surface === 'batch' ? 'try-3-loops' : 'try-sample'}
          disabled={busy}
          onClick={onTrySample}
        >
          {primaryLabel}
        </button>
        {surface !== 'batch' && (
          <a
            href="/batch/"
            className="ss-secondary df-batch-link"
            data-decode-recovery="open-batch-3-loops"
          >
            Try 3 test loops in Batch
          </a>
        )}
        {onChooseAnother && (
          <button
            type="button"
            className="ss-secondary df-retry-btn"
            disabled={busy}
            onClick={onChooseAnother}
          >
            Choose another file
          </button>
        )}
      </div>
    </aside>
  )
}
