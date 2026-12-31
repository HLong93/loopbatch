import type { keys } from './key.ts'

type Key = typeof keys[number]
export type Preset = 'Live' | 'FL' | 'Logic'

export function times(bpm: number, division: number) {
  if (!(bpm >= 1 && bpm <= 400)) return null
  const straight = 240000 / bpm / division
  return [straight, straight * 1.5, straight * 2 / 3].map(n => Number(n.toFixed(2)))
}

export function matches(chart: Key[], key: Key) {
  const find = (offset: number, minor: boolean) => chart.find(k => k.root === (key.root + offset) % 12 && k.m === minor)!
  return [find(5, key.m), find(7, key.m), find(key.m ? 3 : 9, !key.m), find(0, !key.m)]
}

export function transition(a: number, keyA: string, b: number, keyB: string) {
  const wheel = /^([1-9]|1[0-2])[AB]$/
  if (![a,b].every(n => n >= 1 && n <= 400) || !wheel.test(keyA) || !wheel.test(keyB)) return null
  const distance = Math.abs(parseInt(keyA,10) - parseInt(keyB,10))
  const neighbors = (distance === 1 || distance === 11) && keyA.at(-1) === keyB.at(-1)
  const match = keyA === keyB ? 'Same key' : distance === 0 ? 'Relative keys' : neighbors ? 'Neighbors' : 'Check by ear'
  // Each fader is relative to its own deck's unadjusted speed.
  return {
    pitchB: Number(((a / b - 1) * 100).toFixed(2)),
    pitchA: Number(((b / a - 1) * 100).toFixed(2)),
    match,
    energy: b > a ? 'Lift' : b < a ? 'Ease down' : 'Hold',
  }
}

export function preview(preset: Preset, input: string, bpm: number) {
  const name = input.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
  const ext = name.match(/\.[a-z0-9]+$/i)?.[0] ?? ''
  const stem = name.slice(0, name.length - ext.length).trim()
  if (!stem || !times(bpm, 4)) return ''
  const patterns = { Live: `${bpm}BPM_${stem}`, FL: `${stem}_${bpm}BPM`, Logic: `${stem} - ${bpm} BPM` }
  return patterns[preset] + ext
}
