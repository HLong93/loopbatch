'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  LOOP_BATCH_MAX_FILE_MB,
  LOOP_BATCH_MAX_SECONDS,
  LOOP_FREE_MAX_LOOPS,
  LOOP_PRO_MAX_LOOPS,
  LOOP_PRO_MAX_TOTAL_MB,
  LOOP_PRO_PRICE,
  calculateLoopLength,
  calculateSongSectionRows,
  fourBarExampleInput,
  getLoopMeter,
  loopLengthDefaults,
  loopMeterOptions,
  loopModeOptions,
  songLengthPresets,
  transitionLoopLengthMode,
  validateLoopLengthField,
  type LoopLengthInput,
  type LoopLengthMode,
  type LoopMeterKey,
  type LoopModeCarryOverNotice,
  type LoopNumericField,
  type SongLengthPreset,
} from '@/lib/loop-length'
import { PrintButton, StudioSheet } from './StudioSheet'
import s from './LoopLengthCalculator.module.css'

const emptySubscribe = () => () => {}

function useCalculatorReady(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false)
}

function CopyReadout({
  value,
  primary = false,
  disabled = false,
}: {
  value: string
  primary?: boolean
  disabled?: boolean
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef(0)
  const version = useRef(0)
  const manualInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setState('idle')
    return () => {
      version.current++
      clearTimeout(timer.current)
    }
  }, [value])

  useEffect(() => {
    if (state === 'failed') {
      manualInput.current?.focus()
      manualInput.current?.select()
    }
  }, [state])

  async function handleCopy() {
    if (disabled) return
    const id = ++version.current
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(value)
      if (id !== version.current) return
      setState('copied')
      timer.current = window.setTimeout(() => setState('idle'), 1400)
    } catch {
      if (id === version.current) setState('failed')
    }
  }

  const copied = state === 'copied'
  return (
    <span className={s.copyWrap}>
      <button
        type="button"
        disabled={disabled}
        className={`${s.copyBtn}${primary ? ` ${s.copyBtnPrimary}` : ''}${copied ? ` ${s.copyBtnCopied}` : ''}`}
        aria-label={disabled ? value : `${copied ? 'Copied' : 'Copy'} ${value}`}
        onClick={handleCopy}
      >
        <strong>{value}</strong>
        {copied && <span className={s.copiedTag} aria-hidden="true">Copied</span>}
      </button>
      {state === 'failed' && (
        <span className={s.manualCopy} role="alert">
          <span>Copy manually:</span>
          <input ref={manualInput} readOnly aria-label={`Copy ${value} manually`} value={value} />
        </span>
      )}
    </span>
  )
}

