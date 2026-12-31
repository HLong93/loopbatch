export type LoopLengthMode = 'forward' | 'reverse'
export type LoopMeterKey = '4' | '3' | '2'
export type LoopNumericField = 'bars' | 'bpm' | 'seconds'
export type LoopBatchEligibility = 'eligible' | 'too_long'

export const LOOP_BATCH_MAX_SECONDS = 30
export const LOOP_BATCH_MAX_FILE_MB = 8
export const LOOP_FREE_MAX_LOOPS = 3
export const LOOP_PRO_MAX_LOOPS = 50
export const LOOP_PRO_MAX_TOTAL_MB = 64
export const LOOP_PRO_PRICE = '$4.99'

export type LoopMeterOption = {
  value: LoopMeterKey
  signature: '4/4' | '3/4' | '6/8'
  beatsPerBar: number
  shortUnit: string
  beatUnit: 'Quarter note' | 'Dotted quarter'
  beatUnitDetail: string
  tempoLabel: string
  unitNote: string | null
}

export const loopMeterOptions: readonly LoopMeterOption[] = [
  {
    value: '4',
    signature: '4/4',
    beatsPerBar: 4,
    shortUnit: '4 quarters',
    beatUnit: 'Quarter note',
    beatUnitDetail: 'Quarter note (4 per bar)',
    tempoLabel: 'Tempo (BPM)',
    unitNote: null,
  },
  {
    value: '3',
    signature: '3/4',
    beatsPerBar: 3,
    shortUnit: '3 quarters',
    beatUnit: 'Quarter note',
    beatUnitDetail: 'Quarter note (3 per bar)',
    tempoLabel: 'Tempo (BPM)',
    unitNote: null,
  },
  {
    value: '2',
    signature: '6/8',
    beatsPerBar: 2,
    shortUnit: '2 dotted qtrs',
    beatUnit: 'Dotted quarter',
    beatUnitDetail: 'Dotted quarter (2 per bar)',
    tempoLabel: 'Tempo (dotted-quarter BPM)',
    unitNote: '6/8 counts 2 dotted-quarter beats per bar (3 eighth notes each). Tempo is in dotted-quarter BPM.',
  },
]

export const loopModeOptions: readonly {
  value: LoopLengthMode
  label: string
  description: string
}[] = [
  {
    value: 'forward',
    label: 'Bars to seconds',
    description: 'From bars and BPM',
  },
  {
    value: 'reverse',
    label: 'Seconds to BPM',
    description: 'From trimmed length',
  },
]

export type LoopLengthInput = {
  mode: LoopLengthMode
  meter: LoopMeterKey
  bars: string
  bpm: string
  seconds: string
}

export const loopLengthDefaults: LoopLengthInput = {
  mode: 'forward',
  meter: '4',
  bars: '4',
  bpm: '120',
  seconds: '8',
}

export const fourBarExampleInput: LoopLengthInput = {
  mode: 'reverse',
  meter: '4',
  bars: '4',
  bpm: '120',
  seconds: '7.5294',
}

export type LoopLengthResult = {
  mode: LoopLengthMode
  meter: LoopMeterOption
  bars: number
  beats: number
  tempoBpm: number
  durationSeconds: number
  tempoValue: string
  durationValue: string
  tempoText: string
  durationText: string
  primaryLabel: 'Loop length' | 'Tempo'
  primaryValue: string
  formulaTrace: string
  eligibility: LoopBatchEligibility
  batchEligible: boolean
}

const INT_RE = /^\d+$/
const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/
const FLOAT_EPSILON = 1e-9

export function getLoopMeter(meter: LoopMeterKey): LoopMeterOption {
  return loopMeterOptions.find(opt => opt.value === meter) ?? loopMeterOptions[0]
}

