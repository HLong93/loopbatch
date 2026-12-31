export type Round = { count: number; last: number; intervals: number[] }
export const emptyRound: Round = { count: 0, last: 0, intervals: [] }

export function advance(round: Round, now: number): Round {
  const gap = now - round.last
  if (!round.count || gap >= 4000) return { count: 1, last: now, intervals: [] }
  if (gap < 125) return round
  return { count: round.count + 1, last: now, intervals: [...round.intervals.slice(-7), gap] }
}

// Always scale the original tap estimate, even when a different grid is selected.
export function tempoScales(bpm: number | null) {
  if (bpm === null) return null
  return [0.5, 1, 2].map(factor => ({
    bpm: Math.round(bpm * factor * 10) / 10,
    ms: Math.round(60000 / (bpm * factor)),
  }))
}

export function estimate(gaps: number[]) {
  if (!gaps.length) return { bpm: null, timing: '', stability: '' }
  const sorted = [...gaps].sort((a,b) => a-b)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2
  const used = gaps.length < 3 ? gaps : gaps.filter(x => Math.abs(x-median) <= median * .24)
  if (used.length <= gaps.length / 2) return { bpm:null, timing:'', stability:'Uneven beats. Keep tapping.' }
  const mean = used.reduce((sum,x) => sum+x,0) / used.length
  const deviation = Math.sqrt(used.reduce((sum,x) => sum+(x-mean)**2,0)/used.length)/mean
  const delta = gaps[gaps.length-1]-mean
  return {
    bpm: 60000/mean,
    timing: gaps.length < 2 ? '' : Math.abs(delta)<10 ? 'On beat' : `${Math.round(Math.abs(delta))} ms ${delta<0?'early':'late'}`,
    stability: gaps.length < 3 ? '' : deviation > .1 || used.length < gaps.length ? 'Uneven beats. Keep tapping.' : deviation < .04 ? 'Steady beat' : 'Mostly steady'
  }
}