export default function LoopLengthCalculator() {
  const ready = useCalculatorReady()
  const [input, setInput] = useState<LoopLengthInput>(loopLengthDefaults)
  const [carryOverNotice, setCarryOverNotice] = useState<LoopModeCarryOverNotice | null>(null)

  useEffect(() => {
    function applyHashExample() {
      if (window.location.hash === '#four-bar-example') {
        setInput(fourBarExampleInput)
        setCarryOverNotice(null)
      }
    }
    applyHashExample()
    window.addEventListener('hashchange', applyHashExample)
    return () => window.removeEventListener('hashchange', applyHashExample)
  }, [])

  const meter = getLoopMeter(input.meter)
  const reverse = input.mode === 'reverse'
  const activeField: LoopNumericField = reverse ? 'seconds' : 'bpm'
  const barsError = validateLoopLengthField('bars', input.bars)
  const rawSecondError = validateLoopLengthField(activeField, input[activeField])
  const activeCarryOver =
    carryOverNotice && carryOverNotice.field === activeField && rawSecondError ? carryOverNotice : null
  const secondError = activeCarryOver ? activeCarryOver.shortError : rawSecondError
  const result = calculateLoopLength(input)
  const invalid = !result

  function setMode(mode: LoopLengthMode) {
    const { nextInput, carryOverNotice: notice } = transitionLoopLengthMode(input, mode)
    setInput(nextInput)
    setCarryOverNotice(notice)
  }

  function setMeter(nextMeter: LoopMeterKey) {
    setInput(prev => ({ ...prev, meter: nextMeter }))
    setCarryOverNotice(null)
  }

  function updateField(key: LoopNumericField, value: string) {
    setInput(prev => ({ ...prev, [key]: value }))
    setCarryOverNotice(null)
  }

  function resetDefaults() {
    setInput(loopLengthDefaults)
    setCarryOverNotice(null)
  }

  function applySongPreset(preset: SongLengthPreset) {
    const nextInput: LoopLengthInput = {
      mode: 'forward',
      meter: preset.meter,
      bars: preset.bars,
      bpm: preset.bpm,
      seconds: input.seconds,
    }
    const nextResult = calculateLoopLength(nextInput)
    setInput(nextResult ? { ...nextInput, seconds: nextResult.durationValue } : nextInput)
    setCarryOverNotice(null)
  }

  const sectionRows = result ? calculateSongSectionRows(result.tempoBpm, input.meter) : []

  const secondLabel = reverse ? 'Exact length (seconds)' : meter.tempoLabel

  const sheetFields: [string, string][] = result
    ? [
        ['Direction', reverse ? 'Seconds to BPM' : 'Bars to seconds'],
        ['Time signature', `${result.meter.signature} (${result.meter.beatUnitDetail})`],
        ['Bars', String(result.bars)],
        [secondLabel, reverse ? result.durationText : result.tempoText],
        [result.primaryLabel, result.primaryValue],
        ['Song length (m:ss)', result.songLengthText],
        ['Total beats', String(result.beats)],
        ['Beat unit', result.meter.beatUnitDetail],
      ]
    : []

  return (
    <div
      className={`musicCalc ${s.root}`}
      data-clarity-mask="true"
      data-calculator-ready={ready ? 'true' : 'false'}
      aria-busy={!ready || undefined}
    >
      <div className={s.deck}>
        <div className={s.controls}>
          <fieldset className={s.group}>
            <legend>Direction</legend>
            <div className={s.seg} role="group" aria-label="Conversion direction">
              {loopModeOptions.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!ready}
                  className={s.segBtn}
                  aria-pressed={input.mode === opt.value}
                  onClick={() => setMode(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={s.group}>
            <legend>Time signature</legend>
            <div className={s.seg} role="group" aria-label="Time signature">
              {loopMeterOptions.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!ready}
                  className={`${s.segBtn} ${s.meterBtn}`}
                  aria-pressed={input.meter === opt.value}
                  onClick={() => setMeter(opt.value)}
                >
                  <span className={s.meterSig}>{opt.signature}</span>
                  <span className={s.meterUnit}>{opt.shortUnit}</span>
                </button>
              ))}
            </div>
            {meter.unitNote && (
              <p className={s.meterNote} role="status">
                {meter.unitNote}
              </p>
            )}
          </fieldset>

          <div className={s.inputPair}>
            <div className={s.field}>
              <label htmlFor="loop-bars">
                Bars
                <input
                  id="loop-bars"
                  type="text"
                  autoComplete="off"
                  inputMode="numeric"
                  disabled={!ready}
                  value={input.bars}
                  onChange={e => updateField('bars', e.target.value)}
                  aria-invalid={ready ? !!barsError : undefined}
                  aria-describedby={ready && barsError ? 'loop-bars-error' : undefined}
                />
              </label>
              {ready && barsError && (
                <p id="loop-bars-error" className={s.error} role="alert">
                  {barsError}
                </p>
              )}
            </div>

            <div className={s.field}>
              <label htmlFor="loop-value">
                {secondLabel}
                <input
                  id="loop-value"
                  type="text"
                  autoComplete="off"
                  inputMode="decimal"
                  disabled={!ready}
                  value={input[activeField]}
                  onChange={e => updateField(activeField, e.target.value)}
                  aria-invalid={ready ? !!secondError : undefined}
                  aria-describedby={ready && secondError ? 'loop-value-error' : undefined}
                />
              </label>
              {ready && secondError && (
                <p id="loop-value-error" className={s.error} role="alert">
                  {secondError}
                </p>
              )}
            </div>
          </div>

          <div className={s.actions}>
            <button
              className="ss-secondary"
              type="button"
              disabled={!ready}
              onClick={resetDefaults}
            >
              Reset defaults
            </button>
            <PrintButton disabled={!ready || invalid} />
          </div>
        </div>

        <div aria-live="polite" aria-atomic="true" className={`musicResult ${s.oled}`}>
          {result ? (
            <>
              <div className={s.oledHead}>
                <span className={s.oledSummary}>
                  {!ready ? 'Example: ' : ''}
                  {result.bars} {result.bars === 1 ? 'bar' : 'bars'}, {result.meter.signature},{' '}
                  {reverse ? result.durationText : result.tempoText}
                </span>
                {ready ? (
                  <span
                    className={`${s.statusPill} ${result.batchEligible ? s.statusEligible : s.statusLong}`}
                  >
                    {result.batchEligible
                      ? `Batch ready (≤${LOOP_BATCH_MAX_SECONDS} s)`
                      : `Over ${LOOP_BATCH_MAX_SECONDS} s cap`}
                  </span>
                ) : (
                  <span className={`${s.statusPill} ${s.statusExample}`}>Static example</span>
                )}
              </div>

              <dl className={s.rows}>
                <div className={`${s.row} ${s.rowPrimary}`} data-result-primary="true">
                  <dt>{result.primaryLabel}</dt>
                  <dd>
                    <CopyReadout value={result.primaryValue} primary disabled={!ready} />
                  </dd>
                </div>

                <div className={s.row} data-song-length-readout="true">
                  <dt>Song length (m:ss)</dt>
                  <dd>
                    <CopyReadout value={result.songLengthText} disabled={!ready} />
                  </dd>
                </div>

                <div className={s.row}>
                  <dt>Total beats</dt>
                  <dd>
                    <CopyReadout value={String(result.beats)} disabled={!ready} />
                  </dd>
                </div>

                <div className={s.row}>
                  <dt>Beat unit</dt>
                  <dd className={s.unitValue}>{result.meter.beatUnitDetail}</dd>
                </div>
              </dl>

              <div className={s.formulaFoot}>
                <span className={s.formulaCode}>{result.formulaTrace}</span>
                <span>
                  {ready ? 'Click a value to copy.' : 'Read-only example until scripts finish loading.'}
                </span>
              </div>
            </>
          ) : (
            <div
              className={s.invalidState}
              data-invalid-reason={activeCarryOver ? 'switch-out-of-range' : 'invalid-input'}
            >
              <strong>{activeCarryOver ? activeCarryOver.headline : 'No result'}</strong>
              <p>
                {activeCarryOver
                  ? activeCarryOver.message
                  : 'Check the highlighted fields to calculate loop length or tempo.'}
              </p>
            </div>
          )}
        </div>
      </div>

      <p className={s.workedStrip}>
        <strong>Worked example:</strong> 4 bars of 4/4 at 120 BPM = 8.00 s (352,800 frames at 44.1 kHz). 64 bars at 124 BPM = 2:03.87. Trim the reverb tail first so extra decay does not drag the BPM reading down.
      </p>

      <section id="song-length-calculator" className={s.songModule} aria-labelledby="song-length-title">
        <div className={s.songHead}>
          <span className={s.songKicker}>SONG LENGTH CALCULATOR · FULL TRACK (M:SS)</span>
          <h2 id="song-length-title">Estimate full song length from total bars &amp; BPM</h2>
          <p className={s.songLead}>
            Load a standard song structure below or enter your own total bars above to see exact duration in both
            seconds and <code>m:ss</code>.
          </p>
        </div>

        <div className={s.songPresets} role="group" aria-label="Song length presets">
          {songLengthPresets.map(preset => {
            const active =
              input.mode === 'forward' &&
              input.meter === preset.meter &&
              input.bars.trim() === preset.bars &&
              input.bpm.trim() === preset.bpm
            return (
              <button
                key={preset.id}
                type="button"
                disabled={!ready}
                className={s.songPresetBtn}
                aria-pressed={active}
                onClick={() => applySongPreset(preset)}
              >
                <strong>{preset.label}</strong>
                <span>{preset.detail}</span>
              </button>
            )
          })}
        </div>

        {result && sectionRows.length > 0 && (
          <div className={s.songSections} aria-label={`Song section durations at ${result.tempoText}`}>
            {sectionRows.map(sec => (
              <div key={sec.id} className={s.songSectionCell}>
                <span className={s.songSectionLabel}>{sec.label}</span>
                <strong className={s.songSectionTime}>{sec.mmSsText}</strong>
                <span className={s.songSectionSec}>{sec.secondsText}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {!ready ? (
        <div
          className={s.loadingNotice}
          role="status"
          data-calculator-state="static-example"
        >
          <p className={s.loadingTitle}>Static example — controls unlock once scripts finish loading</p>
          <p className={s.loadingCopy}>
            The readout above shows the default 4/4, 4-bar, 120 BPM example (8 s). Editing and
            next-step batch or detector links stay hidden until the calculator is ready so values
            and links never go out of sync. If controls stay locked, enable JavaScript or reload
            the page.
          </p>
          <noscript>
            <p className={s.noscriptNote}>
              JavaScript is disabled in this browser. Enable JavaScript to edit values and run live
              loop length or BPM calculations.
            </p>
          </noscript>
        </div>
      ) : (
        result && (
          <aside className={s.handoff} aria-label="Next studio steps" data-batch-eligibility={result.eligibility}>
            {result.batchEligible ? (
              <div className={s.handoffCard}>
                <div className={s.handoffBody}>
                  <p className={s.handoffTitle}>
                    Ready for free batch renaming ({result.durationText} ≤ {LOOP_BATCH_MAX_SECONDS} s)
                  </p>
                  <p className={s.handoffCopy}>
                    Each WAV, MP3, or M4A file must also be ≤{LOOP_BATCH_MAX_FILE_MB} MB and ≤{LOOP_BATCH_MAX_SECONDS} s.
                    Free batches rename up to {LOOP_FREE_MAX_LOOPS} loops locally in your browser and download a ZIP.
                  </p>
                </div>
                <div className={s.handoffActions}>
                  <a href="/batch/" className={s.primaryCta}>
                    Rename up to 3 loops free
                  </a>
                </div>
              </div>
            ) : (
              <div className={`${s.handoffCard} ${s.handoffLong}`}>
                <div className={s.handoffBody}>
                  <p className={s.handoffTitle}>
                    Over Batch Rename’s {LOOP_BATCH_MAX_SECONDS} s per-file limit ({result.durationText})
                  </p>
                  <p className={s.handoffCopy}>
                    Batch Rename requires each WAV, MP3, or M4A file to be ≤{LOOP_BATCH_MAX_SECONDS} s and ≤
                    {LOOP_BATCH_MAX_FILE_MB} MB. Measure a longer single file locally in the BPM &amp; Key Detector, or trim
                    it to ≤{LOOP_BATCH_MAX_SECONDS} s first.
                  </p>
                </div>
                <div className={s.handoffActions}>
                  <a href="/bpm-key-detector/" className={s.detectorCta}>
                    Check BPM &amp; key in Detector
                  </a>
                </div>
              </div>
            )}

            <p className={s.pricingNote}>
              Need more than {LOOP_FREE_MAX_LOOPS} loops in one batch?{' '}
              <a href="/pricing/">Compare Free vs Pro</a> — Pro is {LOOP_PRO_PRICE} one-time for up to{' '}
              {LOOP_PRO_MAX_LOOPS} loops per batch ({LOOP_PRO_MAX_TOTAL_MB} MB total; each file ≤{LOOP_BATCH_MAX_FILE_MB} MB
              and ≤{LOOP_BATCH_MAX_SECONDS} s), with Key, Camelot tags, and a CSV manifest.
            </p>
          </aside>
        )
      )}

      <section className={s.batchPainHook} aria-labelledby="loop-batch-pain-heading">
        <h2 id="loop-batch-pain-heading">Done measuring one loop? Stop renaming a 40-file sample pack by hand.</h2>
        <p className={s.batchPainLead}>
          Checking one four-bar cut takes ten seconds. Checking BPM, musical key, and Camelot codes across a whole folder of exported WAV or MP3 loops eats an hour and leaves typo traps in your filenames.
        </p>
        <ul className={s.batchPainList}>
          <li>
            <strong>Free forever:</strong> All calculators plus up to <strong>3 loops per batch</strong> (BPM-only renamed ZIP, zero audio uploads).
          </li>
          <li>
            <strong>LoopBatch Pro ($4.99 one-time, no subscription):</strong> Up to <strong>50 loops and 64 MB per batch</strong> (WAV, MP3, or M4A up to 30s / 8 MB each), editable <strong>Key &amp; Camelot</strong> tags, half/double-time overrides, custom templates (<code>{'{name}_{bpm}BPM_{camelot}_{key}'}</code>), byte-identical ZIP export, and a formula-safe <code>mapping.csv</code> manifest.
          </li>
        </ul>
        <div className={s.batchPainActions}>
          <a href="/batch/" className={s.primaryCta}>
            Try 3 loops free in Batch Rename
          </a>
          <a href="/pricing/" className={s.detectorCta}>
            See Free vs. Pro ($4.99 once)
          </a>
        </div>
      </section>

      <p className={s.contextLink}>
        Speeding up or slowing down a track?{' '}
        <a href="/tempo-change-calculator/">Use the Tempo Change Calculator</a> to compute playback rate, speed %, and
        new song length—or measure an unknown MP3 first with the{' '}
        <a href="/mp3-bpm-calculator/">MP3 BPM Calculator</a>.
      </p>

      <StudioSheet title="Loop length & tempo" fields={sheetFields}>
        {invalid && <p>Check your inputs before printing.</p>}
      </StudioSheet>
    </div>
  )
}
