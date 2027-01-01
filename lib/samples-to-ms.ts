export const SAMPLE_RATES = [44100, 48000, 88200, 96000, 192000] as const
export type SampleRateHz = (typeof SAMPLE_RATES)[number]

export const CORE_COMPARISON_RATES = [44100, 48000, 96000] as const
export type CoreComparisonRateHz = (typeof CORE_COMPARISON_RATES)[number]

export const BUFFER_SIZE_PRESETS = [32, 64, 128, 256, 512, 1024, 2048] as const

export const PDC_PRESETS = [
  { label: 'No PDC (0)', samples: 0 },
  { label: 'Limiter (64)', samples: 64 },
  { label: 'Look-ahead (512)', samples: 512 },
  { label: 'Linear-phase EQ (2048)', samples: 2048 },
] as const

export type SamplesMode = 'forward' | 'reverse'

export type SamplesField =
  | 'frames'
  | 'ms'
  | 'bufferSamples'
  | 'pluginPdcSamples'
  | 'converterMs'

export type SamplesInput = {
  mode: SamplesMode
  rate: SampleRateHz
  frames: string
  ms: string
}

export const samplesDefaults: SamplesInput = {
  mode: 'forward',
  rate: 48000,
  frames: '480',
  ms: '10',
}

export type DawLatencyInput = {
  rate: SampleRateHz
  bufferSamples: string
  pluginPdcSamples: string
  converterMs: string
}

export const dawLatencyDefaults: DawLatencyInput = {
  rate: 48000,
  bufferSamples: '128',
  pluginPdcSamples: '0',
  converterMs: '1.2',
}

export type MonitoringFeel = 'tight' | 'playable' | 'noticeable' | 'sluggish'

export const SAMPLES_FIELD_LIMITS: Record<
  SamplesField,
  { min: number; max: number; integer: boolean }
> = {
  frames: { min: 0, max: 10000000000, integer: true },
  ms: { min: 0, max: 100000000, integer: false },
  bufferSamples: { min: 1, max: 65536, integer: true },
  pluginPdcSamples: { min: 0, max: 10000000, integer: true },
  converterMs: { min: 0, max: 100, integer: false },
}

const INT_RE = /^\d+$/
const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/

export function formatRateLabel(rate: SampleRateHz): string {
  const khz = rate / 1000
  return `${Number.isInteger(khz) ? khz : khz.toFixed(1)} kHz`
}

export function fmtNum(n: number, digits = 2): string {
  if (Object.is(n, -0) || n === 0) return '0'
  if (Math.abs(n) < 10 ** -digits) {
    const sci = Number(n.toPrecision(5)).toString()
    return sci === '-0' ? '0' : sci
  }
  const fixed = n.toFixed(digits)
  const trimmed = fixed.includes('.')
    ? fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
    : fixed
  return trimmed === '-0' || trimmed === '' ? '0' : trimmed
}

export function fmtSigned(n: number, digits = 2): string {
  const formatted = fmtNum(n, digits)
  if (formatted === '0') return '0'
  return n > 0 ? `+${formatted}` : formatted
}

export function validateSamplesField(
  field: SamplesField,
  raw: string,
): string | undefined {
  const { min, max, integer } = SAMPLES_FIELD_LIMITS[field]
  const trimmed = raw.trim()
  const pattern = integer ? INT_RE : DECIMAL_RE
  const value = Number(trimmed)
  if (!pattern.test(trimmed) || !Number.isFinite(value) || value < min || value > max) {
    return `Enter a ${integer ? 'whole ' : ''}number from ${min} to ${max.toLocaleString('en-US')}.`
  }
  return undefined
}

export type ForwardCrossRateRow = {
  rate: CoreComparisonRateHz
  rateLabel: string
  ms: number
  msText: string
}

export type ReverseCrossRateRow = {
  rate: CoreComparisonRateHz
  rateLabel: string
  exactFrames: number
  exactFramesText: string
  nearestFrame: number
  errorFrames: number
  errorFramesText: string
  errorMs: number
  errorMsText: string
}

export type ForwardConversionResult = {
  mode: 'forward'
  rate: SampleRateHz
  rateLabel: string
  frames: number
  durationMs: number
  durationMsText: string
  durationSeconds: number
  durationSecondsText: string
  oneSampleMs: number
  oneSampleMsText: string
  primaryLabel: string
  primaryValue: string
  formulaTrace: string
  crossRateRows: ForwardCrossRateRow[]
}

export type ReverseConversionResult = {
  mode: 'reverse'
  rate: SampleRateHz
  rateLabel: string
  ms: number
  exactFrames: number
  exactFramesText: string
  nearestFrame: number
  roundingErrorFrames: number
  roundingErrorFramesText: string
  timingErrorMs: number
  timingErrorMsText: string
  oneSampleMs: number
  oneSampleMsText: string
  primaryLabel: string
  primaryValue: string
  formulaTrace: string
  crossRateRows: ReverseCrossRateRow[]
}

