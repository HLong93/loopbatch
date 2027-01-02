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

export type SongLengthPreset = {
  id: string
  label: string
  detail: string
  bars: string
  bpm: string
  meter: LoopMeterKey
}

export const songLengthPresets: readonly SongLengthPreset[] = [
  { id: 'loop-4', label: '4-bar loop', detail: '120 BPM · 0:08', bars: '4', bpm: '120', meter: '4' },
  { id: 'trap-80', label: 'Hip-hop / Trap · 80 bars', detail: '140 BPM · 2:17.14', bars: '80', bpm: '140', meter: '4' },
  { id: 'pop-96', label: 'Radio Pop · 96 bars', detail: '120 BPM · 3:12', bars: '96', bpm: '120', meter: '4' },
  { id: 'club-160', label: 'Club Extended · 160 bars', detail: '128 BPM · 5:00', bars: '160', bpm: '128', meter: '4' },
] as const

export type SongSectionRow = {
  id: string
  label: string
  bars: number
  secondsText: string
  mmSsText: string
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
  songLengthText: string
  primaryLabel: 'Loop length' | 'Tempo'
  primaryValue: string
  formulaTrace: string
  eligibility: LoopBatchEligibility
  batchEligible: boolean
}

export const LOOP_FIELD_LIMITS: Record<
  LoopNumericField,
  { min: number; max: number; integer: boolean; unit: string }
> = {
  bars: { min: 1, max: 100000, integer: true, unit: 'bars' },
  bpm: { min: 0.001, max: 1000, integer: false, unit: 'BPM' },
  seconds: { min: 0.001, max: 86400, integer: false, unit: 's' },
}

export type LoopModeCarryOverNotice = {
  field: 'seconds' | 'bpm'
  value: string
  valueText: string
  bound: 'below' | 'above'
  min: number
  max: number
  headline: string
  shortError: string
  message: string
}

export type LoopModeTransition = {
  nextInput: LoopLengthInput
  carryOverNotice: LoopModeCarryOverNotice | null
}

const INT_RE = /^\d+$/
const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/

export function getLoopMeter(meter: LoopMeterKey): LoopMeterOption {
  return loopMeterOptions.find(opt => opt.value === meter) ?? loopMeterOptions[0]
}

function formatFixedTrimmed(n: number, digits: number): string {
  if (Object.is(n, -0) || n === 0) return '0'
  const fixed = n.toFixed(digits)
  const trimmed = fixed.includes('.')
    ? fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '')
    : fixed
  return trimmed === '-0' || trimmed === '' ? '0' : trimmed
}

function compareDecimalToInt(raw: string, targetInt: number): -1 | 0 | 1 {
  const [rawInt = '', rawFrac = ''] = raw.trim().split('.')
  const intPart = rawInt.replace(/^0+(?=\d)/, '') || '0'
  const targetStr = String(targetInt)
  if (intPart.length !== targetStr.length) {
    return intPart.length < targetStr.length ? -1 : 1
  }
  if (intPart !== targetStr) {
    return intPart < targetStr ? -1 : 1
  }
  return /[1-9]/.test(rawFrac) ? 1 : 0
}

function formatBoundarySafeValue(
  value: number,
  thresholdInt: number,
  expectedRelation: -1 | 0 | 1,
  targetField: 'bpm' | 'seconds',
  beats: number,
  minDigits = 6,
  maxDigits = 15,
): string {
  if (expectedRelation === 0) {
    return String(thresholdInt)
  }
  for (let digits = minDigits; digits <= maxDigits; digits++) {
    const candidate = formatFixedTrimmed(value, digits)
    if (!DECIMAL_RE.test(candidate)) continue
    if (compareDecimalToInt(candidate, thresholdInt) !== expectedRelation) continue
    const numeric = Number(candidate)
    if (!Number.isFinite(numeric) || numeric <= 0) continue
    if (targetField === 'seconds') {
      if (expectedRelation > 0 && !(numeric > LOOP_BATCH_MAX_SECONDS)) continue
      if (expectedRelation < 0 && !(numeric < LOOP_BATCH_MAX_SECONDS)) continue
    } else {
      if (expectedRelation < 0 && !(numeric < thresholdInt && (60 * beats) / numeric > LOOP_BATCH_MAX_SECONDS)) {
        continue
      }
      if (expectedRelation > 0 && !(numeric > thresholdInt && (60 * beats) / numeric < LOOP_BATCH_MAX_SECONDS)) {
        continue
      }
    }
    return candidate
  }
  return formatFixedTrimmed(value, maxDigits)
}

