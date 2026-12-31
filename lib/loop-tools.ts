export type PitchUnit = 'semitones' | 'cents' | 'target' | 'speed' | 'stretch'
export type LengthUnit = 'bars' | 'beats' | 'seconds' | 'ms' | 'samples'
export const rates = [44100, 48000, 96000]

function validTempo(bpm: number) {
  return bpm >= 1 && bpm <= 400
}

export function pitch(source: number, unit: PitchUnit, value: number) {
  if (!validTempo(source) || !Number.isFinite(value)) return null
  const ratio = unit === 'target' ? value / source : unit === 'speed' ? value / 100 :
    unit === 'stretch' ? 100 / value : 2 ** (value / (unit === 'cents' ? 1200 : 12))
  if (ratio < 1/16 || ratio > 16) return null
  const semitones = 12 * Math.log2(ratio)
  return { semitones, cents: semitones * 100, target: source * ratio, speed: ratio * 100, stretch: 100 / ratio }
}

export const ranges = [
  {name:'Hip-hop', low:70, high:100}, {name:'House', low:115, high:130},
  {name:'Techno', low:125, high:150}, {name:'Drum & bass', low:160, high:180},
]

export function pulse(tag: number) {
  if (!validTempo(tag)) return null
  return [tag / 2, tag, tag * 2].map(bpm => ({
    bpm, genres: ranges.filter(({low, high}) => bpm >= low && bpm <= high).map(r => r.name),
  }))
}

// Decimal input as a fraction, including scientific notation. In binary floating
// point 0.175 * 44100 falls just below the half-frame boundary at 7717.5.
function decimal(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const scale = fraction.length - Number(exponent)
  return [BigInt(whole + fraction) * BigInt(10) ** BigInt(Math.max(0,-scale)),
    BigInt(10) ** BigInt(Math.max(0,scale))]
}

export function lengthAt(bpm: number, meter: number, rate: number, unit: LengthUnit, value: number) {
  if (!validTempo(bpm) || !Number.isInteger(meter) || meter < 1 || meter > 16 || !rates.includes(rate)) return null
  if (!Number.isFinite(value) || value <= 0 || (unit === 'samples' && !Number.isSafeInteger(value))) return null
  // Keep the full loop length until the final cut; rounding each beat accumulates drift.
  let [numerator, denominator] = decimal(value)
  if (unit !== 'samples') numerator *= BigInt(rate)
  if (unit === 'ms') denominator *= BigInt(1000)
  if (unit === 'beats' || unit === 'bars') {
    const [tempo, scale] = decimal(bpm)
    numerator *= BigInt(60 * (unit === 'bars' ? meter : 1)) * scale
    denominator *= tempo
  }
  const frames = Number((numerator + denominator / BigInt(2)) / denominator)
  if (frames < 1 || !Number.isSafeInteger(frames)) return null
  const samples = Number(numerator) / Number(denominator)
  const seconds = samples / rate
  const beats = seconds * bpm / 60
  return { bars: beats / meter, beats, seconds, ms: seconds * 1000, samples, frames }
}
