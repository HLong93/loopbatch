'use client'

import { useEffect, useRef, useState } from 'react'
import {
  LOOP_BATCH_MAX_FILE_MB,
  LOOP_BATCH_MAX_SECONDS,
  LOOP_FREE_MAX_LOOPS,
  LOOP_PRO_MAX_LOOPS,
  LOOP_PRO_MAX_TOTAL_MB,
  LOOP_PRO_PRICE,
  calculateLoopLength,
  fourBarExampleInput,
  getLoopMeter,
  loopLengthDefaults,
  loopMeterOptions,
  loopModeOptions,
  switchLoopLengthMode,
  validateLoopLengthField,
  type LoopLengthInput,
  type LoopLengthMode,
  type LoopMeterKey,
  type LoopNumericField,
} from '@/lib/loop-length'
import { PrintButton, StudioSheet } from './StudioSheet'
import s from './LoopLengthCalculator.module.css'

function CopyReadout({ value, primary = false }: { value: string; primary?: boolean }) {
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
        className={`${s.copyBtn}${primary ? ` ${s.copyBtnPrimary}` : ''}${copied ? ` ${s.copyBtnCopied}` : ''}`}
        aria-label={`${copied ? 'Copied' : 'Copy'} ${value}`}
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
  const [input, setInput] = useState<LoopLengthInput>(loopLengthDefaults)

  useEffect(() => {
    function applyHashExample() {
      if (window.location.hash === '#four-bar-example') {
        setInput(fourBarExampleInput)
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
  const secondError = validateLoopLengthField(activeField, input[activeField])
  const result = calculateLoopLength(input)
  const invalid = !result

  function setMode(mode: LoopLengthMode) {
    setInput(prev => switchLoopLengthMode(prev, mode))
  }

  function setMeter(nextMeter: LoopMeterKey) {
    setInput(prev => ({ ...prev, meter: nextMeter }))
  }

  function updateField(key: LoopNumericField, value: string) {
    setInput(prev => ({ ...prev, [key]: value }))
  }

  const secondLabel = reverse ? 'Exact length (seconds)' : meter.tempoLabel

  const sheetFields: [string, string][] = result
    ? [
        ['Direction', reverse ? 'Seconds to BPM' : 'Bars to seconds'],
        ['Time signature', `${result.meter.signature} (${result.meter.beatUnitDetail})`],
        ['Bars', String(result.bars)],
        [secondLabel, reverse ? result.durationText : result.tempoText],
        [result.primaryLabel, result.primaryValue],
        ['Total beats', String(result.beats)],
        ['Beat unit', result.meter.beatUnitDetail],
      ]
    : []

  return (
    <div className={`musicCalc ${s.root}`} data-clarity-mask="true">
      <div className={s.deck}>
        <div className={s.controls}>
          <fieldset className={s.group}>
            <legend>Direction</legend>
            <div className={s.seg} role="group" aria-label="Conversion direction">
              {loopModeOptions.map(opt => (
                <button
                  key={opt.value}
                  type="button"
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
                  value={input.bars}
                  onChange={e => updateField('bars', e.target.value)}
                  aria-invalid={!!barsError}
                  aria-describedby={barsError ? 'loop-bars-error' : undefined}
                />
              </label>
              {barsError && (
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
                  value={input[activeField]}
                  onChange={e => updateField(activeField, e.target.value)}
                  aria-invalid={!!secondError}
                  aria-describedby={secondError ? 'loop-value-error' : undefined}
                />
              </label>
              {secondError && (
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
              onClick={() => setInput(loopLengthDefaults)}
            >
              Reset defaults
            </button>
            <PrintButton disabled={invalid} />
          </div>
        </div>

        <div aria-live="polite" aria-atomic="true" className={`musicResult ${s.oled}`}>
          {result ? (
            <>
              <div className={s.oledHead}>
                <span className={s.oledSummary}>
                  {result.bars} {result.bars === 1 ? 'bar' : 'bars'}, {result.meter.signature},{' '}
                  {reverse ? result.durationText : result.tempoText}
                </span>
                <span
                  className={`${s.statusPill} ${result.batchEligible ? s.statusEligible : s.statusLong}`}
                >
                  {result.batchEligible
                    ? `Batch ready (≤${LOOP_BATCH_MAX_SECONDS} s)`
                    : `Over ${LOOP_BATCH_MAX_SECONDS} s cap`}
                </span>
              </div>

              <dl className={s.rows}>
                <div className={`${s.row} ${s.rowPrimary}`} data-result-primary="true">
                  <dt>{result.primaryLabel}</dt>
                  <dd>
                    <CopyReadout value={result.primaryValue} primary />
                  </dd>
                </div>

                <div className={s.row}>
                  <dt>Total beats</dt>
                  <dd>
                    <CopyReadout value={String(result.beats)} />
                  </dd>
                </div>

                <div className={s.row}>
                  <dt>Beat unit</dt>
                  <dd className={s.unitValue}>{result.meter.beatUnitDetail}</dd>
                </div>
              </dl>

              <div className={s.formulaFoot}>
                <span className={s.formulaCode}>{result.formulaTrace}</span>
                <span>Click a value to copy.</span>
              </div>
            </>
          ) : (
            <div className={s.invalidState}>
              <strong>No result</strong>
              <p>Check the highlighted fields to calculate loop length or tempo.</p>
            </div>
          )}
        </div>
      </div>

      {result && (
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
      )}

      <p className={s.contextLink}>
        Need to change a loop’s tempo?{' '}
        <a href="/tempo-change-calculator/">Calculate playback rate, speed % and new duration</a>
      </p>

      <StudioSheet title="Loop length & tempo" fields={sheetFields}>
        {invalid && <p>Check your inputs before printing.</p>}
      </StudioSheet>
    </div>
  )
}