export type SamplesConversionResult =
  | ForwardConversionResult
  | ReverseConversionResult

export function calculateSamplesConversion(
  input: SamplesInput,
): SamplesConversionResult | null {
  const { mode, rate } = input
  if (!SAMPLE_RATES.includes(rate)) return null

  const oneSampleMs = 1000 / rate
  const oneSampleMsText = `${fmtNum(oneSampleMs, 5)} ms/frame`
  const rateLabel = formatRateLabel(rate)

  if (mode === 'forward') {
    if (validateSamplesField('frames', input.frames)) return null
    const frames = Number(input.frames.trim())
    const durationMs = (frames * 1000) / rate
    const durationSeconds = frames / rate
    const durationMsText = `${fmtNum(durationMs, 8)} ms`
    const durationSecondsText = `${fmtNum(durationSeconds, 8)} s`
    const crossRateRows: ForwardCrossRateRow[] = CORE_COMPARISON_RATES.map(r => {
      const ms = (frames * 1000) / r
      return {
        rate: r,
        rateLabel: formatRateLabel(r),
        ms,
        msText: `${fmtNum(ms, 4)} ms`,
      }
    })
    return {
      mode: 'forward',
      rate,
      rateLabel,
      frames,
      durationMs,
      durationMsText,
      durationSeconds,
      durationSecondsText,
      oneSampleMs,
      oneSampleMsText,
      primaryLabel: 'Duration',
      primaryValue: durationMsText,
      formulaTrace: `${frames.toLocaleString('en-US')} frames × 1,000 ÷ ${rate.toLocaleString('en-US')} Hz = ${fmtNum(durationMs, 6)} ms`,
      crossRateRows,
    }
  }

  if (validateSamplesField('ms', input.ms)) return null
  const ms = Number(input.ms.trim())
  const exactFrames = (ms * rate) / 1000
  const nearestFrame = Math.round(exactFrames)
  const rawErrorFrames = nearestFrame - exactFrames
  const roundingErrorFrames = Math.abs(rawErrorFrames) < 1e-12 ? 0 : rawErrorFrames
  const timingErrorMs = (roundingErrorFrames * 1000) / rate
  const exactFramesText = fmtNum(exactFrames, 10)
  const roundingErrorFramesText = `${fmtSigned(roundingErrorFrames, 8)} frames`
  const timingErrorMsText = `${fmtSigned(timingErrorMs, 5)} ms`
  const crossRateRows: ReverseCrossRateRow[] = CORE_COMPARISON_RATES.map(r => {
    const exact = (ms * r) / 1000
    const nearest = Math.round(exact)
    const rawErr = nearest - exact
    const errorFrames = Math.abs(rawErr) < 1e-12 ? 0 : rawErr
    const errorMs = (errorFrames * 1000) / r
    return {
      rate: r,
      rateLabel: formatRateLabel(r),
      exactFrames: exact,
      exactFramesText: fmtNum(exact, 4),
      nearestFrame: nearest,
      errorFrames,
      errorFramesText: `${fmtSigned(errorFrames, 4)} fr`,
      errorMs,
      errorMsText: `${fmtSigned(errorMs, 5)} ms`,
    }
  })
  return {
    mode: 'reverse',
    rate,
    rateLabel,
    ms,
    exactFrames,
    exactFramesText,
    nearestFrame,
    roundingErrorFrames,
    roundingErrorFramesText,
    timingErrorMs,
    timingErrorMsText,
    oneSampleMs,
    oneSampleMsText,
    primaryLabel: 'Nearest whole frame',
    primaryValue: `${nearestFrame} frames`,
    formulaTrace: `${fmtNum(ms, 6)} ms × ${rate.toLocaleString('en-US')} Hz ÷ 1,000 = ${fmtNum(exactFrames, 6)} frames (nearest ${nearestFrame})`,
    crossRateRows,
  }
}

export function transitionSamplesMode(
  input: SamplesInput,
  nextMode: SamplesMode,
): SamplesInput {
  if (input.mode === nextMode) return input
  const current = calculateSamplesConversion(input)
  if (!current) {
    return nextMode === 'reverse'
      ? { ...input, mode: 'reverse', ms: '' }
      : { ...input, mode: 'forward', frames: '' }
  }
  if (nextMode === 'reverse' && current.mode === 'forward') {
    const carried = fmtNum(current.durationMs, 8)
    const nextMs = validateSamplesField('ms', carried) ? '' : carried
    return { ...input, mode: 'reverse', ms: nextMs }
  }
  if (nextMode === 'forward' && current.mode === 'reverse') {
    const carried = String(current.nearestFrame)
    const nextFrames = validateSamplesField('frames', carried) ? '' : carried
    return { ...input, mode: 'forward', frames: nextFrames }
  }
  return { ...input, mode: nextMode }
}

