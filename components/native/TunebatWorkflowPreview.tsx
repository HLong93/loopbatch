'use client'

import { useMemo, useState } from 'react'
import {
  FREE_PREVIEW_MAX_LOOPS,
  MAX_BPM,
  MIN_BPM,
  PREVIEW_TEMPLATES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_MB,
  TUNEBAT_WORKFLOW_PRESETS,
  applyOctaveStep,
  buildZipPreview,
  clampBpm,
  formatBpmToken,
  type RenameTemplateId,
  type ZipTier,
} from '@/lib/vs-tunebat-preview'
import styles from './TunebatComparison.module.css'

export default function TunebatWorkflowPreview() {
  const [presetId, setPresetId] = useState<string>(TUNEBAT_WORKFLOW_PRESETS[0].id)
  const [tier, setTier] = useState<ZipTier>('pro')
  const [templateId, setTemplateId] = useState<RenameTemplateId>('bpm_camelot_key')
  const [bpmOverrides, setBpmOverrides] = useState<Record<string, number>>({})
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle')

  const preset = useMemo(
    () => TUNEBAT_WORKFLOW_PRESETS.find((p) => p.id === presetId) ?? TUNEBAT_WORKFLOW_PRESETS[0],
    [presetId],
  )

  const summary = useMemo(
    () => buildZipPreview(preset.loops, { tier, templateId, bpmById: bpmOverrides }),
    [preset, tier, templateId, bpmOverrides],
  )

  function handlePresetChange(nextId: string) {
    setPresetId(nextId)
    setBpmOverrides({})
    setCopyState('idle')
  }

  function handleStep(id: string, currentBpm: number, factor: 0.5 | 2) {
    const next = applyOctaveStep(currentBpm, factor)
    setBpmOverrides((prev) => ({ ...prev, [id]: next }))
    setCopyState('idle')
  }

  function handleManualInput(id: string, raw: string) {
    const parsed = Number(raw)
    if (!raw.trim() || !Number.isFinite(parsed)) return
    setBpmOverrides((prev) => ({ ...prev, [id]: clampBpm(parsed) }))
    setCopyState('idle')
  }

  function handleResetRow(id: string) {
    setBpmOverrides((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    setCopyState('idle')
  }

  function handleFixAllFlagged() {
    const next: Record<string, number> = {}
    for (const loop of preset.loops) {
      if (loop.flagReason) {
        next[loop.id] = loop.suggestedBpm
      }
    }
    setBpmOverrides((prev) => ({ ...prev, ...next }))
    setCopyState('idle')
  }

  function handleResetPreset() {
    setBpmOverrides({})
    setCopyState('idle')
  }

  async function handleCopyCsv() {
    if (!summary.mappingCsv) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary.mappingCsv)
        setCopyState('copied')
        return
      }
      setCopyState('fallback')
    } catch {
      setCopyState('fallback')
    }
  }

  return (
    <div className={styles.previewShell} aria-label="Interactive half-time fix and ZIP rename previewer">
      <div className={styles.previewHeader}>
        <div className={styles.previewTitleBlock}>
          <span className={styles.kicker}>INTERACTIVE HANDOFF PREVIEW · SYNTHETIC EXAMPLE DATA</span>
          <h3 className={styles.previewTitle}>Before / After Half-Time Fix &amp; ZIP Rename Simulator</h3>
          <p className={styles.previewSubtitle}>{preset.summary}</p>
        </div>
        <div className={styles.archiveBadge} aria-live="polite">
          <span>Archive target</span>
          <strong>{summary.archiveName}</strong>
        </div>
      </div>

      <div className={styles.controlsBar}>
        <div className={styles.presetTabs} role="group" aria-label="Choose a sample folder scenario">
          {TUNEBAT_WORKFLOW_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.pillButton} ${item.id === preset.id ? styles.pillActive : ''}`}
              aria-pressed={item.id === preset.id}
              onClick={() => handlePresetChange(item.id)}
            >
              {item.shortLabel}
            </button>
          ))}
        </div>
        <div className={styles.bulkActions}>
          <button type="button" className={styles.actionPrimary} onClick={handleFixAllFlagged}>
            Fix all flagged (½× / 2×)
          </button>
          <button type="button" className={styles.actionGhost} onClick={handleResetPreset}>
            Reset preset
          </button>
        </div>
      </div>

      <div className={styles.tierRow}>
        <div className={styles.tierToggle} role="group" aria-label="Preview Free or Pro ZIP rules">
          <button
            type="button"
            className={`${styles.tierButton} ${tier === 'free' ? styles.tierActive : ''}`}
            aria-pressed={tier === 'free'}
            onClick={() => {
              setTier('free')
              setCopyState('idle')
            }}
          >
            Free ZIP · {FREE_PREVIEW_MAX_LOOPS} loops (BPM only)
          </button>
          <button
            type="button"
            className={`${styles.tierButton} ${tier === 'pro' ? styles.tierActive : ''}`}
            aria-pressed={tier === 'pro'}
            onClick={() => {
              setTier('pro')
              setCopyState('idle')
            }}
          >
            Pro ZIP · $4.99 once (up to {PRO_MAX_LOOPS} loops + CSV)
          </button>
        </div>

        <label className={styles.templateField}>
          <span>Filename template</span>
          <select
            className={styles.templateSelect}
            value={summary.appliedTemplateId}
            disabled={tier === 'free'}
            onChange={(e) => {
              setTemplateId(e.target.value as RenameTemplateId)
              setCopyState('idle')
            }}
          >
            {PREVIEW_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id} disabled={tier === 'free' && tpl.proOnly}>
                {tpl.label} — {tpl.pattern}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tier === 'free' && (
        <p className={styles.tierNote}>
          Free mode keeps the first {FREE_PREVIEW_MAX_LOOPS} loops and uses <code>{'{name}_{bpm}BPM'}</code> only. Switch to{' '}
          <strong>Pro preview ($4.99 once)</strong> to include all {preset.loops.length} loops, Key/Camelot tokens, and{' '}
          <code>mapping.csv</code>.
        </p>
      )}

      <div className={styles.metricsStrip} aria-live="polite">
        <div className={styles.metricCell}>
          <span>Included in ZIP</span>
          <strong>{summary.includedCount}</strong>
        </div>
        <div className={styles.metricCell}>
          <span>Excluded (Free cap)</span>
          <strong className={summary.excludedCount > 0 ? styles.metricAmber : ''}>{summary.excludedCount}</strong>
        </div>
        <div className={styles.metricCell}>
          <span>BPM corrected</span>
          <strong className={summary.correctedCount > 0 ? styles.metricOk : ''}>{summary.correctedCount}</strong>
        </div>
        <div className={styles.metricCell}>
          <span>Collisions guarded</span>
          <strong className={summary.collisionCount > 0 ? styles.metricAccent : ''}>{summary.collisionCount}</strong>
        </div>
      </div>

      <div className={styles.loopList} role="region" aria-label="Before and after filenames">
        {summary.rows.map((row) => (
          <article
            key={row.id}
            className={`${styles.loopRow} ${row.excludedByFreeCap ? styles.loopExcluded : ''}`}
          >
            <div className={styles.loopBefore}>
              <div className={styles.loopFileHead}>
                <span className={styles.stateLabel}>Before</span>
                <code className={styles.fileName}>{row.originalFilename}</code>
              </div>
              <div className={styles.badgeRow}>
                <span className={styles.detectedBadge}>Detected: {formatBpmToken(row.detectedBpm)} BPM</span>
                {row.key && (
                  <span className={styles.keyBadge}>
                    {row.camelot} · {row.key}
                  </span>
                )}
                {row.flagReason && !row.corrected && (
                  <span className={styles.flagBadge}>
                    {row.flagReason === 'half-time' ? 'Possible half-time (try 2×)' : 'Possible double-time (try ½×)'}
                  </span>
                )}
                {row.corrected && (
                  <span className={styles.fixedBadge}>Updated → {formatBpmToken(row.currentBpm)} BPM</span>
                )}
              </div>
              <p className={styles.loopNote}>{row.note}</p>
            </div>

            <div className={styles.loopControls} role="group" aria-label={`Adjust BPM for ${row.originalFilename}`}>
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => handleStep(row.id, row.currentBpm, 0.5)}
              >
                ½×
              </button>
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => handleStep(row.id, row.currentBpm, 2)}
              >
                2×
              </button>
              <label className={styles.bpmInputWrap}>
                <span className={styles.srOnly}>BPM for {row.originalFilename}</span>
                <input
                  type="number"
                  className={styles.bpmInput}
                  min={MIN_BPM}
                  max={MAX_BPM}
                  step="0.5"
                  value={row.currentBpm}
                  onChange={(e) => handleManualInput(row.id, e.target.value)}
                />
              </label>
              <button
                type="button"
                className={styles.resetButton}
                disabled={!row.corrected}
                onClick={() => handleResetRow(row.id)}
              >
                Reset
              </button>
            </div>

            <div className={styles.loopAfter}>
              <div className={styles.loopFileHead}>
                <span className={styles.stateLabelAfter}>
                  {row.excludedByFreeCap ? 'Skipped' : 'After (in ZIP)'}
                </span>
                {row.collisionSuffix > 1 && !row.excludedByFreeCap && (
                  <span className={styles.collisionBadge}>Auto _{row.collisionSuffix}</span>
                )}
              </div>
              <code
                className={`${styles.fileNameAfter} ${row.excludedByFreeCap ? styles.fileNameExcluded : ''}`}
              >
                {row.exportedFilename}
              </code>
            </div>
          </article>
        ))}
      </div>

      {summary.mappingCsv && (
        <div className={styles.csvPanel}>
          <div className={styles.csvHead}>
            <div>
              <strong>mapping.csv preview</strong>
              <span className={styles.csvMeta}>
                Included inside {summary.archiveName} (formula-safe quoting matches Pro ZIP exports)
              </span>
            </div>
            <button type="button" className={styles.copyButton} onClick={handleCopyCsv}>
              {copyState === 'copied'
                ? 'Copied CSV'
                : copyState === 'fallback'
                  ? 'Select & copy below'
                  : 'Copy preview CSV'}
            </button>
          </div>
          <pre className={styles.csvCode}>
            <code>{summary.mappingCsv}</code>
          </pre>
        </div>
      )}

      <div className={styles.honestyBar}>
        <p>
          <strong>Synthetic preview only:</strong> these filenames are sample data, and no audio is loaded or uploaded here.
          Real batch processing in <a href="/batch/">Batch Rename</a> runs locally in your browser (WAV, MP3, M4A; up to 8 MB
          and 30s per loop; Pro supports up to {PRO_MAX_LOOPS} loops and {PRO_MAX_TOTAL_MB} MB per batch) and exports
          byte-identical renamed copies.
        </p>
        <div className={styles.honestyActions}>
          <a className="ss-primary" href="/batch/">
            Try 3 real loops free
          </a>
          <a className={styles.secondaryLink} href="/batch/#pro">
            Unlock 50-Loop Pro ($4.99 once)
          </a>
          <a className={styles.secondaryLink} href="/bpm-key-detector/">
            Single-loop BPM &amp; Key
          </a>
        </div>
      </div>
    </div>
  )
}
