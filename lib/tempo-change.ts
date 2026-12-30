export type TempoEditorField = 'playback-rate' | 'speed-change' | 'length'
export type TempoStretchMode = 'pitch-preserving' | 'varispeed'
export type TempoChangeField = 'source' | 'target' | 'duration'
export type TempoChangeRowId = 'playback-rate' | 'speed-change' | 'length' | 'new-duration' | 'pitch'

export type TempoChangeInput = {
  source: string
  target: string
  duration: string
  editorField: TempoEditorField
  stretchMode: TempoStretchMode
}

export type TempoChangeRow = {
  id: TempoChangeRowId
  label: string
  value: string
  secondary?: string
  highlighted: boolean
}

export type TempoChangeResult = {
  ratio: number
  playbackRatePercent: string
  playbackRateMultiplier: string
  speedChange: string
  lengthPercent: string
  newDuration: string
  pitchShift: string | null
  editorField: TempoEditorField
  stretchMode: TempoStretchMode
  highlightedRow: TempoChangeRow
  rows: TempoChangeRow[]
}

export const tempoChangeDefaults: TempoChangeInput = {
  source: '100',
  target: '120',
  duration: '30',
  editorField: 'playback-rate',
  stretchMode: 'pitch-preserving',
}

export const editorFieldOptions: readonly { value: TempoEditorField; label: string }[] = [
  { value: 'playback-rate', label: 'Playback rate' },
  { value: 'speed-change', label: 'Speed change' },
  { value: 'length', label: 'Length' },
]

export const stretchModeOptions: readonly { value: TempoStretchMode; label: string }[] = [
  { value: 'pitch-preserving', label: 'Pitch-preserving' },
  { value: 'varispeed', label: 'Varispeed' },
]

const DECIMAL_RE = /^(?:\d+(?:\.\d*)?|\.\d+)$/

function fmt(n: number, digits = 2): string {
  if (Object.is(n, -0) || n === 0) return '0'
  if (Math.abs(n) < 10 ** -digits) return Number(n.toPrecision(5)).toString()
  const rounded = Number(n.toFixed(digits))
  return Object.is(rounded, -0) || rounded === 0 ? '0' : String(rounded)
}

function signed(n: number, digits = 2): string {
  const text = fmt(n, digits)
  return Number(text) > 0 ? `+${text}` : text
}

export function validateTempoChangeField(key: TempoChangeField, raw: string): string | undefined {
  const trimmed = raw.trim()
  const min = 0.001
  const max = key === 'duration' ? 86400 : 1000
  const v = Number(trimmed)
  if (!DECIMAL_RE.test(trimmed) || !Number.isFinite(v) || v <= 0 || v < min || v > max) {
    return key === 'duration'
      ? `Enter a clip length greater than 0 (${min} to ${max} s).`
      : `Enter a BPM greater than 0 (${min} to ${max}).`
  }
  return undefined
}

export function calculateTempoChange(input: TempoChangeInput): TempoChangeResult | null {
  if (
    validateTempoChangeField('source', input.source) ||
    validateTempoChangeField('target', input.target) ||
    validateTempoChangeField('duration', input.duration)
  ) {
    return null
  }
  const source = Number(input.source.trim())
  const target = Number(input.target.trim())
  const duration = Number(input.duration.trim())
  const ratio = target / source

  const playbackRatePercent = `${fmt(ratio * 100, 2)}%`
  const playbackRateMultiplier = `${fmt(ratio, 4)}x`
  const speedChange = `${signed((ratio - 1) * 100, 2)}%`
  const lengthPercent = `${fmt(100 / ratio, 2)}%`
  const newDuration = `${fmt(duration / ratio, 3)} s`
  const pitchShift = input.stretchMode === 'varispeed' ? `${signed(12 * Math.log2(ratio), 2)} st` : null

  const rows: TempoChangeRow[] = [
    {
      id: 'playback-rate',
      label: 'Playback rate',
      value: playbackRatePercent,
      secondary: playbackRateMultiplier,
      highlighted: input.editorField === 'playback-rate',
    },
    {
      id: 'speed-change',
      label: 'Speed change',
      value: speedChange,
      highlighted: input.editorField === 'speed-change',
    },
    {
      id: 'length',
      label: 'Length',
      value: lengthPercent,
      highlighted: input.editorField === 'length',
    },
    {
      id: 'new-duration',
      label: 'New duration',
      value: newDuration,
      highlighted: false,
    },
  ]

  if (pitchShift !== null) {
    rows.push({
      id: 'pitch',
      label: 'Pitch (varispeed only)',
      value: pitchShift,
      highlighted: false,
    })
  }

  const highlightedRow = rows.find(row => row.highlighted) ?? rows[0]

  return {
    ratio,
    playbackRatePercent,
    playbackRateMultiplier,
    speedChange,
    lengthPercent,
    newDuration,
    pitchShift,
    editorField: input.editorField,
    stretchMode: input.stretchMode,
    highlightedRow,
    rows,
  }
}