export type DawLatencyResult = {
  rate: SampleRateHz
  rateLabel: string
  bufferSamples: number
  pluginPdcSamples: number
  converterMs: number
  oneWayBufferMs: number
  oneWayBufferMsText: string
  ioBufferRoundTripMs: number
  ioBufferRoundTripMsText: string
  pluginPdcMs: number
  pluginPdcMsText: string
  converterMsText: string
  totalRoundTripMs: number
  totalRoundTripMsText: string
  totalRoundTripSamples: number
  trackDelayNudgeMs: number
  trackDelayNudgeMsText: string
  trackDelayNudgeSamples: number
  trackDelayNudgeSamplesText: string
  monitoringFeel: MonitoringFeel
  feelLabel: string
  feelDetail: string
}

export function calculateDawLatency(
  input: DawLatencyInput,
): DawLatencyResult | null {
  if (!SAMPLE_RATES.includes(input.rate)) return null
  if (
    validateSamplesField('bufferSamples', input.bufferSamples) ||
    validateSamplesField('pluginPdcSamples', input.pluginPdcSamples) ||
    validateSamplesField('converterMs', input.converterMs)
  ) {
    return null
  }

  const rate = input.rate
  const bufferSamples = Number(input.bufferSamples.trim())
  const pluginPdcSamples = Number(input.pluginPdcSamples.trim())
  const converterMs = Number(input.converterMs.trim())

  const oneWayBufferMs = (bufferSamples * 1000) / rate
  const ioBufferRoundTripMs = (bufferSamples * 2 * 1000) / rate
  const pluginPdcMs = (pluginPdcSamples * 1000) / rate
  const totalRoundTripMs = ioBufferRoundTripMs + pluginPdcMs + converterMs
  const totalRoundTripSamples = Math.round((totalRoundTripMs * rate) / 1000)
  const trackDelayNudgeMs = totalRoundTripMs === 0 ? 0 : -totalRoundTripMs
  const trackDelayNudgeSamples =
    totalRoundTripSamples === 0 ? 0 : -totalRoundTripSamples

  let monitoringFeel: MonitoringFeel
  let feelLabel: string
  let feelDetail: string
  if (totalRoundTripMs <= 5) {
    monitoringFeel = 'tight'
    feelLabel = 'Tight'
    feelDetail = 'Feels immediate for vocal, guitar and drum tracking.'
  } else if (totalRoundTripMs <= 10) {
    monitoringFeel = 'playable'
    feelLabel = 'Playable'
    feelDetail = 'Comfortable for most overdubs and live software synths.'
  } else if (totalRoundTripMs <= 20) {
    monitoringFeel = 'noticeable'
    feelLabel = 'Noticeable'
    feelDetail = 'Slapback feel on vocals; use direct monitoring or lower the buffer.'
  } else {
    monitoringFeel = 'sluggish'
    feelLabel = 'Mix-only'
    feelDetail = 'Best for mixing, mastering and look-ahead plug-in chains.'
  }

  return {
    rate,
    rateLabel: formatRateLabel(rate),
    bufferSamples,
    pluginPdcSamples,
    converterMs,
    oneWayBufferMs,
    oneWayBufferMsText: `${fmtNum(oneWayBufferMs, 3)} ms`,
    ioBufferRoundTripMs,
    ioBufferRoundTripMsText: `${fmtNum(ioBufferRoundTripMs, 3)} ms`,
    pluginPdcMs,
    pluginPdcMsText: `${fmtNum(pluginPdcMs, 3)} ms`,
    converterMsText: `${fmtNum(converterMs, 2)} ms`,
    totalRoundTripMs,
    totalRoundTripMsText: `${fmtNum(totalRoundTripMs, 2)} ms`,
    totalRoundTripSamples,
    trackDelayNudgeMs,
    trackDelayNudgeMsText: `${fmtSigned(trackDelayNudgeMs, 2)} ms`,
    trackDelayNudgeSamples,
    trackDelayNudgeSamplesText: `${fmtSigned(trackDelayNudgeSamples, 0)} samples`,
    monitoringFeel,
    feelLabel,
    feelDetail,
  }
}

export const FRAME_REFERENCE_SIZES = [
  1, 16, 32, 64, 128, 192, 256, 480, 512, 1024, 2048, 4096,
] as const

