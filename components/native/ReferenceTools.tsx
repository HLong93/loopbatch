'use client'

import {useState} from 'react'
import {audioSize, convertAudioUnit, delayRows, nearestNote, noteRows, type AudioSpec, type Tuning, type Unit} from '@/lib/charts'
import {divisions, feels} from '@/lib/delay-studio'
import './mix-tools.css'

const units = {s:'Duration (seconds)', min:'Duration (minutes)', MB:'Size (MB)', GB:'Size (GB)'}
const number = new Intl.NumberFormat('en-US',{maximumFractionDigits:9})

export function FileSize() {
  const [format,setFormat] = useState<AudioSpec['format']>('WAV')
  const [rate,setRate] = useState(48000)
  const [bits,setBits] = useState(24)
  const [channels,setChannels] = useState(2)
  const [kbps,setKbps] = useState(320)
  const [percent,setPercent] = useState('60')
  const [unit,setUnit] = useState<Unit>('min')
  const [value,setValue] = useState('3')
  const spec:AudioSpec = format==='MP3' ? {format,kbps} : {format,rate,bits,channels,percent:+percent}
  const result = audioSize(spec,+value,unit)
  const budget = unit==='MB' || unit==='GB'
  function changeUnit(next:Unit) {
    const converted = convertAudioUnit(spec,+value,unit,next)
    if (converted!==null) setValue(String(converted))
    setUnit(next)
  }
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      <label>Known value<select value={unit} onChange={e=>changeUnit(e.target.value as Unit)}>
        {Object.entries(units).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>{units[unit]}<input type="number" min="0" step="any" value={value} onChange={e=>setValue(e.target.value)}/></label>
      <label>Format<select value={format} onChange={e=>setFormat(e.target.value as AudioSpec['format'])}>
        {['WAV','AIFF','FLAC','MP3'].map(f=><option key={f}>{f}</option>)}
      </select></label>
      {format==='MP3' ? <label>Total bitrate (kbps)<select value={kbps} onChange={e=>setKbps(+e.target.value)}>
        {[32,40,48,56,64,80,96,112,128,160,192,224,256,320].map(n=><option key={n}>{n}</option>)}
      </select></label> : <>
        <label>Sample rate (Hz)<select value={rate} onChange={e=>setRate(+e.target.value)}>
          {[8000,16000,22050,32000,44100,48000,88200,96000,176400,192000,384000].map(n=><option key={n}>{n}</option>)}
        </select></label>
        <label>Bit depth<select value={bits} onChange={e=>setBits(+e.target.value)}>
          {[16,24,32].map(n=><option key={n} value={n}>{n}-bit</option>)}
        </select></label>
        <label>Channels<select value={channels} onChange={e=>setChannels(+e.target.value)}>
          <option value="1">Mono</option><option value="2">Stereo</option>
        </select></label>
        {format==='FLAC' && <label>Estimated FLAC size (% of PCM)<input type="number" min="1" max="100" step="any" value={percent} onChange={e=>setPercent(e.target.value)}/></label>}
      </>}
    </div>
    <output>{result ? <>
      <span>{result.estimate ? `${format} estimate` : 'PCM audio only · headers excluded'}</span>
      <strong>{budget ? `${number.format(result.seconds)} s · ${number.format(result.seconds/60)} min` : `${number.format(result.bytes/1e6)} MB · ${number.format(result.bytes/1e9)} GB`}</strong>
      <span>{number.format(result.bytes)} bytes · {budget ? 'Audio data before headers and tags' : `${number.format(result.seconds)} seconds`}</span>
    </> : 'Enter a positive duration or size that fits at least one frame. For FLAC, use 1–100%.'}</output>
  </div>
}

export function BpmChart() {
  const [from,setFrom] = useState('60')
  const [to,setTo] = useState('200')
  const [division,setDivision] = useState(4)
  const rows = delayRows(+from,+to,division)
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      <label>From BPM<input type="number" min="60" max="200" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To BPM<input type="number" min="60" max="200" value={to} onChange={e=>setTo(e.target.value)}/></label>
      <label>Note length<select value={division} onChange={e=>setDivision(+e.target.value)}>
        {divisions.map(n=><option key={n} value={n}>1/{n}</option>)}
      </select></label>
      <button type="button" onClick={()=>{setFrom('60'); setTo('200')}}>Show all tempos</button>
    </div>
    <output>{rows ? `${rows.length} ${rows.length===1?'tempo':'tempos'} · 1/${division} delay times in milliseconds` : 'Use whole BPM values from 60 to 200, lowest first.'}</output>
    {rows && <div className="reference-scroll" tabIndex={0} role="region" aria-label="Delay times by tempo">
      <table><caption>1/{division} note · milliseconds</caption><thead><tr><th scope="col">BPM</th>{feels.map(f=><th key={f} scope="col">{f}</th>)}</tr></thead>
        <tbody>{rows.map(({bpm,times})=><tr key={bpm}><th scope="row">{bpm}</th>{times.map((ms,i)=><td key={feels[i]}>{ms}</td>)}</tr>)}</tbody>
      </table>
    </div>}
    <div className="mix-options"><a href="/bpm-to-ms/">Dial in delay &amp; reverb</a><a href="/batch/">Batch rename loops</a></div>
  </div>
}

export function FrequencyChart() {
  const [tuning,setTuning] = useState<Tuning>(440)
  const [index,setIndex] = useState(21)
  const [input,setInput] = useState<string|null>(null)
  const [sub,setSub] = useState(false)
  const notes = noteRows(tuning)
  const match = input===null ? null : nearestNote(+input,tuning)
  const target = input===null ? notes[index] : match
  const cents = match && Math.round(match.cents*100)/100
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      <label>Concert pitch<select value={tuning} onChange={e=>setTuning(+e.target.value as Tuning)}>
        <option value="440">A4 = 440 Hz</option><option value="432">A4 = 432 Hz</option>
      </select></label>
      <label>Chart range<select value={sub?'sub':'all'} onChange={e=>setSub(e.target.value==='sub')}>
        <option value="all">All notes · C0–B8</option><option value="sub">808 sub-bass · 20–80 Hz</option>
      </select></label>
      <label>Target note<select value={input===null ? index : ''} onChange={e=>{setIndex(+e.target.value); setInput(null)}}>
        <option value="" disabled>Choose a note</option>
        {notes.map(n=><option key={n.index} value={n.index}>{n.name}</option>)}
      </select></label>
      <label>Or enter frequency (Hz)<input type="number" min="0" step="any" value={input ?? ''} placeholder="e.g. 54.5" onChange={e=>setInput(e.target.value)}/></label>
    </div>
    <output>{target ? <>
      <strong>{target.name} · {target.hz.toFixed(5)} Hz</strong>
      {cents!==null && <span>{cents===0 ? 'In tune' : `${Math.abs(cents)} cents ${cents>0?'sharp · lower':'flat · raise'} the sample pitch`}</span>}
      {target.sub && <span>808 sub-bass range · 20–80 Hz</span>}
    </> : 'Choose a note or enter a frequency with a nearest note between C0 and B8.'}</output>
    <div className="reference-scroll" tabIndex={0} role="region" aria-label="Note frequencies">
      <table><caption>{sub?'808 sub-bass':'Equal temperament'} · A4 = {tuning} Hz</caption>
        <thead><tr><th scope="col">Note</th><th scope="col">Frequency (Hz)</th><th scope="col">MIDI</th></tr></thead>
        <tbody>{notes.filter(n=>!sub || n.sub).map(n=><tr key={n.index} aria-current={n.index===target?.index ? 'true' : undefined}>
          <th scope="row">{n.name}</th><td>{n.hz.toFixed(5)}</td><td>{n.index+12}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>
}
