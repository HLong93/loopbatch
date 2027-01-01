'use client'

import { useEffect, useRef, useState } from 'react'
import {
  BUFFER_SIZE_PRESETS,
  PDC_PRESETS,
  SAMPLE_RATES,
  SAMPLE_SCENARIO_PRESETS,
  buildFrameReferenceTable,
  buildMsReferenceTable,
  calculateDawLatency,
  calculateSamplesConversion,
  dawLatencyDefaults,
  fmtNum,
  formatRateLabel,
  samplesDefaults,
  transitionSamplesMode,
  validateSamplesField,
  type DawLatencyInput,
  type MonitoringFeel,
  type SampleRateHz,
  type SamplesInput,
  type SamplesMode,
} from '@/lib/samples-to-ms'
import { PrintButton, StudioSheet } from './StudioSheet'
import s from './SamplesToMsStudio.module.css'

const FRAME_TABLE = buildFrameReferenceTable()
const MS_TABLE = buildMsReferenceTable()

const FEEL_CLASS: Record<MonitoringFeel, string> = {
  tight: s.feelTight,
  playable: s.feelPlayable,
  noticeable: s.feelNoticeable,
  sluggish: s.feelSluggish,
}

function CopyReadout({
  value,
  primary = false,
}: {
  value: string
  primary?: boolean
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
        {copied && (
          <span className={s.copiedTag} aria-hidden="true">
            Copied
          </span>
        )}
      </button>
      {state === 'failed' && (
        <span className={s.manualCopy} role="alert">
          <span>Copy manually:</span>
          <input
            ref={manualInput}
            readOnly
            aria-label={`Copy ${value} manually`}
            value={value}
          />
        </span>
      )}
    </span>
  )
}

