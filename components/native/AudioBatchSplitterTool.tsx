'use client'

import { useMemo, useRef, useState } from 'react'
import {
  FREE_MAX_LOOPS,
  MAX_LOOP_DURATION_SEC,
  PLANNER_FIXTURES,
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
  buildBatchPlanCsv,
  buildBatchPlanText,
  detectAudioFormat,
  formatBatchSize,
  formatBytesExact,
  formatCompactSplitPattern,
  formatDuration,
  inspectAudioHeaderBytes,
  planAudioBatches,
  type PlannedBatch,
  type PlannerFixture,
  type PlannerInputItem,
} from '@/lib/audio-batch-splitter'
import styles from './AudioBatchSplitter.module.css'

type ViewMode = 'both' | 'free' | 'pro'
type SourceMode = 'preset' | 'local' | 'mixed'

function readMediaDuration(file: File, timeoutMs = 3000): Promise<number | null> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    const audio = new Audio()
    const url = URL.createObjectURL(file)
    let settled = false
    const finish = (value: number | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => {
      const dur = audio.duration
      finish(Number.isFinite(dur) && dur > 0 ? dur : null)
    }
    audio.onerror = () => finish(null)
    audio.src = url
  })
}

async function inspectLocalFile(file: File, order: number, id: string): Promise<PlannerInputItem> {
  const format = detectAudioFormat(file.name)
  let headerError: string | null = null
  let durationSec: number | null = null
  let durationSource: PlannerInputItem['durationSource'] = 'unverified'
  let sampleRate: number | null = null
  let channels: number | null = null
  let bitsPerSample: number | null = null

  if (file.size > 0 && format !== 'unsupported') {
    try {
      const sliceSize = format === 'wav' ? Math.min(file.size, 65_536) : Math.min(file.size, 32)
      let bytes = new Uint8Array(await file.slice(0, sliceSize).arrayBuffer())
      let check = inspectAudioHeaderBytes(file.name, bytes, file.size)

      if (
        format === 'wav' &&
        check.valid &&
        check.wavMeta?.needsMoreBytes &&
        file.size <= PRO_MAX_FILE_BYTES &&
        file.size > sliceSize
      ) {
        bytes = new Uint8Array(await file.arrayBuffer())
        check = inspectAudioHeaderBytes(file.name, bytes, file.size)
      }

      if (!check.valid && check.error) {
        headerError = check.error
      }

      if (check.wavMeta) {
        sampleRate = check.wavMeta.sampleRate ?? null
        channels = check.wavMeta.channels ?? null
        bitsPerSample = check.wavMeta.bitsPerSample ?? null
        if (check.wavMeta.durationSec !== null && Number.isFinite(check.wavMeta.durationSec)) {
          durationSec = check.wavMeta.durationSec
          durationSource = 'wav_header'
        }
      }

      if (durationSec === null && !headerError && file.size <= PRO_MAX_FILE_BYTES * 4) {
        const metaDur = await readMediaDuration(file)
        if (metaDur !== null) {
          durationSec = metaDur
          durationSource = 'browser_metadata'
        }
      }
    } catch {
      headerError = 'Could not read file header locally. Verify the file is saved on disk.'
    }
  }

  return {
    id,
    order,
    name: file.name,
    size: file.size,
    durationSec,
    durationSource,
    headerError,
    sampleRate,
    channels,
    bitsPerSample,
  }
}

