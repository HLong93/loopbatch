export const divisions = [1, 2, 4, 8, 16, 32, 64] as const
export const feels = ['Straight', 'Dotted', 'Triplet'] as const
export const defaults = { bpm: '120', selected: '8-Dotted', pre: '64-Straight', total: '2-Straight' }

// 384 ticks per whole note makes even a 1/64 triplet an integer (4 ticks).
const ticksPerWhole = { Straight: 384, Dotted: 576, Triplet: 256 }
const notes = divisions.flatMap(den => feels.map(feel => ({
  id: `${den}-${feel}`, den, feel, label: `1/${den} ${feel.toLowerCase()}`, ticks: ticksPerWhole[feel] / den,
})))

// Keep tempo in thousandths and round positive rational values half up only at display time.
function decimal(numerator: number, denominator: number) {
  const scaled = numerator * 100
  const remainder = scaled % denominator
  return String(((scaled - remainder) / denominator + Number(2 * remainder >= denominator)) / 100)
}

function tempo(raw: string) {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(raw.normalize('NFKC').trim())
  if (!match) return null
  const q = Number(match[1]) * 1000 + Number((match[2] || '').padEnd(3, '0'))
  return q >= 20000 && q <= 300000 ? q : null
}

function changeTime(q: number) {
  const bpm = String(q / 1000)
  const reason = q < 20000 || q > 300000 ? 'Outside 20–300 BPM' : !Number.isInteger(q) ? 'Needs four decimals' : null
  return { bpm, reason }
}

export function delayStudio({ bpm, selected, pre, total }: typeof defaults) {
  const q = tempo(bpm)
  if (q === null) return null
  // 60,000 ms × 1,000 / 96 ticks per beat. Hz uses the original fraction, never rounded ms.
  const ms = (ticks: number) => decimal(625000 * ticks, q)
  const cells = notes.map(note => ({
    ...note, ms: 625000 * note.ticks / q, msText: ms(note.ticks), hzText: decimal(q, 625 * note.ticks),
  }))
  function note(id: string) {
    const cell = cells.find(cell => cell.id === id)
    if (!cell) throw new RangeError('Unknown note division')
    return cell
  }
  function budget(preId: string, totalId: string) {
    const p = preId === 'off' ? 0 : note(preId).ticks
    const t = note(totalId).ticks
    return { pre: ms(p), total: ms(t), decay: t > p ? ms(t - p) : null, fraction: p / t }
  }
  const reverb = budget(pre, total)
  // Intersect 1/32–1/8 of a beat with 5–80 ms and half the available tail.
  const low = Math.max(5 * q, 625000 * 3)
  const high = Math.min(80 * q, 625000 * 12, 312500 * note(total).ticks)
  return {
    cells, selected: note(selected), reverb,
    preRange: low <= high ? `${decimal(low, q)}–${decimal(high, q)} ms` : null,
    half: changeTime(q / 2), double: changeTime(q * 2),
    suggestions: [
      { name: 'Short room', ...budget('64-Triplet', '4-Straight') },
      { name: 'Vocal plate', ...budget('64-Straight', '2-Straight') },
      { name: 'Long hall', ...budget('32-Straight', '1-Straight') },
    ],
  }
}

export type Studio = NonNullable<ReturnType<typeof delayStudio>>
