'use client'
import { useMemo, useRef, useState } from 'react'
import {
  CAMELOT_WHEEL,
  CRATE_PRESETS,
  DAW_TARGET_OPTIONS,
  ENERGY_CURVE_OPTIONS,
  analyzeCrateLocally,
  exportSetSheetCsv,
  exportSetSheetMarkdown,
  requestAiSetFlow,
  type CrateTrackInput,
  type DawTarget,
  type EnergyCurve,
  type OrderedTrackResult,
  type SetFlowResponse,
  type TransitionCueCard,
} from '@/lib/ai-set-flow'
import './ai-set-flow.css'

const NEW_TRACK_KEYS = ['8A', '9A', '9B', '10A', '7A', '11A', '6A']

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function HarmonicFlowSvg({
  tracks,
  transitions,
}: {
  tracks: OrderedTrackResult[]
  transitions: TransitionCueCard[]
}) {
  const width = 620
  const height = 200
  const padLeft = 48
  const padRight = 32
  const padTop = 34
  const padBottom = 46

  const bpms = tracks.map((t) => t.effectiveBpm)
  const minVal = Math.min(...bpms)
  const maxVal = Math.max(...bpms)
  const span = Math.max(4, maxVal - minVal)
  const domainMin = Math.floor(minVal - span * 0.25)
  const domainMax = Math.ceil(maxVal + span * 0.25)
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const points = tracks.map((t, idx) => {
    const x = tracks.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (tracks.length - 1)) * plotW
    const ratio = (t.effectiveBpm - domainMin) / Math.max(1, domainMax - domainMin)
    const y = padTop + (1 - ratio) * plotH
    return { x, y, track: t }
  })

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ')

  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
    : ''

  const yTicks = [domainMin, Math.round((domainMin + domainMax) / 2), domainMax]

  const shortStepTag = (tr: TransitionCueCard) => {
    if (tr.compatibilityTier === 'exact') return '='
    if (tr.compatibilityLabel.includes('+1')) return '+1'
    if (tr.compatibilityLabel.includes('-1')) return '-1'
    if (tr.compatibilityTier === 'relative') return 'REL'
    if (tr.compatibilityLabel.includes('+2')) return '+2'
    if (tr.compatibilityLabel.includes('+7')) return '+7'
    if (tr.compatibilityTier === 'diagonal') return 'DIAG'
    return 'BR'
  }

  return (
    <svg
      className="asf-arc-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Harmonic set progression across ${tracks.length} tracks from ${minVal} to ${maxVal} BPM`}
    >
      <defs>
        <linearGradient id="asfArcFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#ff5a1f" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {yTicks.map((tick) => {
        const ratio = (tick - domainMin) / Math.max(1, domainMax - domainMin)
        const y = padTop + (1 - ratio) * plotH
        return (
          <g key={tick}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="#1f2533"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
            <text
              x={padLeft - 8}
              y={y + 4}
              textAnchor="end"
              fill="#7c8599"
              fontSize="10"
              fontFamily="var(--pm, monospace)"
            >
              {tick}
            </text>
          </g>
        )
      })}

      {areaPath ? <path d={areaPath} fill="url(#asfArcFill)" /> : null}
      {linePath ? (
        <path
          d={linePath}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}

      {transitions.map((tr, idx) => {
        const p1 = points[idx]
        const p2 = points[idx + 1]
        if (!p1 || !p2) return null
        const mx = (p1.x + p2.x) / 2
        const my = (p1.y + p2.y) / 2 - 12
        const color = tr.compatibilityScore >= 90 ? '#34d399' : tr.compatibilityScore >= 80 ? '#ff8c5a' : '#fbbf24'
        return (
          <g key={tr.index}>
            <rect
              x={mx - 13}
              y={my - 9}
              width="26"
              height="15"
              rx="4"
              fill="#0d111a"
              stroke={color}
              strokeWidth="1"
            />
            <text
              x={mx}
              y={my + 2}
              textAnchor="middle"
              fill={color}
              fontSize="9"
              fontWeight="700"
              fontFamily="var(--pm, monospace)"
            >
              {shortStepTag(tr)}
            </text>
          </g>
        )
      })}

      {points.map((pt) => {
        const fill = pt.track.hasTempoOutlier ? '#f87171' : '#34d399'
        return (
          <g key={pt.track.id}>
            {pt.track.hasTempoOutlier ? (
              <circle cx={pt.x} cy={pt.y} r="10" fill="rgba(248,113,113,0.22)" stroke="#f87171" strokeWidth="1" />
            ) : null}
            <circle cx={pt.x} cy={pt.y} r="5.5" fill={fill} stroke="#07090e" strokeWidth="2" />
            <text
              x={pt.x}
              y={pt.y - 11}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="var(--pm, monospace)"
            >
              {pt.track.effectiveBpm}
              {pt.track.hasTempoOutlier ? '*' : ''}
            </text>
            <rect
              x={pt.x - 16}
              y={height - 34}
              width="32"
              height="17"
              rx="4"
              fill="#151a26"
              stroke={pt.track.hasTempoOutlier ? '#f87171' : '#2d364a'}
              strokeWidth="1"
            />
            <text
              x={pt.x}
              y={height - 22}
              textAnchor="middle"
              fill="#fbbf24"
              fontSize="10"
              fontWeight="700"
              fontFamily="var(--pm, monospace)"
            >
              {pt.track.camelot}
            </text>
            <text
              x={pt.x}
              y={height - 5}
              textAnchor="middle"
              fill="#8a93a6"
              fontSize="9.5"
              fontFamily="var(--pm, monospace)"
            >
              #{pt.track.position}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function AiDjSetFlowPanel({ sourcePath = '/batch/' }: { sourcePath?: string }) {
  const initialPreset = CRATE_PRESETS[0]
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id)
  const [tracks, setTracks] = useState<CrateTrackInput[]>(() => initialPreset.tracks.map((t) => ({ ...t })))
  const [energyCurve, setEnergyCurve] = useState<EnergyCurve>(initialPreset.energyCurve)
  const [dawTarget, setDawTarget] = useState<DawTarget>(initialPreset.dawTarget)
  const [apiResult, setApiResult] = useState<SetFlowResponse | null>(null)
  const crateRevision = useRef(0)

  function invalidateDiagnostic() {
    crateRevision.current++
    setApiResult(null)
    setStatusMsg('')
  }
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const nextTrackNum = useRef(10)
  const copyTimer = useRef<number | null>(null)

  const localResult = useMemo(
    () => analyzeCrateLocally(tracks, energyCurve, dawTarget),
    [tracks, energyCurve, dawTarget],
  )

  const result = apiResult ?? localResult
  const outlierIds = useMemo(() => new Set(result.outliers.map((o) => o.trackId)), [result.outliers])
  const needsRenameCount = result.filenameAudit.needsRenameCount
  const showFullProBridge = needsRenameCount > 3 || tracks.length > 3
  const proHref = sourcePath === '/batch/' ? '#pro' : '/batch/?from=ai-set-flow&workflow=naming-audit#pro'
  const freeBatchHref = sourcePath === '/batch/' ? '#main' : '/batch/?from=ai-set-flow'
  const sampleProFiles = result.filenameAudit.items.slice(0, 3)
  const sampleTrack = result.orderedTracks[0]
  const sampleAudit = sampleProFiles[0]

  function applyPreset(presetId: string) {
    const preset = CRATE_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setActivePresetId(preset.id)
    setTracks(preset.tracks.map((t) => ({ ...t })))
    setEnergyCurve(preset.energyCurve)
    setDawTarget(preset.dawTarget)
    invalidateDiagnostic()
    setStatusMsg(`Loaded ${preset.title}`)
  }

  function updateTrack(id: string, patch: Partial<CrateTrackInput>) {
    setActivePresetId('custom')
    invalidateDiagnostic()
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function fixOutlier(trackId: string, suggestedBpm: number) {
    invalidateDiagnostic()
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, bpm: suggestedBpm } : t)))
    setStatusMsg(`Corrected BPM to ${suggestedBpm} BPM and re-sequenced set.`)
  }

  function fixAllOutliers() {
    if (!result.outliers.length) return
    const fixes = new Map(result.outliers.map((o) => [o.trackId, o.suggestedBpm]))
    invalidateDiagnostic()
    setTracks((prev) => prev.map((t) => (fixes.has(t.id) ? { ...t, bpm: fixes.get(t.id)! } : t)))
    setStatusMsg(`Resolved ${fixes.size} half/double-time BPM outlier${fixes.size === 1 ? '' : 's'}.`)
  }

  function addTrack() {
    if (tracks.length >= 30) return
    const num = nextTrackNum.current++
    const anchor = result.metrics.anchorBpm || 124
    const key = NEW_TRACK_KEYS[num % NEW_TRACK_KEYS.length]
    setActivePresetId('custom')
    invalidateDiagnostic()
    setTracks((prev) => [
      ...prev,
      {
        id: `custom_${num}`,
        label: `Club_Tool_${num}.wav`,
        bpm: Math.min(200, Math.max(60, Math.round(anchor + ((num % 3) - 1) * 1.5))),
        camelot: key,
        energy: 3,
      },
    ])
  }

  function removeTrack(id: string) {
    if (tracks.length <= 2) return
    setActivePresetId('custom')
    invalidateDiagnostic()
    setTracks((prev) => prev.filter((t) => t.id !== id))
  }

  async function runDiagnostic() {
    if (busy || tracks.length < 2) return
    const revision = crateRevision.current
    setBusy(true)
    setStatusMsg('Running harmonic graph & mix-prep diagnostic…')
    try {
      const { result: fresh, source } = await requestAiSetFlow(tracks, energyCurve, dawTarget)
      if (revision !== crateRevision.current) return
      setApiResult(fresh)
      setStatusMsg(
        fresh.mode === 'ai'
          ? 'AI Producer Engine refined your booth cues.'
          : source === 'api'
            ? 'Set-flow and DAW mix-prep checklist verified.'
            : 'Updated locally in browser — zero audio uploaded.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copySetSheet() {
    const md = exportSetSheetMarkdown(result)
    try {
      await navigator.clipboard.writeText(md)
      setCopied(true)
      if (copyTimer.current) window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setStatusMsg('Clipboard blocked — use Download .md or .csv instead.')
    }
  }

  return (
    <div
      className="asf-deck"
      data-ai-set-flow={sourcePath}
      data-mode={result.mode}
    >
      {/* ── Top Hardware Faceplate ── */}
      <div className="asf-topbar">
        <div className="asf-title-block">
          <div className="asf-channel-row">
            <span className="asf-led" aria-hidden="true" />
            <span className="asf-silkscreen">CH 04 // AI PRODUCER DECK</span>
            <span className={`asf-mode-pill ${result.mode === 'ai' ? 'is-ai' : ''}`}>
              {result.mode === 'ai' ? 'AI Producer Engine' : 'Camelot Graph Engine'}
            </span>
          </div>
          <h2 id="ai-set-flow-title" className="asf-heading">
            AI Producer DJ Set-Flow &amp; Mix-Prep Diagnostic
          </h2>
          <p className="asf-subtitle">
            Catch half-time BPM traps, sequence tracks on the Camelot wheel, and export bar-aligned booth cue sheets for your DAW or USB crate.
          </p>
        </div>

        <div className="asf-topbar-meters">
          <span className="asf-privacy-badge">
            <span className="asf-led is-emerald" aria-hidden="true" />
            Zero audio uploaded · Titles stay local
          </span>
          <div className="asf-score-dial" aria-label={`Set flow score ${result.metrics.flowScore} out of 100`}>
            <span className="asf-score-label">FLOW</span>
            <strong className="asf-score-num">{result.metrics.flowScore}</strong>
            <span className="asf-score-max">/100</span>
          </div>
        </div>
      </div>

      {/* ── 3 Instant 1-Click Producer Crate Presets ── */}
      <div className="asf-presets" role="group" aria-label="Producer crate presets">
        {CRATE_PRESETS.map((preset) => {
          const active = activePresetId === preset.id
          return (
            <button
              key={preset.id}
              type="button"
              className={`asf-preset-pad ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => applyPreset(preset.id)}
            >
              <span className="asf-pad-num">{preset.padNum}</span>
              <span className="asf-pad-copy">
                <strong>{preset.title}</strong>
                <small>{preset.subtitle}</small>
              </span>
              <span className="asf-pad-led" aria-hidden="true" />
            </button>
          )
        })}
      </div>

      {/* ── Half-Time / Double-Time Outlier Alert Banner ── */}
      {result.outliers.length > 0 ? (
        <div className="asf-outlier-banner" role="status">
          <div className="asf-outlier-head">
            <div className="asf-outlier-title">
              <span className="asf-outlier-chip">OUTLIER AUDIT</span>
              <span>
                {result.outliers.length} half/double-time BPM misread{result.outliers.length === 1 ? '' : 's'} flagged against {result.metrics.anchorBpm} BPM crate anchor
              </span>
            </div>
            {result.outliers.length > 1 ? (
              <button type="button" className="asf-fix-all-btn" onClick={fixAllOutliers}>
                Fix all {result.outliers.length} outliers
              </button>
            ) : null}
          </div>
          <div className="asf-outlier-list">
            {result.outliers.map((out) => (
              <div key={out.trackId} className="asf-outlier-item">
                <div className="asf-outlier-meta">
                  <div className="asf-outlier-track">
                    {out.label} · <span>{out.detectedBpm} BPM → {out.suggestedBpm} BPM</span>
                  </div>
                  <div className="asf-outlier-reason">{out.reason}</div>
                </div>
                <button
                  type="button"
                  className="asf-fix-btn"
                  onClick={() => fixOutlier(out.trackId, out.suggestedBpm)}
                >
                  Fix {out.direction === 'double' ? '2×' : '½×'} ({out.suggestedBpm} BPM)
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="asf-outlier-banner is-clean" role="status">
          <span className="asf-clean-text">
            <span className="asf-led is-emerald" aria-hidden="true" />
            Tempo grid verified — zero half-time or double-time outliers across {result.metrics.trackCount} tracks (anchor {result.metrics.anchorBpm} BPM).
          </span>
        </div>
      )}

      {/* ── Main Two-Column Hardware Workspace ── */}
      <div className="asf-workspace">
        {/* LEFT: Hardware OLED Oscilloscope + Routing Controls + Editable Crate */}
        <div className="asf-console-col">
          <div className="asf-oled-card">
            <div className="asf-oled-head">
              <span className="asf-oled-title">HARMONIC FLOW &amp; BPM ARC // OPTIMIZED ORDER</span>
              <div className="asf-oled-legend">
                <span className="asf-legend-item">
                  <span className="asf-legend-dot" style={{ background: '#34d399' }} />
                  Grid-locked
                </span>
                <span className="asf-legend-item">
                  <span className="asf-legend-dot" style={{ background: '#f87171' }} />
                  Outlier (*)
                </span>
                <span className="asf-legend-item">
                  <span className="asf-legend-dot" style={{ background: '#fbbf24' }} />
                  BPM curve
                </span>
              </div>
            </div>
            <HarmonicFlowSvg tracks={result.orderedTracks} transitions={result.transitions} />
          </div>

          <div className="asf-controls-panel">
            <div className="asf-controls-grid">
              <div className="asf-control-group">
                <span className="asf-control-label">ENERGY CURVE</span>
                <div className="asf-seg-group" role="group" aria-label="Energy curve">
                  {ENERGY_CURVE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="asf-seg-btn"
                      aria-pressed={energyCurve === opt.value}
                      onClick={() => {
                        setEnergyCurve(opt.value)
                        invalidateDiagnostic()
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="asf-control-group">
                <span className="asf-control-label">DAW / DECK TARGET</span>
                <div className="asf-seg-group" role="group" aria-label="DAW target">
                  {DAW_TARGET_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className="asf-seg-btn"
                      aria-pressed={dawTarget === opt.value}
                      onClick={() => {
                        setDawTarget(opt.value)
                        invalidateDiagnostic()
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="asf-status-note" id="asf-data-notice">
              Running the diagnostic sends BPM, Camelot key, energy level, energy curve and DAW target to the server. An AI provider may also receive these settings and calculated mix data. Tracks are numbered in input order. Audio, titles and filenames stay on your device.
            </p>
            <div className="asf-analyze-bar">
              <button
                type="button"
                className="asf-analyze-btn"
                aria-describedby="asf-data-notice"
                disabled={busy || tracks.length < 2}
                onClick={() => void runDiagnostic()}
              >
                {busy ? 'Analyzing crate…' : 'Run AI Set-Flow Diagnostic'}
              </button>
              <span className="asf-status-note" role="status">
                {statusMsg || 'Live harmonic preview · Click for full producer mix notes'}
              </span>
            </div>
          </div>

          <div className="asf-crate-bay">
            <div className="asf-crate-head">
              <h3>
                Editable Crate Tracks
                <span className="asf-crate-count">({tracks.length}/30)</span>
              </h3>
              <button
                type="button"
                className="asf-add-btn"
                disabled={tracks.length >= 30}
                onClick={addTrack}
              >
                + Add track
              </button>
            </div>

            <div className="asf-crate-cols-head" aria-hidden="true">
              <span>TITLE / LOOP LABEL</span>
              <span>BPM</span>
              <span>CAMELOT</span>
              <span>ENERGY</span>
              <span />
            </div>

            <div className="asf-crate-list" role="list" aria-label="Crate track editor">
              {tracks.map((track, idx) => {
                const isFlagged = outlierIds.has(track.id)
                const energy = track.energy ?? 3
                return (
                  <div
                    key={track.id}
                    role="listitem"
                    className={`asf-crate-row ${isFlagged ? 'is-outlier' : ''}`}
                  >
                    <input
                      type="text"
                      className="asf-input asf-input-title"
                      aria-label={`Track ${idx + 1} title`}
                      autoComplete="off"
                      spellCheck={false}
                      value={track.label}
                      maxLength={120}
                      onChange={(e) => updateTrack(track.id, { label: e.target.value })}
                    />
                    <input
                      type="number"
                      className="asf-input is-bpm"
                      aria-label={`Track ${idx + 1} BPM`}
                      value={Number.isFinite(track.bpm) ? track.bpm : ''}
                      min={30}
                      max={300}
                      step={0.5}
                      onChange={(e) => {
                        const parsed = Number(e.target.value)
                        if (Number.isFinite(parsed)) {
                          updateTrack(track.id, { bpm: parsed })
                        }
                      }}
                    />
                    <select
                      className="asf-select"
                      aria-label={`Track ${idx + 1} Camelot key`}
                      value={track.camelot}
                      onChange={(e) => updateTrack(track.id, { camelot: e.target.value })}
                    >
                      {CAMELOT_WHEEL.map((k) => (
                        <option key={k.code} value={k.code}>
                          {k.code} · {k.shortKey}
                        </option>
                      ))}
                    </select>
                    <div className="asf-energy-pips" role="group" aria-label={`Track ${idx + 1} energy level`}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          className={`asf-pip-btn ${lvl <= energy ? 'is-lit' : ''} ${lvl >= 4 ? 'is-high' : ''}`}
                          aria-label={`Energy ${lvl} of 5`}
                          aria-pressed={energy === lvl}
                          onClick={() => updateTrack(track.id, { energy: lvl })}
                        >
                          <span aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="asf-remove-btn"
                      aria-label={`Remove ${track.label}`}
                      disabled={tracks.length <= 2}
                      onClick={() => removeTrack(track.id)}
                    >
                      ×
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: Warm Archival Studio Booth Cue Sheet */}
        <div className="asf-sheet-col" aria-label="Booth transition cue sheet">
          <div className="asf-sheet-head">
            <div className="asf-sheet-title-wrap">
              <span className="asf-sheet-stamp">BOOTH CUE SHEET // {result.energyCurve.toUpperCase()}</span>
              <h3>Transition Cue Timeline</h3>
            </div>
            <div className="asf-sheet-actions">
              <button type="button" className="asf-sheet-btn is-primary" onClick={() => void copySetSheet()}>
                {copied ? 'Copied!' : 'Copy Sheet'}
              </button>
              <button
                type="button"
                className="asf-sheet-btn"
                onClick={() => downloadTextFile('loopbatch-set-flow.csv', exportSetSheetCsv(result), 'text/csv;charset=utf-8')}
              >
                .csv
              </button>
              <button
                type="button"
                className="asf-sheet-btn"
                onClick={() => downloadTextFile('loopbatch-set-flow.md', exportSetSheetMarkdown(result), 'text/markdown;charset=utf-8')}
              >
                .md
              </button>
            </div>
          </div>

          <p className="asf-sheet-summary">{result.summary}</p>

          <div className="asf-sheet-kpis">
            <div className="asf-kpi">
              <span>BPM RANGE</span>
              <strong>{result.metrics.minBpm}–{result.metrics.maxBpm}</strong>
            </div>
            <div className="asf-kpi">
              <span>HARMONIC SAFE</span>
              <strong>{result.metrics.harmonicLockCount}/{result.metrics.transitionCount}</strong>
            </div>
            <div className="asf-kpi">
              <span>KEY-LOCK FLAGS</span>
              <strong>{result.metrics.keyLockWarningCount}</strong>
            </div>
          </div>

          {tracks.length > 3 ? (
            <p className="asf-cue-tier-note">
              Cue sheet export (.csv / .md) is free. Need to batch-rename real WAV/MP3/M4A files? Free renames 3 loops/ZIP;{' '}
              <a href={proHref} className="asf-cue-tier-link">
                LoopBatch Pro ($4.99 once) renames up to 50 loops/batch + mapping.csv →
              </a>
            </p>
          ) : null}

          <ol className="asf-cue-list">
            {result.transitions.map((tr) => {
              const pitchLabel = `${tr.pitchShiftPct > 0 ? '+' : ''}${tr.pitchShiftPct}%`
              return (
                <li key={tr.index} className="asf-cue-card">
                  <div className="asf-cue-top">
                    <div className="asf-cue-pair">
                      <span className="asf-cue-idx">{tr.index}</span>
                      <span className="asf-cue-name">{tr.fromLabel}</span>
                      <span className="asf-cue-arrow" aria-hidden="true">→</span>
                      <span className="asf-cue-name">{tr.toLabel}</span>
                    </div>
                    <span className={`asf-compat-badge is-${tr.compatibilityTier}`}>
                      {tr.compatibilityLabel}
                    </span>
                  </div>

                  <div className="asf-cue-metrics">
                    <span className="asf-metric-pill">
                      {tr.fromCamelot} → {tr.toCamelot}
                    </span>
                    <span className="asf-metric-pill">
                      {tr.fromEffectiveBpm} → {tr.toEffectiveBpm} BPM ({pitchLabel})
                    </span>
                    <span className="asf-metric-pill">{tr.blendWindow}</span>
                    {tr.keyLockWarning ? (
                      <span className="asf-metric-pill is-keylock">Key-Lock &gt;4%</span>
                    ) : null}
                  </div>

                  <p className="asf-cue-tip">{tr.producerTip}</p>
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {/* ── Bottom Split: DAW Mix-Prep Checklist + Filename Standard Audit ── */}
      <div className="asf-prep-grid">
        <div className="asf-prep-card">
          <div className="asf-prep-head">
            <h3>DAW &amp; DJ Mix-Prep Checklist</h3>
            <span className="asf-prep-tag">{result.dawName}</span>
          </div>
          <ul className="asf-checklist">
            {result.dawChecklist.map((item) => (
              <li key={item.id} className="asf-check-item">
                <span className={`asf-priority-dot is-${item.priority}`} aria-hidden="true" />
                <div className="asf-check-body">
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="asf-privacy-foot">
            <span>
              Need to convert plug-in PDC samples or align DAW track latency before bouncing stems?{' '}
              <a href="/samples-to-ms/" className="asf-inline-link">
                Samples to ms &amp; DAW Latency Calculator →
              </a>
              {' · '}
              <a href="/guides/ableton-auto-detect-bpm/" className="asf-inline-link">
                Ableton Auto-Detect BPM Guide →
              </a>
            </span>
          </div>
        </div>

        <div className="asf-prep-card">
          <div className="asf-prep-head">
            <h3>Filename Naming Audit</h3>
            <span className="asf-prep-tag">
              {result.filenameAudit.standard} · {result.filenameAudit.compliantCount}/{result.orderedTracks.length} clean
            </span>
          </div>
          <ul className="asf-audit-list">
            {result.filenameAudit.items.map((item) => (
              <li key={item.trackId} className="asf-audit-row">
                <div className="asf-audit-top">
                  <span className="asf-audit-old">{item.currentLabel}</span>
                  <span className={`asf-audit-status is-${item.status}`}>
                    {item.status === 'pass' ? 'STANDARD' : item.status === 'fix-bpm' ? 'FIX BPM' : 'ADD TAGS'}
                  </span>
                </div>
                <div className="asf-audit-new">→ {item.suggestedFilename}</div>
              </li>
            ))}
          </ul>

          {showFullProBridge ? (
            <div className="asf-pro-bridge is-highlight" data-asf-pro-bridge="highlight">
              <span className="asf-pro-eyebrow">LOOPBATCH PRO · $4.99 ONE-TIME</span>
              <h4 className="asf-pro-heading">
                {needsRenameCount > 0
                  ? `Ready to batch-rename all ${needsRenameCount} files to BPM_Key_Title + export mapping.csv?`
                  : `Ready to batch-rename all ${tracks.length} loops to BPM_Key_Title + export mapping.csv?`}
              </h4>
              <p className="asf-pro-copy">
                Free tier renames 3 loops per ZIP. LoopBatch Pro processes up to 50 loops/batch (64 MB total) with custom BPM_Key_Title naming + CSV manifest.
              </p>
              <details className="asf-pro-sample">
                <summary>See a sample Pro ZIP file list &amp; mapping.csv</summary>
                <div className="asf-pro-sample-code">
                  {sampleProFiles.map((item) => (
                    <div key={item.trackId}>{item.suggestedFilename}</div>
                  ))}
                  <div className="asf-pro-sample-divider">mapping.csv</div>
                  <div>Original,Exported,BPM,Key,Camelot</div>
                  {sampleTrack && sampleAudit ? (
                    <div>
                      {sampleAudit.currentLabel},{sampleAudit.suggestedFilename},{sampleTrack.effectiveBpm},{sampleTrack.keyName},{sampleTrack.camelot}
                    </div>
                  ) : null}
                </div>
              </details>
              <ul className="asf-pro-trust">
                <li>Unlocks Pro in this browser immediately after payment confirms (up to 50 loops/batch).</li>
                <li>One-time $4.99 USD before tax. No subscription.</li>
                <li>100% offline Web Audio decoding — your audio files never upload to any server.</li>
              </ul>
              <div className="asf-pro-actions">
                <a href={proHref} className="asf-pro-cta" data-asf-pro-bridge-cta="true">
                  Review LoopBatch Pro — $4.99 once
                </a>
                <a href={freeBatchHref} className="asf-pro-fallback">
                  Keep exporting 3 loops at a time for free
                </a>
              </div>
            </div>
          ) : (
            <div className="asf-pro-bridge is-compact" data-asf-pro-bridge="compact">
              <p className="asf-pro-copy">
                Free tier renames 3 loops per ZIP locally. Scaling up a sample pack? LoopBatch Pro processes up to 50 loops/batch (64 MB total) with BPM_Key_Title + mapping.csv — one-time $4.99 USD before tax. No subscription.
              </p>
              <a href={proHref} className="asf-pro-cta is-compact" data-asf-pro-bridge-cta="true">
                Review LoopBatch Pro — $4.99 once
              </a>
            </div>
          )}

          <div className="asf-privacy-foot">
            <span>Filename checks run locally. Copied and downloaded cue sheets include your track titles.</span>
          </div>
        </div>
      </div>
    </div>
  )
}