function splitReasonLabel(batch: PlannedBatch): string {
  switch (batch.splitReason) {
    case 'free_count_cap':
      return 'Split: 3-loop Free cap'
    case 'pro_size_cap':
      return 'Split: 64 MB Pro cap'
    case 'pro_count_cap':
      return 'Split: 50-loop Pro cap'
    case 'pro_both_caps':
      return 'Split: 50-loop & 64 MB caps'
    default:
      return batch.tier === 'free' ? 'Starts Free plan' : 'Starts Pro plan'
  }
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

export default function AudioBatchSplitterTool() {
  const initial = PLANNER_FIXTURES[0]
  const [items, setItems] = useState<PlannerInputItem[]>(initial.items)
  const [activePreset, setActivePreset] = useState<PlannerFixture['id'] | null>(initial.id)
  const [sourceMode, setSourceMode] = useState<SourceMode>('preset')
  const [viewMode, setViewMode] = useState<ViewMode>('both')
  const [dragging, setDragging] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string>('')
  const [manualName, setManualName] = useState('')
  const [manualSizeMb, setManualSizeMb] = useState('2.5')
  const [manualDuration, setManualDuration] = useState('12')
  const [manualError, setManualError] = useState('')
  const seqRef = useRef(1000)
  const inputRef = useRef<HTMLInputElement>(null)

  const plan = useMemo(() => planAudioBatches(items), [items])
  const freeBadgePattern = formatCompactSplitPattern(plan.freeBatches)
  const proBadgePattern = formatCompactSplitPattern(plan.proBatches)

  function applyPreset(preset: PlannerFixture) {
    setItems(preset.items.map((item) => ({ ...item })))
    setActivePreset(preset.id)
    setSourceMode('preset')
    setStatusMessage(`Loaded synthetic preset: ${preset.label}.`)
  }

  async function handleFiles(fileList: FileList | File[], append = false) {
    const files = Array.from(fileList)
    if (!files.length) return
    setScanning(true)
    setStatusMessage(`Reading metadata for ${files.length} local file(s)…`)
    try {
      const startOrder = append && sourceMode !== 'preset' ? items.length + 1 : 1
      const parsed: PlannerInputItem[] = []
      for (let i = 0; i < files.length; i++) {
        seqRef.current += 1
        const entry = await inspectLocalFile(files[i], startOrder + i, `loc-${seqRef.current}`)
        parsed.push(entry)
      }
      if (append && sourceMode !== 'preset') {
        setItems((prev) => [...prev, ...parsed].map((item, idx) => ({ ...item, order: idx + 1 })))
        setSourceMode('mixed')
      } else {
        setItems(parsed)
        setSourceMode('local')
      }
      setActivePreset(null)
      setStatusMessage(
        `Scanned ${files.length} local file(s) in your browser. Zero audio bytes were uploaded.`,
      )
    } finally {
      setScanning(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function handleAddManual(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanName = manualName.trim()
    const sizeMb = Number(manualSizeMb)
    const durInput = manualDuration.trim()
    const durVal = durInput === '' ? null : Number(durInput)

    if (!cleanName) {
      setManualError('Enter a filename including extension (for example, kick_loop.wav).')
      return
    }
    if (!Number.isFinite(sizeMb) || sizeMb < 0) {
      setManualError('Size must be 0 MB or greater.')
      return
    }
    if (durVal !== null && (!Number.isFinite(durVal) || durVal < 0)) {
      setManualError('Duration must be 0 seconds or greater, or leave blank if unknown.')
      return
    }

    setManualError('')
    seqRef.current += 1
    const baseItems = sourceMode === 'preset' ? [] : items
    const nextItem: PlannerInputItem = {
      id: `man-${seqRef.current}`,
      order: baseItems.length + 1,
      name: cleanName,
      size: Math.round(sizeMb * 1_000_000),
      durationSec: durVal,
      durationSource: durVal === null ? 'unverified' : 'manual',
    }
    setItems([...baseItems, nextItem])
    setActivePreset(null)
    setSourceMode(sourceMode === 'local' ? 'mixed' : 'mixed')
    setManualName('')
    setStatusMessage(`Added "${cleanName}" (${formatBytesExact(nextItem.size)}).`)
  }

  function handleRemoveItem(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id).map((item, idx) => ({ ...item, order: idx + 1 })))
    setActivePreset(null)
  }

  function handleClear() {
    setItems([])
    setActivePreset(null)
    setSourceMode('local')
    setStatusMessage('Cleared file list. Select local audio files or load a preset to plan again.')
  }

  async function handleCopyText() {
    const text = buildBatchPlanText(plan, viewMode)
    try {
      await navigator.clipboard.writeText(text)
      setStatusMessage('Copied plain-text batch plan to clipboard.')
    } catch {
      setStatusMessage('Clipboard unavailable in this browser. Use Download .txt or .csv instead.')
    }
  }

  function handleDownloadTxt() {
    const text = buildBatchPlanText(plan, viewMode)
    downloadTextFile('loopbatch-plan.txt', text, 'text/plain;charset=utf-8')
    setStatusMessage('Downloaded loopbatch-plan.txt locally.')
  }

  function handleDownloadCsv() {
    const csv = '\ufeff' + buildBatchPlanCsv(plan)
    downloadTextFile('loopbatch-plan.csv', csv, 'text/csv;charset=utf-8')
    setStatusMessage('Downloaded loopbatch-plan.csv locally (with formula-injection protection).')
  }

  const proByteNote =
    plan.proBatches.length > 0 &&
    plan.proBatches.some((b) => b.splitReason === 'pro_size_cap' || b.splitReason === 'pro_both_caps')
      ? 'Split by 64 MB cap'
      : plan.proBatches.some((b) => b.splitReason === 'pro_count_cap')
        ? 'Split by 50-loop cap'
        : `${formatBatchSize(plan.eligibleBytes)} / 64 MB`

  return (
    <div className={styles.toolShell} data-batch-planner="true">
      <div className={styles.toolbar}>
        <div className={styles.privacyPill}>
          <span className={styles.privacyDot} aria-hidden="true" />
          <span>100% browser-local · zero audio uploads · reads file size &amp; WAV/audio metadata only</span>
        </div>
        <div className={styles.presetRow} role="group" aria-label="Synthetic sample pack presets">
          <span className={styles.presetLabel}>Try a sample pack:</span>
          {PLANNER_FIXTURES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`${styles.presetBtn} ${activePreset === preset.id ? styles.presetActive : ''}`}
              aria-pressed={activePreset === preset.id}
              onClick={() => applyPreset(preset)}
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files, false)
        }}
      >
        <div className={styles.dropCopy}>
          <strong>Drop local audio files to plan your batches</strong>
          <p>
            Select WAV, MP3, or M4A files (plus any unsupported files to verify exclusions). Headers and sizes are checked
            inside this tab; nothing is uploaded, trimmed, compressed, or converted.
          </p>
        </div>
        <div className={styles.dropActions}>
          <label className={styles.fileTrigger}>
            <span>{scanning ? 'Scanning…' : 'Choose local files'}</span>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".wav,.mp3,.m4a,.flac,.aiff,.ogg,audio/*"
              onChange={(e) => {
                if (e.target.files?.length) void handleFiles(e.target.files, false)
              }}
            />
          </label>
          {items.length > 0 && (
            <button type="button" className={styles.ghostBtn} onClick={handleClear}>
              Clear list
            </button>
          )}
        </div>
      </div>

      <details className={styles.manualBox}>
        <summary className={styles.manualSummary}>
          Add a custom file entry without selecting local audio
        </summary>
        <form className={styles.manualForm} onSubmit={handleAddManual}>
          <label className={styles.manualField}>
            <span>Filename</span>
            <input
              type="text"
              placeholder="lead_synth_loop.wav"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
            />
          </label>
          <label className={styles.manualField}>
            <span>Size (MB)</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={manualSizeMb}
              onChange={(e) => setManualSizeMb(e.target.value)}
            />
          </label>
          <label className={styles.manualField}>
            <span>Duration (sec)</span>
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Blank = unverified"
              value={manualDuration}
              onChange={(e) => setManualDuration(e.target.value)}
            />
          </label>
          <button type="submit" className={styles.addEntryBtn}>
            Add to plan
          </button>
        </form>
        {manualError && (
          <p className={styles.manualError} role="alert">
            {manualError}
          </p>
        )}
      </details>

      {statusMessage && (
        <p className={styles.statusLine} role="status" aria-live="polite">
          {statusMessage}
        </p>
      )}

      {items.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No files in the current plan yet. Drop local files above or load one of the synthetic presets.</p>
        </div>
      ) : (
        <>
          <div className={styles.kpiGrid} aria-label="Batch plan summary">
            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Eligible / Excluded</span>
              <strong className={styles.kpiValue}>
                {plan.eligible.length}{' '}
                <span className={styles.kpiSub}>/ {plan.excluded.length} out</span>
              </strong>
              <span className={styles.kpiMeta}>
                {plan.items.length} total scanned ({sourceMode === 'preset' ? 'synthetic sample' : sourceMode === 'local' ? 'local files' : 'custom list'})
              </span>
            </div>

            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Eligible pack size</span>
              <strong className={styles.kpiValue}>{formatBatchSize(plan.eligibleBytes)}</strong>
              <span className={styles.kpiMeta}>
                Total incl. excluded: {formatBatchSize(plan.totalBytes)}
              </span>
            </div>

            <div className={styles.kpiCard}>
              <span className={styles.kpiLabel}>Free (3 loops/batch)</span>
              <strong className={styles.kpiValue}>
                {plan.freeBatches.length}{' '}
                <span className={styles.kpiSub}>
                  {plan.freeBatches.length === 1 ? 'batch' : 'batches'}
                </span>
              </strong>
              <span className={styles.kpiMeta} title={`Full split: ${plan.freeSplitPattern}`}>
                Split: {freeBadgePattern} · BPM-only ZIP
              </span>
            </div>

            <div className={`${styles.kpiCard} ${styles.kpiCardPro}`}>
              <span className={styles.kpiLabel}>Pro ($4.99 once)</span>
              <strong className={styles.kpiValue}>
                {plan.proBatches.length}{' '}
                <span className={styles.kpiSub}>
                  {plan.proBatches.length === 1 ? 'batch' : 'batches'}
                </span>
              </strong>
              <span className={styles.kpiMeta} title={`Full split: ${plan.proSplitPattern}`}>
                Split: {proBadgePattern} · {proByteNote}
              </span>
            </div>
          </div>

          <div
            className={`${styles.verdictBanner} ${
              plan.recommendation === 'fix_files_first'
                ? styles.verdictWarn
                : plan.recommendation === 'free_sufficient'
                  ? styles.verdictOk
                  : styles.verdictInfo
            }`}
          >
            {plan.recommendation === 'fix_files_first' && (
              <p>
                <strong>Fix excluded files before batching.</strong> None of the listed files meet the per-file
                requirements (nonempty WAV, MP3, or M4A up to 8 MB and 30s). Resolve the items in the Excluded queue
                locally first — you do not need Pro to plan or fix them.
              </p>
            )}
            {plan.recommendation === 'free_sufficient' && (
              <p>
                <strong>Free fits your eligible loops in 1 batch.</strong> All {plan.eligible.length} eligible file(s)
                fit inside the 3-loop Free tier on <a href="/batch/">Batch Rename</a> with BPM-only filenames. Only
                consider <a href="/pricing/">Pro ($4.99 once)</a> if you specifically want Key/Camelot tags, custom
                templates, or <code>mapping.csv</code>.
              </p>
            )}
            {plan.recommendation === 'compare_free_vs_pro' && (
              <p>
                <strong>
                  {plan.eligible.length} eligible loops split into {plan.freeBatches.length} Free batches (
                  {freeBadgePattern}) or {plan.proBatches.length} Pro{' '}
                  {plan.proBatches.length === 1 ? 'batch' : 'batches'} ({proBadgePattern}).
                </strong>{' '}
                Start by testing Batch 1 (your first {FREE_MAX_LOOPS} loops) free in <a href="/batch/">Batch Rename</a>.
                If you want fewer ZIP runs (up to {PRO_MAX_LOOPS} loops and 64 MB per batch), Key/Camelot tags, and{' '}
                <code>mapping.csv</code>, Pro is <a href="/pricing/">$4.99 once</a> with no subscription.
              </p>
            )}
            {plan.unverifiedDurationCount > 0 && (
              <p className={styles.verdictCaveat}>
                Note: {plan.unverifiedDurationCount} eligible file(s) did not expose duration metadata in this browser
                (common for some MP3/M4A files). <a href="/batch/">Batch Rename</a> verifies the exact ≤{MAX_LOOP_DURATION_SEC}s
                cap when decoding.
              </p>
            )}
          </div>

          <div className={styles.planControls}>
            <div className={styles.viewTabs} role="tablist" aria-label="Batch plan view">
              {([
                ['both', 'Side by side'],
                ['free', `Free (${plan.freeBatches.length})`],
                ['pro', `Pro (${plan.proBatches.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === key}
                  className={`${styles.viewTab} ${viewMode === key ? styles.viewTabActive : ''}`}
                  onClick={() => setViewMode(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className={styles.exportRow}>
              <button type="button" className={styles.exportBtn} onClick={() => void handleCopyText()}>
                Copy text plan
              </button>
              <button type="button" className={styles.exportBtn} onClick={handleDownloadTxt}>
                Download .txt
              </button>
              <button type="button" className={styles.exportBtn} onClick={handleDownloadCsv}>
                Download .csv
              </button>
            </div>
          </div>

          <div className={viewMode === 'both' ? styles.columnsGrid : styles.singleColumn}>
            {(viewMode === 'both' || viewMode === 'free') && (
              <section className={styles.planColumn} aria-label="Free tier batch plan">
                <div className={styles.columnHead}>
                  <div>
                    <h3>Free batches</h3>
                    <p>Max {FREE_MAX_LOOPS} loops/batch · BPM-only filenames · $0</p>
                  </div>
                  <span
                    className={styles.patternBadge}
                    title={plan.freeSplitPattern}
                    aria-label={`Batch split pattern: ${plan.freeSplitPattern}`}
                  >
                    {freeBadgePattern}
                  </span>
                </div>
                {plan.freeBatches.length === 0 ? (
                  <p className={styles.mutedNote}>No eligible files for Free batches.</p>
                ) : (
                  <div className={styles.batchList}>
                    {plan.freeBatches.map((batch) => (
                      <article key={`free-${batch.index}`} className={styles.batchCard}>
                        <header className={styles.batchHead}>
                          <strong>Free Batch {batch.index}</strong>
                          <span className={styles.batchMeta}>
                            {batch.items.length}/{FREE_MAX_LOOPS} · {formatBatchSize(batch.totalBytes)}
                          </span>
                        </header>
                        <div className={styles.meterTrack} aria-hidden="true">
                          <div
                            className={styles.meterFillFree}
                            style={{ width: `${Math.min(100, Math.round(batch.countPct))}%` }}
                          />
                        </div>
                        <span className={styles.splitTag}>{splitReasonLabel(batch)}</span>
                        <ul className={styles.itemList}>
                          {batch.items.map((item) => (
                            <li key={item.id} className={styles.itemRow}>
                              <span className={styles.itemOrder}>#{item.order}</span>
                              <span className={styles.itemName}>{item.name}</span>
                              <span className={styles.itemSpecs}>
                                {formatBytesExact(item.size)} · {formatDuration(item.durationSec)}
                              </span>
                              <button
                                type="button"
                                className={styles.removeBtn}
                                aria-label={`Remove ${item.name}`}
                                onClick={() => handleRemoveItem(item.id)}
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {(viewMode === 'both' || viewMode === 'pro') && (
              <section className={`${styles.planColumn} ${styles.planColumnPro}`} aria-label="Pro tier batch plan">
                <div className={styles.columnHead}>
                  <div>
                    <h3>Pro batches ($4.99 once)</h3>
                    <p>Max {PRO_MAX_LOOPS} loops &amp; 64 MB/batch · Key/Camelot + mapping.csv</p>
                  </div>
                  <span
                    className={`${styles.patternBadge} ${styles.patternBadgePro}`}
                    title={plan.proSplitPattern}
                    aria-label={`Batch split pattern: ${plan.proSplitPattern}`}
                  >
                    {proBadgePattern}
                  </span>
                </div>
                {plan.proBatches.length === 0 ? (
                  <p className={styles.mutedNote}>No eligible files for Pro batches.</p>
                ) : (
                  <div className={styles.batchList}>
                    {plan.proBatches.map((batch) => (
                      <article key={`pro-${batch.index}`} className={styles.batchCard}>
                        <header className={styles.batchHead}>
                          <strong>Pro Batch {batch.index}</strong>
                          <span className={styles.batchMeta}>
                            {batch.items.length}/{PRO_MAX_LOOPS} · {formatBatchSize(batch.totalBytes)} / 64 MB
                          </span>
                        </header>
                        <div className={styles.meterGrid} aria-hidden="true">
                          <div>
                            <span className={styles.meterLabel}>Loops {Math.round(batch.countPct)}%</span>
                            <div className={styles.meterTrack}>
                              <div
                                className={styles.meterFillPro}
                                style={{ width: `${Math.min(100, Math.round(batch.countPct))}%` }}
                              />
                            </div>
                          </div>
                          <div>
                            <span className={styles.meterLabel}>
                              Size {Math.round((batch.totalBytes / PRO_MAX_TOTAL_BYTES) * 100)}%
                            </span>
                            <div className={styles.meterTrack}>
                              <div
                                className={styles.meterFillBytes}
                                style={{ width: `${Math.min(100, Math.round(batch.bytePct))}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <span className={`${styles.splitTag} ${batch.splitReason === 'pro_size_cap' ? styles.splitTagWarn : ''}`}>
                          {splitReasonLabel(batch)}
                        </span>
                        <ul className={styles.itemList}>
                          {batch.items.map((item) => (
                            <li key={item.id} className={styles.itemRow}>
                              <span className={styles.itemOrder}>#{item.order}</span>
                              <span className={styles.itemName}>{item.name}</span>
                              <span className={styles.itemSpecs}>
                                {formatBytesExact(item.size)} · {formatDuration(item.durationSec)}
                              </span>
                              <button
                                type="button"
                                className={styles.removeBtn}
                                aria-label={`Remove ${item.name}`}
                                onClick={() => handleRemoveItem(item.id)}
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          <section className={styles.excludedSection} aria-labelledby="excluded-heading">
            <div className={styles.excludedHead}>
              <h3 id="excluded-heading">
                Excluded files needing local prep ({plan.excluded.length})
              </h3>
              <p>
                Per-file limits apply equally to Free and Pro: nonempty WAV, MP3, or M4A, up to{' '}
                {formatBytesExact(PRO_MAX_FILE_BYTES)} and {MAX_LOOP_DURATION_SEC}s each. This planner never trims,
                compresses, converts, or repairs audio online.
              </p>
            </div>
            {plan.excluded.length === 0 ? (
              <div className={styles.excludedClean}>
                All {plan.items.length} file(s) pass format, size, and header/duration checks for batch planning.
              </div>
            ) : (
              <div className={styles.excludedList}>
                {plan.excluded.map((item) => (
                  <article key={item.id} className={styles.excludedCard}>
                    <div className={styles.excludedTop}>
                      <div>
                        <span className={styles.itemOrder}>#{item.order}</span>{' '}
                        <strong className={styles.excludedName}>{item.name}</strong>
                      </div>
                      <div className={styles.excludedMeta}>
                        <span>{formatBytesExact(item.size)}</span>
                        <span>·</span>
                        <span>{formatDuration(item.durationSec)}</span>
                        <button
                          type="button"
                          className={styles.removeBtn}
                          aria-label={`Remove ${item.name}`}
                          onClick={() => handleRemoveItem(item.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <ul className={styles.reasonList}>
                      {item.reasons.map((reason) => (
                        <li key={`${item.id}-${reason.code}`} className={styles.reasonItem}>
                          <span className={styles.reasonBadge}>{reason.label}</span>
                          <div>
                            <p className={styles.reasonDetail}>{reason.detail}</p>
                            <p className={styles.reasonAction}>{reason.action}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className={styles.ctaRow}>
            <a className="ss-primary" href="/batch/">
              Try Batch 1 free in Batch Rename
            </a>
            <a className={styles.ctaSecondary} href="/pricing/">
              Compare Free vs Pro ($4.99 once)
            </a>
          </div>
        </>
      )}
    </div>
  )
}
