'use client'

import { useState } from 'react'
import { keys } from '@/lib/key'
import { matches, preview, times, type Preset } from '@/lib/mix-tools'
import './mix-tools.css'

function Tempo({value, change}: {value: string; change: (n: string) => void}) {
  return <label>Tempo (BPM)<input type="number" min="1" max="400" step="any" value={value} onChange={e => change(e.target.value)} /></label>
}

const genres = [['Hip-hop',90],['House',124],['Techno',135],['Drum & bass',174]] as const
export function DelayChart() {
  const [tempo,setTempo] = useState('120')
  const bpm = Number(tempo)
  const eighth = times(bpm,8)
  return <div className="tool-workbench mix-sheet">
    <p className="mix-scope-note">
      Quick genre delay presets &amp; note grid. Need audio echo preview, custom reverb decay math, or LFO Hz?{' '}
      <a href="/bpm-to-ms/">Open the full BPM to Delay &amp; Reverb Calculator →</a>
    </p>
    <Tempo value={tempo} change={setTempo}/>
    <output>{eighth ? `Dotted 1/8 · ${eighth[1]} ms delay  /  1/64 · ${times(bpm,64)![0]} ms pre-delay` : 'Enter 1–400 BPM.'}</output>
    {eighth && <table><caption>Milliseconds per note at {bpm} BPM</caption>
      <thead><tr>{['Note','Straight','Dotted','Triplet'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{[1,2,4,8,16,32,64].map(d=><tr key={d}><th scope="row">1/{d}</th>{times(bpm,d)!.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody>
    </table>}
    <h2>Genre starting points</h2>
    <div className="mix-options">{genres.map(([label,n])=><button type="button" key={n} aria-pressed={n===bpm} onClick={()=>setTempo(String(n))}>{label} · {n} BPM<br/>1/4 = {times(n,4)![0]} ms</button>)}</div>
    <p className="mix-handoff-links">
      <a href="/mp3-bpm-calculator/">Measure an MP3’s BPM locally</a>
      {' · '}
      <a href="/batch/">Batch-rename 3 loops free</a>
      {' · '}
      <a href="/batch/#pro">50-loop Pro ($4.99 once)</a>
    </p>
  </div>
}

const chart = Array.from({length:12},(_,i)=>['A','B'].map(letter=>keys.find(k=>k.camelot===`${i+1}${letter}`)!))
const aliases = ['','D♭','','D♯','','','G♭','', 'A♭','','A♯','']
function label(k: typeof keys[number]) {
  const alias = k.root===1 && !k.m ? 'C♯' : k.root===8 && !k.m ? 'G♯' : aliases[k.root]
  return `${k.camelot} · ${k.key}${alias ? ` (${alias}${k.m?'m':''})` : ''}`
}
export function KeyChart() {
  const [code,setCode] = useState('8A')
  const selected = keys.find(k=>k.camelot===code)!
  const choices = matches(keys,selected)
  return <div className="tool-workbench mix-sheet">
    <label>Starting key<select value={code} onChange={e=>setCode(e.target.value)}>{keys.map(k=><option key={k.camelot} value={k.camelot}>{label(k)}</option>)}</select></label>
    <output>{['−1','+1','Relative','Parallel (contrast)'].map((desc,i)=><span key={desc}>{desc}: {label(choices[i])}</span>)}</output>
    <div className="mix-options">{chart.flat().map(k=><button type="button" key={k.camelot} aria-pressed={code===k.camelot} onClick={()=>setCode(k.camelot)}>{label(k)}</button>)}</div>
    <a href="/batch/">Add BPM to sample filenames in bulk</a>
  </div>
}

const presets = { Live:'Ableton Live', FL:'FL Studio', Logic:'Logic Pro' }
export function NamePreview() {
  const [preset,setPreset] = useState<Preset>('Live')
  const [name,setName] = useState('Glass Hats.wav')
  const [tempo,setTempo] = useState('124')
  return <div className="tool-workbench mix-sheet">
    <label>Filename convention<select value={preset} onChange={e=>setPreset(e.target.value as Preset)}>{Object.entries(presets).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
    <label>Original filename<input maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
    <Tempo value={tempo} change={setTempo}/>
    <output>Preview: {preview(preset,name,Number(tempo)) || 'Enter a filename and 1–400 BPM.'}</output>
    <a href="/batch/">Check BPM and rename copies in bulk</a>
  </div>
}
