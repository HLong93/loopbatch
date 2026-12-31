'use client'

import {useState} from 'react'
import {lengthAt, pitch, pulse, ranges, rates, type LengthUnit, type PitchUnit} from '@/lib/loop-tools'
import './mix-tools.css'

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(12)))
}

function Tempo({label, value, change}: {label: string; value: string; change: (s: string) => void}) {
  return <label>{label}<input type="number" min="1" max="400" step="any" value={value} onChange={e => change(e.target.value)}/></label>
}

// Only the last edited field drives the calculation. Never feed rounded displays back into it.
function Fields<T extends string>({labels, entry, update, result}: {
  labels: [T,string][]; entry: {unit:T; raw:string}; update: (next:{unit:T; raw:string}) => void
  result: Record<T,number> | null
}) {
  return <div className="mix-options loop-fields">{labels.map(([unit,label]) =>
    <label key={unit}>{label}<input type="number" step={unit === 'samples' ? 1 : 'any'}
      value={unit === entry.unit ? entry.raw : result ? fmt(result[unit]) : ''}
      onChange={e => update({unit, raw:e.target.value})}/></label>
  )}</div>
}

const pitchLabels: [PitchUnit,string][] = [['semitones','Semitones'],['cents','Cents (total)'],['target','Target BPM'],['speed','Playback speed (%)'],['stretch','Time stretch (% of original duration)']]
export function PitchShift() {
  const [source,setSource] = useState('120')
  const [entry,setEntry] = useState<{unit:PitchUnit;raw:string}>({unit:'semitones',raw:'2'})
  const result = entry.raw ? pitch(Number(source), entry.unit, Number(entry.raw)) : null
  return <div className="tool-workbench mix-sheet">
    <Tempo label="Original BPM" value={source} change={setSource}/>
    <p>Edit any field below. Pitch and tempo move together with key lock off.</p>
    <Fields labels={pitchLabels} entry={entry} update={setEntry} result={result}/>
    <output>{result ? `${fmt(result.target)} BPM · ${fmt(result.cents)} cents · ${fmt(result.stretch)}% of the original length` : 'Enter 1–400 original BPM and a shift within ±48 semitones (6.25–1600% speed or duration).'}</output>
    <a href="/tempo-change-calculator/">Check the new duration of a recording</a>
  </div>
}

export function PulseCheck() {
  const [tag,setTag] = useState('87')
  const [choice,setChoice] = useState(1)
  const rows = pulse(Number(tag))
  return <div className="tool-workbench mix-sheet">
    <Tempo label="Detected or tagged BPM" value={tag} change={s => {setTag(s); setChoice(1)}}/>
    {rows && <div className="mix-options pulse-options">{rows.map(({bpm,genres},i) =>
      <button key={i} type="button" aria-pressed={choice === i} onClick={() => setChoice(i)}>
        {['Half-time','As tagged','Double-time'][i]}<br/><strong>{fmt(bpm)} BPM</strong><br/>{genres.join(' / ') || 'Outside guide ranges'}
      </button>
    )}</div>}
    <output>{rows ? `Selected label: ${fmt(rows[choice].bpm)} BPM · One 4/4 bar takes ${Number((240/rows[choice].bpm).toFixed(4))} s` : 'Enter a tempo from 1 to 400 BPM.'}</output>
    <a href="/batch/">Verify loop BPM in batch</a>
    <table><caption>Approximate genre ranges, not detection rules</caption>
      <thead><tr><th scope="col">Style</th><th scope="col">BPM</th></tr></thead>
      <tbody>{ranges.map(r => <tr key={r.name}><th scope="row">{r.name}</th><td>{r.low}–{r.high}</td></tr>)}</tbody>
    </table>
  </div>
}

const lengthLabels: [LengthUnit,string][] = [['bars','Bars'],['beats','Total beats'],['seconds','Seconds'],['ms','Milliseconds'],['samples','Samples per channel (nearest whole frame)']]
export function LoopSamples() {
  const [tempo,setTempo] = useState('128')
  const [meter,setMeter] = useState('4')
  const [rate,setRate] = useState(44100)
  const [entry,setEntry] = useState<{unit:LengthUnit;raw:string}>({unit:'bars',raw:'1'})
  const result = lengthAt(Number(tempo), Number(meter), rate, entry.unit, Number(entry.raw))
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      <Tempo label="Tempo (BPM)" value={tempo} change={setTempo}/>
      <label>Beats per bar<input type="number" min="1" max="16" value={meter} onChange={e => setMeter(e.target.value)}/></label>
    </div>
    <label>Sample rate<select value={rate} onChange={e => setRate(Number(e.target.value))}>{rates.map(r => <option key={r} value={r}>{r/1000} kHz</option>)}</select></label>
    <p>Edit any length below. The last field you change stays fixed.</p>
    <Fields labels={lengthLabels} entry={entry} update={setEntry} result={result && {...result,samples:result.frames}}/>
    <output>{result ? <><span>Cut at {result.frames} frames · {fmt(result.seconds)} s on the grid</span><span>Before rounding: {fmt(result.samples)} samples per channel</span></> : 'Use 1–400 BPM, 1–16 whole beats per bar and a positive length that rounds to at least one frame. Enter samples as whole numbers.'}</output>
    <a href="/loop-length-calculator/">Find BPM from a known loop length</a>
  </div>
}
