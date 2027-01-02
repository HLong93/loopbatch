'use client'
import AudioWaveform,{type WaveformBuffer} from './AudioWaveform'
import {IdleScreen,BpmStepper} from './Analyzer'
import {useState,useEffect,useRef,useCallback} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {readAudio,issue} from '@/lib/decode'
import {diagnoseDecodeFailure,type DecodeFailureDiagnosis} from '@/lib/decode-fallback'
import DecodeFallbackCard from './DecodeFallbackCard'
import {tempo} from '@/lib/tempo'
import {detectKey,keys,formatTaggedName} from '@/lib/key'
import {count} from '@/lib/free-events'
import {keyBpmWords as t} from '@/lib/ui-strings'
import ProCard from './ProCard'
import {displayName, PrintButton, StudioSheet} from './StudioSheet'

const privacy=<span className="tool-bar-note">Audio stays on your device — nothing is uploaded or sent to a server.</span>
const pause=()=>new Promise(resolve=>setTimeout(resolve,30))
type Result=ReturnType<typeof detectKey>&ReturnType<typeof tempo>&{name:string,audioBuffer:WaveformBuffer,file:File}
export default function KeyBpmDetector(){
 const [file,setFile]=useState<File>(),[over,drag]=useState(false),[sample,setSample]=useState(false)
 const [reason,setReason]=useState('')
 const [stage,step]=useState(-1),[error,fail]=useState(''),[decodeFailure,setDecodeFailure]=useState<DecodeFailureDiagnosis|null>(null),[result,show]=useState<Result>()
 const [bpm,setBpm]=useState(''),[code,setCode]=useState(''),[message,notify]=useState('')
 const synth=useKeySynth(notify)
 const [playOnWheel,setPlayOnWheel]=useState(false)
 function togglePlayOnWheel(){
  if(playOnWheel&&synth.playingChord)synth.stop()
  setPlayOnWheel(!playOnWheel)
 }
 function selectTarget(value:string){
  const targetKey=keys.find(k=>k.camelot===value)
  if(!targetKey)return
  setCode(value);notify('')
  if(playOnWheel)synth.playChord(targetKey)
  else synth.stop()
 }
 const working=stage>=0,state=sample?'idle':working?'working':error?'error':result?'result':'idle'
 const key=keys.find(k=>k.camelot===code)
 const preview=result?formatTaggedName(result.name,Number(bpm),code,key?.shortKey||''):''
 const altKey=keys.find(k=>k.key===result?.alt)
 const confClass=`conf-chip conf-${result?.level}`
 const [downloadUrl,setDownloadUrl]=useState('')
 useEffect(()=>{
  if(!result){setDownloadUrl('');return}
  const url=URL.createObjectURL(result.file)
  setDownloadUrl(url)
  return ()=>URL.revokeObjectURL(url)
 },[result])
 function pick(f?:File){if(working)return;synth.stop();setFile(f);show(undefined);fail('');setDecodeFailure(null);setSample(false);notify('')}
 async function run(demo=false){
  if(working||(!demo&&!file))return
  synth.stop()
  const source=demo?'key_detector_sample':'key_detector'
  show(undefined);setSample(demo);fail('');setDecodeFailure(null);step(0);notify('')
  count(demo?'demo_start':'task_start',source)
  try{
   const audio=demo?new File([await (await fetch('/Funkorama.wav')).blob()],'Funkorama.wav'):file!
   const buf=await readAudio(audio)
   step(1);await pause()
   const beat=tempo(buf)
   step(2);await pause()
   const detected=detectKey(buf)
   setBpm(beat.bpm?String(+beat.bpm.toFixed(2)):'');setCode(detected.camelot)
   show({...beat,...detected,name:audio.name,audioBuffer:buf,file:audio})
   count(demo?'demo_complete':'task_complete',source)
  }catch(e){const problem=issue(e);const diagnosis=diagnoseDecodeFailure(e,demo?undefined:file);setReason(problem.code);setDecodeFailure(diagnosis);fail(problem.message);if(!demo)count('task_error','key_detector',diagnosis.telemetryProps)}finally{step(-1)}
 }
 async function copy(){try{await navigator.clipboard.writeText(preview);notify('Filename copied.')}catch{notify('Select the filename above and copy it manually.')}}
 return <div data-capability="bpm-key-detector" data-operation="analyze" data-state={state} data-shipsite-manual-tasks="" data-clarity-mask="true">
 <ToolFrame label={t.run} state={state} error={reason}>
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/><span className="hw-silk">CH 02 // TONAL DSP</span>Local BPM & key engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span><span className="spec-chip">M4A</span><span className="spec-chip hw-chip-zero">ZERO UPLOAD</span></div>{privacy}</div>
 <div className={result?"tool-stage is-result":"tool-stage"}>
 {result&&<div className="det-file-bar"><strong data-clarity-mask="true">{result.name}</strong>
 <button type="button" className="ss-secondary btn-reset-loop" onClick={()=>pick()}>Change file</button></div>}
 {!result&&!working&&<IdleScreen/>}
 <div className={result?"console-deck is-result":"console-deck"}>
 {working?<div className="det-stage-bar" role="status"><strong>{t.stages[stage]}</strong> <progress max={3} value={stage+1} aria-label={t.stages[stage]}/></div>:result?<div className="reading" data-clarity-mask="true" data-tool-output="analysis">
 <div className="reading-meter oled-screen oled-grid"><div className="oled-left"><strong className="figure" data-clarity-mask="true"><span className="fig-tok">{bpm||'—'} BPM</span><wbr/><span className="fig-sep"> ·&nbsp;</span><span className="fig-tok">{key?.key||'Key unknown'}</span><wbr/><span className="fig-sep"> ·&nbsp;</span><span className="fig-tok fig-cam">{code||'—'}</span></strong>
 <p className="reading-meta"><span className={confClass}>{result.level.toUpperCase()}</span> Relative: {key?`${key.relative} (${key.relativeCamelot})`:'—'} {altKey&&<button type="button" className="alt-key-chip" onClick={()=>selectTarget(altKey.camelot)}>Alt: {altKey.key}</button>}</p>
 {(result.level==='low'||result.level==='none')&&<p className="det-warning" role="status">No clear tonal match. Check the key by ear or leave it out.</p>}
 {!result.strong&&<p className="det-warning">Weak pulse. Check the BPM or enter your own.</p>}
 {result.bpm>0&&<div className="choices">{['Half','Original','Double'].map((label,i)=>{
  const v=+(result.bpm*2**(i-1)).toFixed(2)
  return <div key={label}><button type="button" aria-pressed={Number(bpm)===v} onClick={()=>{setBpm(String(v));notify('')}}>{label}</button><span>{v} BPM</span></div>
 })}</div>}
 </div>
 <div className="oled-right"><AudioWaveform compact buffer={result.audioBuffer} file={result.file} bpm={Number(bpm)}/></div></div>
 <div className="reading-dock det-dock-grid">
 <Wheel code={code} select={selectTarget} playOnWheel={playOnWheel} togglePlayOnWheel={togglePlayOnWheel}/>
 <div className="reading-manual"><div className="det-controls">
 <div className="det-bpm-field"><label htmlFor="detector-bpm">BPM</label><BpmStepper id="detector-bpm" value={bpm} change={value=>{setBpm(value);notify('')}}/></div>
 <div className="det-key-field"><div className="det-key-head"><label htmlFor="detector-key">Key</label>
 {key&&<button type="button" className="ss-secondary hear-key-btn" onClick={()=>synth.playingChord?synth.stop():synth.playChord(key)}>{synth.playingChord?'Stop':`Hear ${shortLabel(key.key)}`}</button>}</div>
 <select id="detector-key" data-clarity-mask="true" value={code} onChange={e=>{synth.stop();setCode(e.target.value);notify('')}}><option value="">Omit key</option>{keys.map(k=><option key={k.camelot} value={k.camelot}>{k.key} · {k.camelot}</option>)}</select></div></div>
 <div className="reading-preview"><div><span className="reading-preview-label">Filename preview:</span> <output data-clarity-mask="true" style={{overflowWrap:'anywhere'}}>{preview}</output>
 <span role="status">{message}</span></div>
 <div className="det-action-row"><button type="button" className="ss-secondary copy-btn" onClick={copy}>Copy filename</button>
 {downloadUrl&&<a className="ss-primary download-btn" href={downloadUrl} download={preview}>Download</a>}</div></div>
 {key&&<ScalePiano tone={key} onPlayScale={()=>synth.playScale(key)} playingScale={synth.playingScale} onNote={synth.playNote} soundingPc={synth.soundingPc}/>}
 </div>
 {key&&<HarmonicMatrix current={key} select={selectTarget}/>}
 </div></div>:<div className="console-input">
 <div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files[0])}}>
 <Dropzone over={over} choose={file?'Change audio':t.choose} file={<input type="file" data-clarity-mask="true" data-tool-input="audio" aria-label={t.choose} accept=".wav,.mp3,.m4a,audio/mp4" onChange={e=>{pick(e.target.files?.[0]);e.target.value=''}}/>}>{!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong data-clarity-mask="true">{file?.name||t.drop}</strong></Dropzone></div>
 {decodeFailure?<DecodeFallbackCard diagnosis={decodeFailure} surface="detector" busy={working} onTrySample={()=>void run(true)}/>:error&&<p role="alert">{error}</p>}
 {file&&<PrimaryAction data-tool-action="run" onClick={()=>run()}>{t.run}</PrimaryAction>}
 </div>}
 {!working&&!result&&<div className="det-idle-side"><div className="sample"><div className="sample-pills"><button className="sample-pad" data-shipsite-sample="" onClick={()=>run(true)}><span className="pad-cue"><svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"><path fill="currentColor" d="M1 0L8 4L1 8Z"/></svg></span><strong>Try Funkorama</strong><small>16s</small></button></div><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">Kevin MacLeod, excerpt</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
 <div className="camelot-legend"><div><strong>A</strong>Minor keys · inner ring</div><div><strong>B</strong>Major keys · outer ring</div><div><strong>±1</strong>Neighboring keys for mixing</div></div></div>}
 </div></div></ToolFrame>
 {result&&<PrintButton/>}
 <StudioSheet title="BPM & key" fields={result?[
  [sample?'Sample loop':'Original',displayName(result.name)],['Tempo',+bpm>0&&Number.isFinite(+bpm)?`${bpm} BPM`:'Not measured'],
  ['Key / Camelot',key?`${key.key} · ${code}`:'Omitted'],['Filename preview',displayName(preview)]
 ]:[]}>{result?<p>Check tempo and key by ear before using these values.</p>:<p>No results yet. Analyze a loop before printing.</p>}</StudioSheet>
 {result&&<ProCard moment="result" variant="key_detector_result"/>}</div>
}