export function formatLoopNumber(n: number, digits = 6): string {
  if (Object.is(n, -0) || n === 0) return '0'
  if (Math.abs(n) < 10 ** -digits) return Number(n.toPrecision(5)).toString()
  return formatFixedTrimmed(n, digits)
}

export function formatSongLengthMmSs(durationSeconds: number): string {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return '0:00'
  const roundedCentis = Math.round(durationSeconds * 100)
  const totalWholeSeconds = Math.floor(roundedCentis / 100)
  const centis = roundedCentis % 100
  const hours = Math.floor(totalWholeSeconds / 3600)
  const minutes = Math.floor((totalWholeSeconds % 3600) / 60)
  const seconds = totalWholeSeconds % 60
  const frac = centis === 0 ? '' : `.${String(centis).padStart(2, '0').replace(/0+$/, '')}`
  const secStr = `${String(seconds).padStart(2, '0')}${frac}`
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${secStr}`
  }
  return `${minutes}:${secStr}`
}

const SONG_SECTION_TEMPLATE: readonly { id: string; label: string; bars: number }[] = [
  { id: 'intro', label: 'Intro (8 bars)', bars: 8 },
  { id: 'verse', label: 'Verse / Chorus (16 bars)', bars: 16 },
  { id: 'radio', label: 'Full Radio Song (96 bars)', bars: 96 },
  { id: 'club', label: 'Club Extended (160 bars)', bars: 160 },
]

export function calculateSongSectionRows(tempoBpm: number, meterKey: LoopMeterKey): SongSectionRow[] {
  if (!Number.isFinite(tempoBpm) || tempoBpm <= 0) return []
  const meter = getLoopMeter(meterKey)
  return SONG_SECTION_TEMPLATE.map(section => {
    const secs = (60 * section.bars * meter.beatsPerBar) / tempoBpm
    return {
      id: section.id,
      label: section.label,
      bars: section.bars,
      secondsText: `${formatFixedTrimmed(secs, 2)} s`,
      mmSsText: formatSongLengthMmSs(secs),
    }
  })
}

export function validateLoopLengthField(key: LoopNumericField, raw: string): string | undefined {
  const trimmed = raw.trim()
  const { min, max, integer } = LOOP_FIELD_LIMITS[key]
  const value = Number(trimmed)
  const pattern = integer ? INT_RE : DECIMAL_RE
  if (!pattern.test(trimmed) || !Number.isFinite(value) || value < min || value > max) {
    return `Enter a ${integer ? 'whole ' : ''}number from ${min} to ${max}.`
  }
  return undefined
}

export function isBatchShortLoop(durationSeconds: number): boolean {
  return Number.isFinite(durationSeconds) && durationSeconds > 0 && durationSeconds <= LOOP_BATCH_MAX_SECONDS
}

export function calculateLoopLength(input: LoopLengthInput): LoopLengthResult | null {
  const activeField: LoopNumericField = input.mode === 'reverse' ? 'seconds' : 'bpm'
  if (validateLoopLengthField('bars', input.bars) || validateLoopLengthField(activeField, input[activeField])) {
    return null
  }

  const meter = getLoopMeter(input.meter)
  const bars = Number(input.bars.trim())
  const beats = bars * meter.beatsPerBar
  const bpmAtCap = 2 * beats

  let tempoBpm: number
  let durationSeconds: number
  let durationRelationToCap: -1 | 0 | 1
  if (input.mode === 'reverse') {
    durationSeconds = Number(input.seconds.trim())
    tempoBpm = (60 * beats) / durationSeconds
    durationRelationToCap = compareDecimalToInt(input.seconds, LOOP_BATCH_MAX_SECONDS)
  } else {
    tempoBpm = Number(input.bpm.trim())
    durationSeconds = (60 * beats) / tempoBpm
    const bpmRelationToCap = compareDecimalToInt(input.bpm, bpmAtCap)
    durationRelationToCap = bpmRelationToCap === 0 ? 0 : bpmRelationToCap > 0 ? -1 : 1
  }

  if (!Number.isFinite(tempoBpm) || !Number.isFinite(durationSeconds) || tempoBpm <= 0 || durationSeconds <= 0) {
    return null
  }

  const tempoRelationToCap: -1 | 0 | 1 =
    durationRelationToCap === 0 ? 0 : durationRelationToCap > 0 ? -1 : 1
  const tempoValue = formatBoundarySafeValue(tempoBpm, bpmAtCap, tempoRelationToCap, 'bpm', beats)
  const durationValue = formatBoundarySafeValue(
    durationSeconds,
    LOOP_BATCH_MAX_SECONDS,
    durationRelationToCap,
    'seconds',
    beats,
  )
  const tempoText = `${tempoValue} BPM`
  const durationText = `${durationValue} s`
  const songLengthText = formatSongLengthMmSs(durationSeconds)
  const beatUnitWords = meter.value === '2' ? 'dotted-quarter beats' : 'quarter-note beats'
  const formulaTrace = input.mode === 'reverse'
    ? `${beats} ${beatUnitWords} × 60 ÷ ${durationValue} s = ${tempoText}`
    : `${beats} ${beatUnitWords} × 60 ÷ ${tempoValue} BPM = ${durationText}`

  const batchEligible = durationRelationToCap <= 0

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
    songLengthText,
    primaryLabel: input.mode === 'reverse' ? 'Tempo' : 'Loop length',
    primaryValue: input.mode === 'reverse' ? tempoText : durationText,
    formulaTrace,
    eligibility: batchEligible ? 'eligible' : 'too_long',
    batchEligible,
  }
}

export function transitionLoopLengthMode(
  input: LoopLengthInput,
  nextMode: LoopLengthMode,
): LoopModeTransition {
  if (input.mode === nextMode) {
    return { nextInput: input, carryOverNotice: null }
  }
  const current = calculateLoopLength(input)
  if (!current) {
    return {
      nextInput: nextMode === 'reverse'
        ? { ...input, mode: 'reverse', seconds: '' }
        : { ...input, mode: 'forward', bpm: '' },
      carryOverNotice: null,
    }
  }

  const field: 'seconds' | 'bpm' = nextMode === 'reverse' ? 'seconds' : 'bpm'
  const carriedValue = nextMode === 'reverse' ? current.durationValue : current.tempoValue
  const carriedNumeric = nextMode === 'reverse' ? current.durationSeconds : current.tempoBpm
  const nextInput: LoopLengthInput = nextMode === 'reverse'
    ? { ...input, mode: 'reverse', seconds: carriedValue }
    : { ...input, mode: 'forward', bpm: carriedValue }

  const validationError = validateLoopLengthField(field, carriedValue)
  if (!validationError) {
    return { nextInput, carryOverNotice: null }
  }

  const { min, max, unit } = LOOP_FIELD_LIMITS[field]
  const bound: 'below' | 'above' = carriedNumeric < min ? 'below' : 'above'
  const valueText = `${carriedValue} ${unit}`
  const targetModeLabel = nextMode === 'reverse' ? 'Seconds to BPM' : 'Bars to seconds'
  const actionHint = nextMode === 'reverse'
    ? `adjust bars or enter a length from ${min} to ${max} s`
    : `adjust bars or enter a tempo from ${min} to ${max} BPM`
  const boundPhrase = bound === 'above'
    ? `exceeds the ${max} ${unit} maximum`
    : `is below the ${min} ${unit} minimum`
  const shortError = bound === 'above'
    ? `${valueText} exceeds ${max} ${unit} max (${min}–${max}).`
    : `${valueText} is below ${min} ${unit} min (${min}–${max}).`

  return {
    nextInput,
    carryOverNotice: {
      field,
      value: carriedValue,
      valueText,
      bound,
      min,
      max,
      headline: `Out of range for ${targetModeLabel}`,
      shortError,
      message: `${valueText} ${boundPhrase} for ${targetModeLabel}. Previous values were not restored—${actionHint}.`,
    },
  }
}

export function switchLoopLengthMode(input: LoopLengthInput, nextMode: LoopLengthMode): LoopLengthInput {
  return transitionLoopLengthMode(input, nextMode).nextInput
}