export default function SamplesToMsStudio() {
  const [input, setInput] = useState<SamplesInput>(samplesDefaults)
  const [daw, setDaw] = useState<DawLatencyInput>(dawLatencyDefaults)
  const [activePresetId, setActivePresetId] = useState<string | null>('block-10ms')
  const converterRef = useRef<HTMLElement>(null)

  const reverse = input.mode === 'reverse'
  const activeField = reverse ? 'ms' : 'frames'
  const activeError = validateSamplesField(activeField, input[activeField])
  const conv = calculateSamplesConversion(input)

  const bufferError = validateSamplesField('bufferSamples', daw.bufferSamples)
  const pdcError = validateSamplesField('pluginPdcSamples', daw.pluginPdcSamples)
  const converterError = validateSamplesField('converterMs', daw.converterMs)
  const dawResult = calculateDawLatency(daw)

  function setRate(rate: SampleRateHz) {
    setInput(prev => ({ ...prev, rate }))
    setDaw(prev => ({ ...prev, rate }))
    setActivePresetId(null)
  }

  function setMode(mode: SamplesMode) {
    setInput(prev => transitionSamplesMode(prev, mode))
    setActivePresetId(null)
  }

  function updateConverterField(field: 'frames' | 'ms', value: string) {
    setInput(prev => ({ ...prev, [field]: value }))
    setActivePresetId(null)
  }

  function updateDawField(
    field: 'bufferSamples' | 'pluginPdcSamples' | 'converterMs',
    value: string,
  ) {
    setDaw(prev => ({ ...prev, [field]: value }))
    setActivePresetId(null)
  }

  function applyPreset(presetId: string) {
    const preset = SAMPLE_SCENARIO_PRESETS.find(p => p.id === presetId)
    if (!preset) return
    setInput(preset.converter)
    setDaw(preset.daw)
    setActivePresetId(preset.id)
  }

  function loadFramesRow(frames: number) {
    setInput(prev => ({ ...prev, mode: 'forward', frames: String(frames) }))
    setActivePresetId(null)
    converterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  function loadMsRow(ms: number) {
    setInput(prev => ({ ...prev, mode: 'reverse', ms: String(ms) }))
    setActivePresetId(null)
    converterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  function resetAll() {
    setInput(samplesDefaults)
    setDaw(dawLatencyDefaults)
    setActivePresetId('block-10ms')
  }

  const sheetFields: [string, string][] = []
  if (conv) {
    sheetFields.push(['Mode', reverse ? 'Milliseconds to frames' : 'Frames to milliseconds'])
    sheetFields.push(['Sample rate', `${conv.rate.toLocaleString('en-US')} Hz`])
    if (conv.mode === 'forward') {
      sheetFields.push(['Frames per channel', String(conv.frames)])
      sheetFields.push(['Duration', conv.durationMsText])
      sheetFields.push(['Duration (seconds)', conv.durationSecondsText])
    } else {
      sheetFields.push(['Target offset', `${fmtNum(conv.ms, 6)} ms`])
      sheetFields.push(['Exact frames', conv.exactFramesText])
      sheetFields.push(['Nearest whole frame', String(conv.nearestFrame)])
      sheetFields.push(['Rounding error', conv.roundingErrorFramesText])
      sheetFields.push(['Timing error', conv.timingErrorMsText])
    }
  }
  if (dawResult) {
    sheetFields.push(['DAW buffer size', `${dawResult.bufferSamples} samples`])
    sheetFields.push(['Plug-in PDC', `${dawResult.pluginPdcSamples} samples`])
    sheetFields.push(['Hardware overhead', dawResult.converterMsText])
    sheetFields.push(['Total round-trip latency', `${dawResult.totalRoundTripMsText} (${dawResult.totalRoundTripSamples} samples)`])
    sheetFields.push(['Track delay nudge', `${dawResult.trackDelayNudgeMsText} (${dawResult.trackDelayNudgeSamplesText})`])
  }

  return (
    <div className={s.root} data-clarity-mask="true">
      {/* Part A: Bidirectional Samples <-> Milliseconds Converter */}
      <section ref={converterRef} className={s.sectionCard} aria-labelledby="s2m-conv-heading">
        <div className={s.sectionHead}>
          <h2 id="s2m-conv-heading">Samples ↔ Milliseconds Converter</h2>
          <span className={s.sectionTag}>44.1 – 192 kHz</span>
        </div>

        <div className={s.presetBar}>
          <span className={s.presetLabel}>Real-time studio scenarios</span>
          <div className={s.presetRow} role="group" aria-label="Studio scenario presets">
            {SAMPLE_SCENARIO_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={s.presetBtn}
                aria-pressed={activePresetId === preset.id}
                onClick={() => applyPreset(preset.id)}
              >
                <strong>{preset.label}</strong>
                <small>{preset.shortNote}</small>
              </button>
            ))}
          </div>
        </div>

        <div className={s.deck}>
          <div className={s.controls}>
            <fieldset className={s.group}>
              <legend>Conversion direction</legend>
              <div className={s.seg} role="group" aria-label="Conversion direction">
                <button
                  type="button"
                  className={s.segBtn}
                  aria-pressed={!reverse}
                  onClick={() => setMode('forward')}
                >
                  Frames → ms
                </button>
                <button
                  type="button"
                  className={s.segBtn}
                  aria-pressed={reverse}
                  onClick={() => setMode('reverse')}
                >
                  ms → Frames
                </button>
              </div>
            </fieldset>

            <fieldset className={s.group}>
              <legend>Session sample rate</legend>
              <div className={s.rateRow} role="group" aria-label="Sample rate">
                {SAMPLE_RATES.map(rate => (
                  <button
                    key={rate}
                    type="button"
                    className={s.chipBtn}
                    aria-pressed={input.rate === rate}
                    onClick={() => setRate(rate)}
                  >
                    {formatRateLabel(rate)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className={s.field}>
              <label>
                {reverse ? 'Milliseconds (ms)' : 'Frames per channel'}
                <input
                  type="text"
                  autoComplete="off"
                  inputMode={reverse ? 'decimal' : 'numeric'}
                  value={reverse ? input.ms : input.frames}
                  onChange={e => updateConverterField(activeField, e.target.value)}
                  aria-invalid={!!activeError}
                  aria-describedby={activeError ? 's2m-conv-error' : undefined}
                />
              </label>
              {activeError && (
                <p id="s2m-conv-error" className={s.error} role="alert">
                  {activeError}
                </p>
              )}
            </div>

            <div className={s.actions}>
              <button className="ss-secondary" type="button" onClick={resetAll}>
                Reset defaults
              </button>
              <PrintButton disabled={!conv && !dawResult} />
            </div>
          </div>

          <div className={s.oled} aria-live="polite" aria-atomic="true">
            {conv ? (
              <>
                <div className={s.oledHead}>
                  <span className={s.oledSummary}>
                    {conv.rateLabel} · {conv.oneSampleMsText}
                  </span>
                  <span className={s.sectionTag}>
                    {conv.mode === 'forward' ? 'FRAMES → MS' : 'MS → FRAMES'}
                  </span>
                </div>

                <dl className={s.rows}>
                  <div className={`${s.row} ${s.rowPrimary}`}>
                    <dt>{conv.primaryLabel}</dt>
                    <dd>
                      <CopyReadout value={conv.primaryValue} primary />
                    </dd>
                  </div>

                  {conv.mode === 'forward' ? (
                    <div className={s.row}>
                      <dt>Duration (seconds)</dt>
                      <dd>
                        <CopyReadout value={conv.durationSecondsText} />
                      </dd>
                    </div>
                  ) : (
                    <>
                      <div className={s.row}>
                        <dt>Exact frames</dt>
                        <dd>
                          <CopyReadout value={conv.exactFramesText} />
                        </dd>
                      </div>
                      <div className={s.row}>
                        <dt>Rounding error</dt>
                        <dd>
                          <CopyReadout value={conv.roundingErrorFramesText} />
                        </dd>
                      </div>
                      <div className={s.row}>
                        <dt>Timing error</dt>
                        <dd>
                          <CopyReadout value={conv.timingErrorMsText} />
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                <div className={s.compareStrip} aria-label="44.1, 48 and 96 kHz comparison">
                  {conv.mode === 'forward'
                    ? conv.crossRateRows.map(row => (
                        <div
                          key={row.rate}
                          className={s.compareCell}
                          data-active={row.rate === input.rate ? 'true' : undefined}
                        >
                          <span>{row.rateLabel}</span>
                          <strong>{row.msText}</strong>
                        </div>
                      ))
                    : conv.crossRateRows.map(row => (
                        <div
                          key={row.rate}
                          className={s.compareCell}
                          data-active={row.rate === input.rate ? 'true' : undefined}
                        >
                          <span>{row.rateLabel}</span>
                          <strong>{row.nearestFrame} fr</strong>
                          <small>{row.errorFramesText}</small>
                        </div>
                      ))}
                </div>

                <div className={s.formulaFoot}>
                  <span className={s.formulaCode}>{conv.formulaTrace}</span>
                  <span>Click any readout to copy for your DAW grid or track delay.</span>
                </div>
              </>
            ) : (
              <div className={s.invalidState}>
                <strong>No result</strong>
                <p>Check the highlighted field above to convert frames or milliseconds.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Part B: DAW Delay Compensation & Round-Trip Latency Estimator */}
      <section className={s.sectionCard} aria-labelledby="s2m-daw-heading">
        <div className={s.sectionHead}>
          <h2 id="s2m-daw-heading">DAW Delay Compensation &amp; Round-Trip Latency</h2>
          <span className={s.sectionTag}>BUFFER + PDC + I/O</span>
        </div>
        <p className={s.sectionSub}>
          Estimate round-trip monitoring latency from your buffer size, plug-in delay compensation
          (PDC) samples and converter overhead at {formatRateLabel(daw.rate)}.
        </p>

        <div className={s.deck}>
          <div className={s.controls}>
            <fieldset className={s.group}>
              <legend>I/O buffer size (samples)</legend>
              <div className={s.chipRow} role="group" aria-label="Buffer size presets">
                {BUFFER_SIZE_PRESETS.map(size => (
                  <button
                    key={size}
                    type="button"
                    className={s.chipBtn}
                    aria-pressed={daw.bufferSamples.trim() === String(size)}
                    onClick={() => updateDawField('bufferSamples', String(size))}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <div className={s.field}>
                <label>
                  Custom buffer (1–65,536 samples)
                  <input
                    type="text"
                    autoComplete="off"
                    inputMode="numeric"
                    value={daw.bufferSamples}
                    onChange={e => updateDawField('bufferSamples', e.target.value)}
                    aria-invalid={!!bufferError}
                    aria-describedby={bufferError ? 's2m-buf-error' : undefined}
                  />
                </label>
                {bufferError && (
                  <p id="s2m-buf-error" className={s.error} role="alert">
                    {bufferError}
                  </p>
                )}
              </div>
            </fieldset>

            <div className={s.fieldPair}>
              <div className={s.field}>
                <label>
                  Plug-in PDC (samples)
                  <input
                    type="text"
                    autoComplete="off"
                    inputMode="numeric"
                    value={daw.pluginPdcSamples}
                    onChange={e => updateDawField('pluginPdcSamples', e.target.value)}
                    aria-invalid={!!pdcError}
                    aria-describedby={pdcError ? 's2m-pdc-error' : undefined}
                  />
                </label>
                {pdcError && (
                  <p id="s2m-pdc-error" className={s.error} role="alert">
                    {pdcError}
                  </p>
                )}
              </div>

              <div className={s.field}>
                <label>
                  ADC/DAC + driver (ms)
                  <input
                    type="text"
                    autoComplete="off"
                    inputMode="decimal"
                    value={daw.converterMs}
                    onChange={e => updateDawField('converterMs', e.target.value)}
                    aria-invalid={!!converterError}
                    aria-describedby={converterError ? 's2m-conv-ms-error' : undefined}
                  />
                </label>
                {converterError && (
                  <p id="s2m-conv-ms-error" className={s.error} role="alert">
                    {converterError}
                  </p>
                )}
              </div>
            </div>

            <div className={s.chipRow} role="group" aria-label="Plug-in PDC presets">
              {PDC_PRESETS.map(p => (
                <button
                  key={p.samples}
                  type="button"
                  className={s.chipBtn}
                  aria-pressed={daw.pluginPdcSamples.trim() === String(p.samples)}
                  onClick={() => updateDawField('pluginPdcSamples', String(p.samples))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className={s.oled} aria-live="polite" aria-atomic="true">
            {dawResult ? (
              <>
                <div className={s.oledHead}>
                  <span className={s.oledSummary}>
                    {dawResult.rateLabel} · {dawResult.bufferSamples} buf · {dawResult.pluginPdcSamples} PDC
                  </span>
                  <span className={`${s.feelPill} ${FEEL_CLASS[dawResult.monitoringFeel]}`}>
                    {dawResult.feelLabel}
                  </span>
                </div>

                <dl className={s.rows}>
                  <div className={`${s.row} ${s.rowPrimary}`}>
                    <dt>Total round-trip latency</dt>
                    <dd>
                      <CopyReadout value={dawResult.totalRoundTripMsText} primary />
                      <CopyReadout value={`${dawResult.totalRoundTripSamples} samples`} />
                    </dd>
                  </div>
                  <div className={s.row}>
                    <dt>DAW Track Delay nudge</dt>
                    <dd>
                      <CopyReadout value={dawResult.trackDelayNudgeMsText} />
                      <CopyReadout value={dawResult.trackDelayNudgeSamplesText} />
                    </dd>
                  </div>
                  <div className={s.row}>
                    <dt>One-way buffer</dt>
                    <dd>
                      <CopyReadout value={dawResult.oneWayBufferMsText} />
                    </dd>
                  </div>
                  <div className={s.row}>
                    <dt>I/O buffer round-trip (2×)</dt>
                    <dd>
                      <CopyReadout value={dawResult.ioBufferRoundTripMsText} />
                    </dd>
                  </div>
                  <div className={s.row}>
                    <dt>Plug-in PDC delay</dt>
                    <dd>
                      <CopyReadout value={dawResult.pluginPdcMsText} />
                    </dd>
                  </div>
                </dl>

                <div className={s.dawTipBox}>
                  <strong>{dawResult.feelDetail}</strong>
                  <span>
                    Apply {dawResult.trackDelayNudgeMsText} in Ableton Live Track Delay,{' '}
                    {dawResult.trackDelayNudgeSamplesText} in Pro Tools Nudge / FL Studio Track
                    Latency, or use Logic Pro Low Latency Mode while tracking.
                  </span>
                </div>
                <p className={s.dawNote}>
                  Note: Hardware ADC/DAC conversion and OS audio driver safety buffers vary by
                  interface and connection (USB, Thunderbolt, PCIe). Measure your exact loopback
                  with a cable test for critical phase alignment.
                </p>
              </>
            ) : (
              <div className={s.invalidState}>
                <strong>Invalid latency input</strong>
                <p>Fix the highlighted buffer, PDC or hardware overhead field above.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Part C: Interactive 44.1 / 48 / 96 kHz Reference Tables (SSR-visible) */}
      <section className={s.sectionCard} aria-labelledby="s2m-tables-heading">
        <div className={s.sectionHead}>
          <h2 id="s2m-tables-heading">44.1 / 48 / 96 kHz Reference Tables</h2>
          <span className={s.sectionTag}>CLICK ROW TO LOAD</span>
        </div>
        <p className={s.sectionSub}>
          Standard studio buffer sizes, sample offsets and nearest-frame rounding errors side by
          side. Select any row to load it directly into the converter above.
        </p>

        <div className={s.tablesGrid}>
          <div className={s.tableWrap}>
            <table className={s.refTable}>
              <caption>Sample Frames to Milliseconds (44.1, 48 &amp; 96 kHz)</caption>
              <thead>
                <tr>
                  <th scope="col">Frames</th>
                  <th scope="col">44.1 kHz</th>
                  <th scope="col">48 kHz</th>
                  <th scope="col">96 kHz</th>
                  <th scope="col">Typical studio role</th>
                </tr>
              </thead>
              <tbody>
                {FRAME_TABLE.map(row => {
                  const active =
                    input.mode === 'forward' && input.frames.trim() === String(row.frames)
                  return (
                    <tr
                      key={row.frames}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => loadFramesRow(row.frames)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className={s.rowLoadBtn}
                          onClick={e => {
                            e.stopPropagation()
                            loadFramesRow(row.frames)
                          }}
                        >
                          {row.frames}
                        </button>
                      </th>
                      <td>{row.ms441Text}</td>
                      <td>{row.ms48Text}</td>
                      <td>{row.ms96Text}</td>
                      <td className={s.roleCell}>{row.role}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className={s.tableWrap}>
            <table className={s.refTable}>
              <caption>Milliseconds to Nearest Whole Frame &amp; Rounding Error</caption>
              <thead>
                <tr>
                  <th scope="col">Offset</th>
                  <th scope="col">44.1 kHz</th>
                  <th scope="col">48 kHz</th>
                  <th scope="col">96 kHz</th>
                </tr>
              </thead>
              <tbody>
                {MS_TABLE.map(row => {
                  const active =
                    input.mode === 'reverse' && Number(input.ms.trim()) === row.ms
                  return (
                    <tr
                      key={row.ms}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => loadMsRow(row.ms)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className={s.rowLoadBtn}
                          onClick={e => {
                            e.stopPropagation()
                            loadMsRow(row.ms)
                          }}
                        >
                          {row.msLabel}
                        </button>
                      </th>
                      <td>{row.r441.display}</td>
                      <td>{row.r48.display}</td>
                      <td>{row.r96.display}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Part D: Bidirectional Studio Handoff (/batch/ & AI DJ Set-Flow Diagnostic) */}
      <aside className={s.sectionCard} aria-label="Next studio workflow steps">
        <div className={s.sectionHead}>
          <h2>Next Step: Organize Aligned Loops &amp; Plan Your DJ Set</h2>
          <span className={s.sectionTag}>ZERO AUDIO UPLOAD</span>
        </div>

        <div className={s.handoffGrid}>
          <div className={s.handoffCard}>
            <h3>Batch Rename Sample-Aligned Loops</h3>
            <p>
              Once your stems and loops are bounced with latency compensated, auto-detect BPM and
              download a collision-safe ZIP right in your browser without altering audio bytes.
            </p>
            <div className={s.handoffActions}>
              <a href="/batch/" className={s.primaryCta}>
                Batch Rename up to 3 loops free
              </a>
            </div>
          </div>

          <div className={`${s.handoffCard} ${s.handoffCardAlt}`}>
            <h3>AI DJ Set-Flow &amp; Mix-Prep Diagnostic</h3>
            <p>
              Order crates along the Camelot wheel, flag half/double-time outliers and &gt;4%
              Key-Lock transitions, and audit DAW filenames locally before your session or gig.
            </p>
            <div className={s.handoffActions}>
              <a href="/batch/#ai-set-flow" className={s.secondaryCta}>
                Run AI DJ Set-Flow Diagnostic
              </a>
              <a href="/bpm-key-detector/#ai-set-flow" className={s.secondaryCta}>
                Single-loop BPM, Key &amp; Set-Flow
              </a>
            </div>
          </div>
        </div>

        <p className={s.pricingNote}>
          Free batches rename up to 3 WAV, MP3 or M4A loops per ZIP (each ≤30 s and ≤8 MB).{' '}
          <a href="/pricing/">Compare Free vs Pro</a> — Pro is $4.99 once for up to 50 loops and
          64 MB total per batch, with Key, Camelot tags and a <code>mapping.csv</code> manifest.
        </p>

        <p className={s.contextLinks}>
          More timing calculators:{' '}
          <a href="/loop-length-samples-calculator/">Loop length in samples</a> ·{' '}
          <a href="/bpm-to-ms/">BPM to delay &amp; reverb (ms)</a>
        </p>
      </aside>

      <StudioSheet title="Samples, milliseconds & DAW latency" fields={sheetFields}>
        {!conv && !dawResult && <p>Check your inputs before printing.</p>}
      </StudioSheet>
    </div>
  )
}
