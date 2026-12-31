const validTempo = (bpm:number) => bpm >= 1 && bpm <= 400
const divisions: [string,number][] = [
  ['1/32',1/8],['1/16',1/4],['1/8 triplet',1/3],['1/8',1/2],['1/8 dotted',3/4],
  ['1/4',1],['1/4 dotted',1.5],['1/2',2],['1 bar (4/4)',4],['2 bars (4/4)',8],['4 bars (4/4)',16],
]
export function syncGrid(bpm:number, preBeats:number) {
  if (!validTempo(bpm) || !(preBeats >= 0 && preBeats <= 1)) return null
  const beat = 60000/bpm
  return divisions.map(([note,beats]) => ({note, beats, ms:beat*beats, hz:1000/(beat*beats),
    decay: beats > preBeats ? (beats-preBeats)*beat : null}))
}

export function cueSheet(parts:[number,number,number][]) {
  if (!parts.length || parts.some(([bars,bpm,beats]) => !Number.isInteger(bars) || bars<1 || bars>9999 ||
    !validTempo(bpm) || !Number.isInteger(beats) || beats<1 || beats>16)) return null
  let end = 0
  return parts.map(([bars,bpm,beats]) => {
    const start = end
    end += bars*beats*60/bpm
    return {start,end}
  })
}
export function timestamp(seconds:number) {
  const ms = Math.round(seconds*1000)
  return String(Math.floor(ms/60000)).padStart(2,'0') + ':' + (ms%60000/1000).toFixed(3).padStart(6,'0')
}

export type Mode = 'percent'|'bpm'|'semitones'
export function vinyl(source:number, recorded:number, played:number, mode:Mode, value:number) {
  if (!validTempo(source) || !Number.isFinite(value) || ![recorded,played].every(r=>r===100/3 || r===45)) return null
  const rpm = played/recorded
  const ratio = mode==='percent' ? rpm*(1+value/100) : mode==='bpm' ? value/source : 2**(value/12)
  if (!(ratio>0 && ratio<=100)) return null
  return {percent:100*(ratio/rpm-1), bpm:source*ratio, semitones:12*Math.log2(ratio)}
}