function Wheel({code,select,playOnWheel,togglePlayOnWheel}:{code:string;select:(value:string)=>void;playOnWheel:boolean;togglePlayOnWheel:()=>void}){
 const number=parseInt(code),ring=code.slice(-1)
 const current=keys.find(k=>k.camelot===code)
 return <div className="det-wheel"><svg className="camelot-wheel" viewBox="-120 -120 240 240" role="group" aria-label="Camelot key wheel">
 {['B','A'].map(side=>Array.from({length:12},(_,index)=>{
  const n=index+1,value=n+side,active=code===value
  const delta=Math.abs(number-n),related=side===ring?delta===1||delta===11:n===number
  const inner=side==='B'?78:38,outer=inner+40
  const point=(radius:number,offset=0)=>{
   const angle=(n+offset-3)*Math.PI/6
   return [radius*Math.cos(angle),radius*Math.sin(angle)]
  }
  const [x,y]=point(inner+20)
  const arc=`M${point(inner,-.5)} L${point(outer,-.5)} A${outer} ${outer} 0 0 1 ${point(outer,.5)} L${point(inner,.5)} A${inner} ${inner} 0 0 0 ${point(inner,-.5)} Z`
  const info=keys.find(k=>k.camelot===value)
  return <g key={value} data-code={value} role="button" aria-label={`${value} ${info?.key}`} aria-pressed={active} tabIndex={0} cursor="pointer" onClick={()=>select(value)} onKeyDown={event=>{
   if(event.key===' '||event.key==='Enter'){event.preventDefault();select(value)}
  }}>
   <title>{value} — {info?.key||''}</title>
   <path d={arc} stroke="#050608" strokeWidth={2} fill={active?'#ff5a1f':related?'#fbbf24':'#262a35'}/>
   <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={side==='B'?12:10.5} fontWeight={700} fill={active||related?'#050608':'#f3f4f6'}>{value}</text>
  </g>
 }))}
 <text textAnchor="middle" dominantBaseline="central" fill="#ff8c5a" fontWeight={700} fontSize={14}>{current?shortLabel(current.key):'Key'}</text>
 </svg>
 <button type="button" className="wheel-play-toggle" aria-pressed={playOnWheel} onClick={togglePlayOnWheel}><span className="wheel-play-led" aria-hidden="true"/>Play on wheel click: {playOnWheel?'On':'Off'}</button>
 </div>
}

