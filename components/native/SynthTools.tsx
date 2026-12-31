'use client'

import {useState} from 'react'
import {cueSheet, syncGrid, timestamp, vinyl, type Mode} from '@/lib/synth'
import './mix-tools.css'

function Tempo({value,change}:{value:string,change:(s:string)=>void}) {
  return <label>BPM<input type="number" min="1" max="400" step="any" value={value} onChange={e=>change(e.target.value)}/></label>
}

export function LfoGrid() {
  const [tempo,setTempo] = useState('120')
  const [pre,setPre] = useState(1/16)
  const rows = syncGrid(+tempo,pre)
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields"><Tempo value={tempo} change={setTempo}/>
      <label>Pre-delay<select value={pre} onChange={e=>setPre(+e.target.value)}>
        <option value={0}>Off</option>{[128,64,32,16,8].map(n=><option key={n} value={4/n}>1/{n}</option>)}
      </select></label>
    </div>
    <output>{rows ? `Pre-delay: ${(60000*pre/+tempo).toFixed(3)} ms` : 'Enter 1–400 BPM.'}</output>
    {rows && <table><caption>One LFO cycle per note. Decay is the time left after pre-delay.</caption>
      <thead><tr><th>Note</th><th>LFO (Hz)</th><th>Cycle (ms)</th><th>Decay (ms)</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.note}><th scope="row">{r.note}</th><td>{r.hz.toFixed(5)}</td><td>{r.ms.toFixed(2)}</td><td>{r.decay?.toFixed(2) ?? '—'}</td></tr>)}</tbody>
    </table>}
  </div>
}

export function TempoMap() {
  const [parts,setParts] = useState([{name:'Intro',bars:'8',bpm:'120',beats:'4'},{name:'Verse',bars:'16',bpm:'100',beats:'4'}])
  const rows = cueSheet(parts.map(p=>[+p.bars,+p.bpm,+p.beats]))
  return <div className="tool-workbench mix-sheet">
    {parts.map((part,i)=>{
      const update = (field:keyof typeof part,value:string) => setParts(parts.map(p=>p===part?{...p,[field]:value}:p))
      return <div className="mix-options loop-fields" role="group" aria-label={`Section ${i+1}`} key={i}>
        <label>Section {i+1}<input maxLength={50} value={part.name} onChange={e=>update('name',e.target.value)}/></label>
        <label>Bars<input type="number" min="1" max="9999" value={part.bars} onChange={e=>update('bars',e.target.value)}/></label>
        <Tempo value={part.bpm} change={s=>update('bpm',s)}/>
        <label>Meter<select value={part.beats} onChange={e=>update('beats',e.target.value)}>{[2,3,4,5,6,7].map(n=><option value={n} key={n}>{n}/4</option>)}</select></label>
        {parts.length>1 && <button type="button" onClick={()=>setParts(parts.filter(p=>p!==part))}>Remove section {i+1}</button>}
      </div>
    })}
    <button type="button" onClick={()=>setParts([...parts,{...parts[parts.length-1],name:''}])}>Add section</button>
    <output>{rows ? `Total: ${timestamp(rows[rows.length-1].end)}` : 'Use 1–9,999 whole bars and 1–400 BPM in each section.'}</output>
    {rows && <table><caption>Cue sheet · minutes:seconds.milliseconds</caption><thead><tr><th>Section</th><th>Start</th><th>End</th></tr></thead>
      <tbody>{rows.map((r,i)=><tr key={i}><th scope="row">{parts[i].name.trim() || i+1}</th><td>{timestamp(r.start)}</td><td>{timestamp(r.end)}</td></tr>)}</tbody>
    </table>}
  </div>
}

const modes = {percent:'Pitch fader (%)',bpm:'Target BPM',semitones:'Target shift (semitones)'}
export function VinylPitch() {
  const [tempo,setTempo] = useState('120')
  const [rpm,setRpm] = useState([100/3,100/3])
  const [range,setRange] = useState(8)
  const [mode,setMode] = useState<Mode>('percent')
  const [value,setValue] = useState('0')
  const result = value!=='' && vinyl(+tempo,rpm[0],rpm[1],mode,+value)
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      <Tempo value={tempo} change={setTempo}/>
      <label>Fader range<select value={range} onChange={e=>setRange(+e.target.value)}>{[8,16,50].map(n=><option value={n} key={n}>±{n}%</option>)}</select></label>
      {['Record RPM','Playback RPM'].map((label,i)=><label key={label}>{label}<select value={rpm[i]} onChange={e=>setRpm(rpm.map((n,j)=>i===j?+e.target.value:n))}><option value={100/3}>33⅓</option><option value={45}>45</option></select></label>)}
      <label>Known value<select value={mode} onChange={e=>{
        const next = e.target.value as Mode
        setMode(next); setValue(result ? String(result[next]) : '')
      }}>{Object.entries(modes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>{modes[mode]}<input type="number" step="any" value={value} onChange={e=>setValue(e.target.value)}/></label>
    </div>
    {mode==='percent' && <label>Adjust pitch ±{range}%<input type="range" min={-range} max={range} step="0.01" value={value || 0} onChange={e=>setValue(e.target.value)}/></label>}
    <output>{result ? <><strong>{result.bpm.toFixed(4)} BPM · {result.semitones.toFixed(4)} semitones</strong>
      <span>Fader: {result.percent.toFixed(4)}% · {Math.abs(result.percent)>range+1e-9 ? `Outside ±${range}% range` : 'Within range'}</span></> : 'Enter 1–400 source BPM and a positive playback speed up to 100×.'}</output>
  </div>
}
