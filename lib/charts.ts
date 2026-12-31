import {defaults, delayStudio, divisions} from './delay-studio.ts'

export type AudioSpec = {format:'MP3', kbps:number} | (
  {rate:number, bits:number, channels:number} &
  ({format:'WAV'|'AIFF'} | {format:'FLAC', percent:number})
)
const unitScale = {s:1,min:60,MB:1e6,GB:1e9}
export type Unit = keyof typeof unitScale
const isSize = (unit:Unit) => unit==='MB' || unit==='GB'

export function convertAudioUnit(spec:AudioSpec, value:number, from:Unit, to:Unit) {
  const result = audioSize(spec,value,from)
  if (!result) return null
  // A 1 GB budget stays 1000 MB even if its last bytes cannot hold a full frame.
  if (isSize(from)===isSize(to)) return value*unitScale[from]/unitScale[to]
  return (isSize(to) ? result.bytes : result.seconds)/unitScale[to]
}

export function audioSize(spec:AudioSpec, value:number, unit:Unit) {
  if (!Number.isFinite(value) || value<=0) return null
  const budget = isSize(unit)
  const amount = value*unitScale[unit]
  // Preserve integer byte values after decimal unit conversion (e.g. 0.000249 MB).
  const capacity = Math.floor(amount + Math.min(1e-5,amount*Number.EPSILON))
  let bytes:number, seconds:number
  if (spec.format==='MP3') {
    if (!(spec.kbps>0 && spec.kbps<=320)) return null
    const perSecond = spec.kbps*1000/8
    bytes = budget ? capacity : Math.round(amount*perSecond)
    seconds = budget ? bytes/perSecond : amount
  } else {
    const {rate,bits,channels} = spec
    if (!Number.isSafeInteger(rate) || rate<1 || ![16,24,32].includes(bits) || ![1,2].includes(channels)) return null
    const percent = spec.format==='FLAC' ? spec.percent : 100
    if (!(percent>=1 && percent<=100)) return null
    // Scale both sides before division: 6 * 0.8 rounds up and can lose a whole frame.
    const frameHundredths = bits/8*channels*percent
    const frames = budget ? Math.floor(capacity*100/frameHundredths) : Math.round(amount*rate)
    if (!Number.isSafeInteger(frames)) return null
    bytes = Math.round(frames*frameHundredths/100)
    seconds = frames/rate
  }
  if (!Number.isSafeInteger(bytes) || bytes<1) return null
  return {bytes,seconds,estimate:spec.format==='MP3' || spec.format==='FLAC'}
}

export function delayRows(from:number, to:number, division:number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from<60 || to>200 || from>to || !divisions.some(n=>n===division)) return null
  return Array.from({length:to-from+1},(_,i)=>{
    const bpm = from+i
    const {cells} = delayStudio({...defaults,bpm:String(bpm)})!
    return {bpm,times:cells.filter(cell=>cell.den===division).map(cell=>cell.msText)}
  })
}

export type Tuning = 440|432
const spellings = ['C','C♯/D♭','D','D♯/E♭','E','F','F♯/G♭','G','G♯/A♭','A','A♯/B♭','B']
function pitch(index:number, a4:Tuning) {
  const octave = Math.floor(index/12)
  const name = spellings[index%12].split('/').map(n=>n+octave).join(' / ')
  const hz = a4*2**((index-57)/12) // C0 is 57 semitones below A4.
  return {index,name,hz,sub:hz>=20 && hz<=80}
}
export function noteRows(a4:Tuning) {
  return Array.from({length:108},(_,i)=>pitch(i,a4))
}
export function nearestNote(hz:number, a4:Tuning) {
  const position = 57+12*Math.log2(hz/a4)
  const index = Math.round(position)
  if (!Number.isFinite(index) || index<0 || index>=108) return null
  return {...pitch(index,a4),cents:(position-index)*100}
}
