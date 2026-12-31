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

export function preview(preset: Preset, input: string, bpm: number) {
  const name = input.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
  const ext = name.match(/\.[a-z0-9]+$/i)?.[0] ?? ''
  const stem = name.slice(0, name.length - ext.length).trim()
  if (!stem || !times(bpm, 4)) return ''
  const patterns = { Live: `${bpm}BPM_${stem}`, FL: `${stem}_${bpm}BPM`, Logic: `${stem} - ${bpm} BPM` }
  return patterns[preset] + ext
}