function shortLabel(fullKey:string){return fullKey.replace(' major',' maj').replace(' minor',' min')}

type Tone=typeof keys[number]
const scaleSteps=(tone:Tone)=>tone.m?[0,2,3,5,7,8,10,12]:[0,2,4,5,7,9,11,12]

function useKeySynth(notify:(text:string)=>void){
 const ctxRef=useRef<AudioContext|null>(null)
 const voicesRef=useRef(new Set<OscillatorNode>())
 const timersRef=useRef(new Set<number>()),seqRef=useRef(0)
 const noteSeqRef=useRef(0),noteTimerRef=useRef<number|null>(null)
 const [playingScale,setPlayingScale]=useState(false),[playingChord,setPlayingChord]=useState(false)
 const [scalePc,setScalePc]=useState<number|null>(null),[notePc,setNotePc]=useState<number|null>(null)
 const choke=useCallback(()=>{
  seqRef.current++;noteSeqRef.current++
  timersRef.current.forEach(id=>window.clearTimeout(id))
  timersRef.current.clear()
  if(noteTimerRef.current!==null)window.clearTimeout(noteTimerRef.current)
  noteTimerRef.current=null
  voicesRef.current.forEach(osc=>{osc.stop();osc.disconnect()})
  voicesRef.current.clear()
  setPlayingScale(false);setPlayingChord(false);setScalePc(null);setNotePc(null)
 },[])
 const stop=useCallback(()=>{
  choke()
  const ctx=ctxRef.current
  ctxRef.current=null
  if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{})
 },[choke])
 useEffect(()=>{
  const hide=()=>{if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',stop)
  return ()=>{
   document.removeEventListener('visibilitychange',hide)
   window.removeEventListener('pagehide',stop)
   stop()
  }
 },[stop])
 async function withAudio(play:(ctx:AudioContext)=>void){
  const seq=seqRef.current
  notify('')
  try{
   const ctx=ctxRef.current??(ctxRef.current=new AudioContext())
   if(ctx.state==='suspended')await ctx.resume()
   if(seq===seqRef.current&&ctxRef.current===ctx)play(ctx)
  }catch{
   if(seq===seqRef.current){stop();notify('Audio playback is unavailable in this browser.')}
  }
 }
 function later(ms:number,action:()=>void){
  const seq=seqRef.current
  const id=window.setTimeout(()=>{
   timersRef.current.delete(id)
   if(seq===seqRef.current)action()
  },ms)
  timersRef.current.add(id)
 }
 function triggerVoice(ctx:AudioContext,midi:number,at:number,dur:number,peak:number){
  const filter=ctx.createBiquadFilter(),amp=ctx.createGain()
  filter.type='lowpass';filter.frequency.value=1450
  filter.connect(amp).connect(ctx.destination)
  amp.gain.setValueAtTime(0,at)
  amp.gain.linearRampToValueAtTime(peak,at+.012)
  amp.gain.exponentialRampToValueAtTime(.0001,at+dur)
  const hz=440*2**((midi-69)/12)
  for(const harmonic of [1,2]){
   const osc=ctx.createOscillator(),level=ctx.createGain()
   osc.type=harmonic===1?'triangle':'sine'
   osc.frequency.value=hz*harmonic
   level.gain.value=harmonic===1?1:.18
   osc.connect(level).connect(filter)
   osc.onended=()=>{voicesRef.current.delete(osc);osc.disconnect();level.disconnect()}
   osc.start(at);voicesRef.current.add(osc);osc.stop(at+dur)
  }
 }
 function playNote(midi:number,dur=.95){
  const seq=++noteSeqRef.current
  void withAudio(ctx=>{
   triggerVoice(ctx,midi,ctx.currentTime,dur,.17)
   if(seq!==noteSeqRef.current)return
   if(noteTimerRef.current!==null)window.clearTimeout(noteTimerRef.current)
   setNotePc(midi%12)
   noteTimerRef.current=window.setTimeout(()=>{
    if(seq===noteSeqRef.current&&ctxRef.current===ctx){setNotePc(null);noteTimerRef.current=null}
   },260)
  })
 }
 function playChord(tone:Tone){
  choke();setPlayingChord(true)
  void withAudio(ctx=>{
   const at=ctx.currentTime
   for(const step of [0,tone.m?3:4,7])triggerVoice(ctx,48+tone.root+step,at,1.7,.12)
   later(1700,()=>setPlayingChord(false))
  })
 }
 function playScale(tone:Tone){
  if(playingScale){stop();return}
  choke();setPlayingScale(true)
  void withAudio(ctx=>{
   const at=ctx.currentTime
   scaleSteps(tone).forEach((step,i)=>{
    const midi=60+tone.root+step
    triggerVoice(ctx,midi,at+i*.13,.65,.15)
    later(i*130,()=>setScalePc(midi%12))
   })
   later(7*130+650,()=>{setScalePc(null);setPlayingScale(false)})
  })
 }
 return {stop,playNote,playChord,playScale,playingChord,playingScale,soundingPc:notePc??scalePc}
}