const FRAME_ROLE_MAP: Record<(typeof FRAME_REFERENCE_SIZES)[number], string> = {
  1: '1-sample grid step',
  16: 'Sub-millisecond offset',
  32: 'Ultra-low buffer',
  64: 'Tight tracking / limiter',
  128: 'Low-latency tracking',
  192: '4 ms @ 48 kHz block',
  256: 'Balanced tracking buffer',
  480: '10 ms @ 48 kHz block',
  512: 'Standard mix / look-ahead',
  1024: 'Mixing buffer',
  2048: 'Mastering / linear-phase EQ',
  4096: 'Heavy session playback',
}

export type FrameReferenceRow = {
  frames: number
  role: string
  ms441: number
  ms441Text: string
  ms48: number
  ms48Text: string
  ms96: number
  ms96Text: string
}

export function buildFrameReferenceTable(): FrameReferenceRow[] {
  return FRAME_REFERENCE_SIZES.map(frames => {
    const ms441 = (frames * 1000) / 44100
    const ms48 = (frames * 1000) / 48000
    const ms96 = (frames * 1000) / 96000
    return {
      frames,
      role: FRAME_ROLE_MAP[frames],
      ms441,
      ms441Text: `${fmtNum(ms441, 4)} ms`,
      ms48,
      ms48Text: `${fmtNum(ms48, 4)} ms`,
      ms96,
      ms96Text: `${fmtNum(ms96, 4)} ms`,
    }
  })
}

export const MS_REFERENCE_OFFSETS = [0.5, 1, 2, 5, 10, 20, 50] as const

export type MsReferenceCell = {
  exactFrames: number
  nearestFrame: number
  errorFrames: number
  display: string
}

export type MsReferenceRow = {
  ms: number
  msLabel: string
  r441: MsReferenceCell
  r48: MsReferenceCell
  r96: MsReferenceCell
}

function buildMsCell(ms: number, rate: CoreComparisonRateHz): MsReferenceCell {
  const exactFrames = (ms * rate) / 1000
  const nearestFrame = Math.round(exactFrames)
  const rawErr = nearestFrame - exactFrames
  const errorFrames = Math.abs(rawErr) < 1e-12 ? 0 : rawErr
  const errLabel = errorFrames === 0 ? 'exact' : `${fmtSigned(errorFrames, 2)} fr`
  return {
    exactFrames,
    nearestFrame,
    errorFrames,
    display: `${nearestFrame} fr (${errLabel})`,
  }
}

export function buildMsReferenceTable(): MsReferenceRow[] {
  return MS_REFERENCE_OFFSETS.map(ms => ({
    ms,
    msLabel: `${ms} ms`,
    r441: buildMsCell(ms, 44100),
    r48: buildMsCell(ms, 48000),
    r96: buildMsCell(ms, 96000),
  }))
}

export type SampleScenarioPreset = {
  id: string
  label: string
  shortNote: string
  converter: SamplesInput
  daw: DawLatencyInput
}

export const SAMPLE_SCENARIO_PRESETS: readonly SampleScenarioPreset[] = [
  {
    id: 'late-mic',
    label: 'Late mic alignment (−1 ms @ 44.1 kHz)',
    shortNote: '44 fr (−0.1 fr error)',
    converter: { mode: 'reverse', rate: 44100, frames: '44', ms: '1' },
    daw: { rate: 44100, bufferSamples: '128', pluginPdcSamples: '0', converterMs: '1.2' },
  },
  {
    id: 'block-10ms',
    label: '480-frame block @ 48 kHz (10 ms)',
    shortNote: 'Exact integer ms',
    converter: { mode: 'forward', rate: 48000, frames: '480', ms: '10' },
    daw: { rate: 48000, bufferSamples: '480', pluginPdcSamples: '0', converterMs: '1.2' },
  },
  {
    id: 'tracking-128',
    label: '128-sample vocal tracking @ 48 kHz',
    shortNote: '2.67 ms buffer',
    converter: { mode: 'forward', rate: 48000, frames: '128', ms: '2.66666667' },
    daw: { rate: 48000, bufferSamples: '128', pluginPdcSamples: '0', converterMs: '1.2' },
  },
  {
    id: 'pdc-linear-eq',
    label: 'Linear-phase EQ PDC (2048 @ 44.1 kHz)',
    shortNote: '+46.44 ms PDC',
    converter: { mode: 'forward', rate: 44100, frames: '2048', ms: '46.4399093' },
    daw: { rate: 44100, bufferSamples: '256', pluginPdcSamples: '2048', converterMs: '1.2' },
  },
  {
    id: 'mastering-96k',
    label: '96 kHz mastering look-ahead (512)',
    shortNote: '5.33 ms @ 96 kHz',
    converter: { mode: 'forward', rate: 96000, frames: '512', ms: '5.33333333' },
    daw: { rate: 96000, bufferSamples: '512', pluginPdcSamples: '512', converterMs: '0.8' },
  },
]