export function formatLoopNumber(n: number, digits = 6): string {
  if (Object.is(n, -0) || n === 0) return '0'
  if (Math.abs(n) < 10 ** -digits) return Number(n.toPrecision(5)).toString()
  const rounded = Number(n.toFixed(digits))
  return Object.is(rounded, -0) || rounded === 0 ? '0' : String(rounded)
}

export function validateLoopLengthField(key: LoopNumericField, raw: string): string | undefined {
  const trimmed = raw.trim()
  const integer = key === 'bars'
  const min = integer ? 1 : 0.001
  const max = key === 'bars' ? 100000 : key === 'seconds' ? 86400 : 1000
  const value = Number(trimmed)
  const pattern = integer ? INT_RE : DECIMAL_RE
  if (!pattern.test(trimmed) || !Number.isFinite(value) || value < min || value > max) {
    return `Enter a ${integer ? 'whole ' : ''}number from ${min} to ${max}.`
  }
  return undefined
}

export function isBatchShortLoop(durationSeconds: number): boolean {
  return Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds <= LOOP_BATCH_MAX_SECONDS + FLOAT_EPSILON
}

export function calculateLoopLength(input: LoopLengthInput): LoopLengthResult | null {
  const activeField: LoopNumericField = input.mode === 'reverse' ? 'seconds' : 'bpm'
  if (validateLoopLengthField('bars', input.bars) || validateLoopLengthField(activeField, input[activeField])) {
    return null
  }

  const meter = getLoopMeter(input.meter)
  const bars = Number(input.bars.trim())
  const beats = bars * meter.beatsPerBar

  let tempoBpm: number
  let durationSeconds: number
  if (input.mode === 'reverse') {
    durationSeconds = Number(input.seconds.trim())
    tempoBpm = (60 * beats) / durationSeconds
  } else {
    tempoBpm = Number(input.bpm.trim())
    durationSeconds = (60 * beats) / tempoBpm
  }

  if (!Number.isFinite(tempoBpm) || !Number.isFinite(durationSeconds) || tempoBpm <= 0 || durationSeconds <= 0) {
    return null
  }

  const tempoValue = formatLoopNumber(tempoBpm, 6)
  const durationValue = formatLoopNumber(durationSeconds, 6)
  const tempoText = `${tempoValue} BPM`
  const durationText = `${durationValue} s`
  const beatUnitWords = meter.value === '2' ? 'dotted-quarter beats' : 'quarter-note beats'
  const formulaTrace = input.mode === 'reverse'
    ? `${beats} ${beatUnitWords} × 60 ÷ ${durationValue} s = ${tempoText}`
    : `${beats} ${beatUnitWords} × 60 ÷ ${tempoValue} BPM = ${durationText}`

  const batchEligible = isBatchShortLoop(durationSeconds)

  return {
    mode: input.mode,
    meter,
    bars,
    beats,
    tempoBpm,
    durationSeconds,
    tempoValue,
    durationValue,
    tempoText,
    durationText,
    primaryLabel: input.mode === 'reverse' ? 'Tempo' : 'Loop length',
    primaryValue: input.mode === 'reverse' ? tempoText : durationText,
    formulaTrace,
    eligibility: batchEligible ? 'eligible' : 'too_long',
    batchEligible,
  }
}

export function switchLoopLengthMode(input: LoopLengthInput, nextMode: LoopLengthMode): LoopLengthInput {
  if (input.mode === nextMode) return input
  const current = calculateLoopLength(input)
  if (!current) {
    return { ...input, mode: nextMode }
  }
  if (nextMode === 'reverse') {
    const canCarry = !validateLoopLengthField('seconds', current.durationValue)
    return {
      ...input,
      mode: 'reverse',
      seconds: canCarry ? current.durationValue : input.seconds,
    }
  }
  const canCarry = !validateLoopLengthField('bpm', current.tempoValue)
  return {
    ...input,
    mode: 'forward',
    bpm: canCarry ? current.tempoValue : input.bpm,
  }
}