function ScalePiano({tone,onPlayScale,playingScale,onNote,soundingPc}:{
 tone:Tone;onPlayScale:()=>void;playingScale:boolean;onNote:(midi:number)=>void;soundingPc:number|null
}){
 const whites=[0,2,4,5,7,9,11]
 const scale=scaleSteps(tone).slice(0,7).map(step=>(tone.root+step)%12)
 // Spell each degree with its own letter, including E# in F# major.
 const letters='CDEFGAB',first=letters.indexOf(tone.key[0])
 const names=scale.map((pc,i)=>{
  const letter=(first+i)%7,diff=(pc-whites[letter]+12)%12
  return letters[letter]+(diff===1?'#':diff===11?'b':'')
 })
 function pianoKey(pc:number,x:number,black:boolean){
  const degree=scale.indexOf(pc),label=names[degree]??'C C# D D# E F F# G G# A A# B'.split(' ')[pc]
  const state=degree===0?'is-root':degree>0?'is-scale':'is-out'
  const width=black?24:38.5,height=black?45:74
  const play=()=>onNote(60+pc)
  return <g key={pc} role="button" tabIndex={0} aria-label={`Play ${label}`} cursor="pointer" data-black={black?'true':undefined}
   className={`piano-key ${state}${soundingPc===pc?' is-sounding':''}`} onPointerDown={play} onKeyDown={event=>{
    if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)play()}
   }}>
   <rect x={x} width={width} height={height} rx={black?2.5:3}/>
   <text textAnchor="middle" x={x+width/2} y={height-6}>{label}</text>
  </g>
 }
 return <div className="scale-piano-panel">
  <div className="piano-head">
   <span className="hw-silk">SCALE · {tone.key.toUpperCase()}</span>
   <div className="piano-notes">{names.map((name,i)=><span key={name} className={i?'piano-note':'piano-note is-root'}>{name}</span>)}</div>
   <button type="button" className="ss-secondary piano-arp-btn" onClick={onPlayScale}>{playingScale?'Stop':'Play scale'}</button>
  </div>
  <svg className="scale-piano-svg" viewBox="0 0 280 76" role="group" aria-label="Interactive 1-octave scale keyboard">
   {whites.map((pc,i)=>pianoKey(pc,i*40,false))}
   {[1,3,6,8,10].map((pc,i)=>pianoKey(pc,[26,66,146,186,226][i],true))}
  </svg>
 </div>
}

function HarmonicMatrix({current,select}:{current:Tone;select:(value:string)=>void}){
 const n=parseInt(current.camelot),ring=current.camelot.slice(-1)
 const shift=(delta:number)=>((n+11+delta)%12+1)+ring
 function card(role:string,code:string,mood=false){
  const target=keys.find(k=>k.camelot===code)!
  return <button type="button" className={mood?'harmonic-mood-btn':'harmonic-card'} onClick={()=>select(code)}>
   <span className="harmonic-role">{role}</span>
   <span className="harmonic-code">{code}</span>
   <span className="harmonic-key">{target.key}</span>
  </button>
 }
 return <div className="harmonic-matrix" role="group" aria-label="Harmonic mix compatibility matrix">
  {card('+1 Energy Boost',shift(1))}
  {card('−1 Energy Drop',shift(-1))}
  {card(current.m?'Relative Major':'Relative Minor',current.relativeCamelot)}
  <div className="harmonic-mood-card">
   <span className="harmonic-role">±3 Mood Shift</span>
   <div className="harmonic-mood-btns">{card('−3',shift(-3),true)}{card('+3',shift(3),true)}</div>
  </div>
 </div>
}
