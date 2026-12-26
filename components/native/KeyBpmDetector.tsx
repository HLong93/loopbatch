'use client'
import AudioWaveform,{type WaveformBuffer} from './AudioWaveform'
import {IdleScreen,BpmStepper} from './Analyzer'
import {useState,useEffect,useRef,useCallback} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {decode} from '@/lib/decode'
import {tempo} from '@/lib/tempo'
import {detectKey,keys,formatTaggedName} from '@/lib/key'
import {count} from '@/lib/free-events'
import {keyBpmWords as t} from '@/lib/ui-strings'
import ProCard from './ProCard'

const privacy=<span className="tool-bar-note">Audio stays on your device — nothing is uploaded or sent to a server.</span>
const pause=()=>new Promise(resolve=>setTimeout(resolve,30))
type Result=ReturnType<typeof detectKey>&ReturnType<typeof tempo>&{name:string,audioBuffer:WaveformBuffer,file:File}
export default function KeyBpmDetector(){
 const [file,setFile]=useState<File>(),[over,drag]=useState(false),[sample,setSample]=useState(false)
 const [stage,step]=useState(-1),[error,fail]=useState(''),[result,show]=useState<Result>()
 const [bpm,setBpm]=useState(''),[code,setCode]=useState(''),[message,notify]=useState('')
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
 function pick(f?:File){if(working)return;setFile(f);show(undefined);fail('');setSample(false);notify('')}
 async function run(demo=false){
  if(working||(!demo&&!file))return
  const source=demo?'key_detector_sample':'key_detector'
  setSample(demo);fail('');step(0);notify('')
  count(demo?'demo_start':'task_start',source)
  try{
   const audio=demo?new File([await (await fetch('/Funkorama.wav')).blob()],'Funkorama.wav'):file!
   const buf=await decode(await audio.arrayBuffer(),/\.wav$/i.test(audio.name))
   step(1);await pause()
   const beat=tempo(buf)
   step(2);await pause()
   const detected=detectKey(buf)
   setBpm(beat.bpm?String(+beat.bpm.toFixed(2)):'');setCode(detected.camelot)
   show({...beat,...detected,name:audio.name,audioBuffer:buf,file:audio})
   count(demo?'demo_complete':'task_complete',source)
  }catch{fail(t.error)}finally{step(-1)}
 }
 async function copy(){try{await navigator.clipboard.writeText(preview);notify('Filename copied.')}catch{notify('Select the filename above and copy it manually.')}}
 return <div data-capability="bpm-key-detector" data-operation="analyze" data-state={state} data-shipsite-manual-tasks="" data-clarity-mask="true">
 <ToolFrame label={t.run} state={state} error="decode">
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/>Local BPM & key engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span></div>{privacy}</div>
 <div className={result?"tool-stage is-result":"tool-stage"}>
 {result&&<div className="det-file-bar"><strong data-clarity-mask="true">{result.name}</strong>
 <button type="button" className="ss-secondary btn-reset-loop" onClick={()=>pick()}>Change file</button></div>}
 {!result&&!working&&<IdleScreen/>}
 <div className={result?"console-deck is-result":"console-deck"}>
 {working?<div className="det-stage-bar" role="status"><strong>{t.stages[stage]}</strong> <progress max={3} value={stage+1} aria-label={t.stages[stage]}/></div>:result?<div className="reading" data-clarity-mask="true" data-tool-output="analysis">
 <div className="reading-meter oled-screen oled-grid"><div className="oled-left"><strong className="figure" data-clarity-mask="true"><span className="fig-tok">{bpm||'—'} BPM</span><wbr/><span className="fig-sep"> ·&nbsp;</span><span className="fig-tok">{key?.key||'Key unknown'}</span><wbr/><span className="fig-sep"> ·&nbsp;</span><span className="fig-tok fig-cam">{code||'—'}</span></strong>
 <p className="reading-meta"><span className={confClass}>{result.level.toUpperCase()}</span> Relative: {key?`${key.relative} (${key.relativeCamelot})`:'—'} {altKey&&<button type="button" className="alt-key-chip" onClick={()=>{setCode(altKey.camelot);notify('')}}>Alt: {altKey.key}</button>}</p>
 {(result.level==='low'||result.level==='none')&&<p className="det-warning" role="status">No clear tonal match. Check the key by ear or leave it out.</p>}
 {!result.strong&&<p className="det-warning">Weak pulse. Check the BPM or enter your own.</p>}
 {result.bpm>0&&<div className="choices">{['Half','Original','Double'].map((label,i)=>{
  const v=+(result.bpm*2**(i-1)).toFixed(2)
  return <div key={label}><button type="button" aria-pressed={Number(bpm)===v} onClick={()=>{setBpm(String(v));notify('')}}>{label}</button><span>{v} BPM</span></div>
 })}</div>}
 </div>
 <div className="oled-right"><AudioWaveform compact buffer={result.audioBuffer} file={result.file} bpm={Number(bpm)}/></div></div>
 <div className="reading-dock det-dock-grid">
 <Wheel code={code} select={value=>{setCode(value);notify('')}}/>
 <div className="reading-manual"><div className="det-controls">
 <div className="det-bpm-field"><label htmlFor="detector-bpm">BPM</label><BpmStepper id="detector-bpm" value={bpm} change={value=>{setBpm(value);notify('')}}/></div>
 <div className="det-key-field"><div className="det-key-head"><label htmlFor="detector-key">Key</label>
 {key&&<HearKey tone={key} notify={notify}/>}</div>
 <select id="detector-key" data-clarity-mask="true" value={code} onChange={e=>{setCode(e.target.value);notify('')}}><option value="">Omit key</option>{keys.map(k=><option key={k.camelot} value={k.camelot}>{k.key} · {k.camelot}</option>)}</select></div></div>
 <div className="reading-preview"><div><span className="reading-preview-label">Filename preview:</span> <output data-clarity-mask="true" style={{overflowWrap:'anywhere'}}>{preview}</output>
 <span role="status">{message}</span></div>
 <div className="det-action-row"><button type="button" className="ss-secondary copy-btn" onClick={copy}>Copy filename</button>
 {downloadUrl&&<a className="ss-primary download-btn" href={downloadUrl} download={preview}>Download</a>}</div></div></div>
 </div></div>:<div className="console-input">
 <div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files[0])}}>
 <Dropzone over={over} choose={file?'Change audio':t.choose} file={<input type="file" data-clarity-mask="true" data-tool-input="audio" aria-label={t.choose} accept=".wav,.mp3" onChange={e=>{pick(e.target.files?.[0]);e.target.value=''}}/>}>{!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong data-clarity-mask="true">{file?.name||t.drop}</strong></Dropzone></div>
 {error&&<p role="alert">{error}</p>}
 {file&&<PrimaryAction data-tool-action="run" onClick={()=>run()}>{t.run}</PrimaryAction>}
 </div>}
 {!working&&!result&&<div className="det-idle-side"><div className="sample"><div className="sample-pills"><button className="sample-pad" data-shipsite-sample="" onClick={()=>run(true)}><span className="pad-cue"><svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"><path fill="currentColor" d="M1 0L8 4L1 8Z"/></svg></span><strong>Try Funkorama</strong><small>16s</small></button></div><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">Kevin MacLeod, excerpt</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
 <div className="camelot-legend"><div><strong>A</strong>Minor keys · inner ring</div><div><strong>B</strong>Major keys · outer ring</div><div><strong>±1</strong>Neighboring keys for mixing</div></div></div>}
 </div></div></ToolFrame>{result&&<ProCard moment="result" variant="key_detector_result"/>}</div>
}

function Wheel({code,select}:{code:string;select:(value:string)=>void}){
 const number=parseInt(code),ring=code.slice(-1)
 const current=keys.find(k=>k.camelot===code)
 const prev=(number+10)%12+1+ring,next=number%12+1+ring,rel=current?.relativeCamelot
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
 {rel&&<div className="harmonic-chips">
 <button type="button" onClick={()=>select(prev)}>← {prev}</button>
 <button type="button" onClick={()=>select(rel)}>{rel} Rel</button>
 <button type="button" onClick={()=>select(next)}>{next} →</button>
 </div>}</div>
}

function shortLabel(fullKey:string){return fullKey.replace(' major',' maj').replace(' minor',' min')}

function HearKey({tone,notify}:{tone:typeof keys[number];notify:(text:string)=>void}){
 const [playing,setPlaying]=useState(false)
 const context=useRef<AudioContext|null>(null),chordSeqRef=useRef(0)
 const stop=useCallback(()=>{
  chordSeqRef.current++
  const ctx=context.current
  context.current=null
  if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{})
  setPlaying(false)
 },[])
 useEffect(()=>{
  document.addEventListener('visibilitychange',stop)
  return ()=>{document.removeEventListener('visibilitychange',stop);stop()}
 },[tone,stop])
 async function toggle(){
  if(context.current){stop();return}
  const seq=++chordSeqRef.current
  notify('')
  try{
   if(!window.AudioContext)throw new Error('Audio unavailable')
   const ctx=new AudioContext()
   context.current=ctx
   setPlaying(true)
   if(ctx.state==='suspended')await ctx.resume()
   if(seq!==chordSeqRef.current)return
   const filter=ctx.createBiquadFilter(),amp=ctx.createGain(),now=ctx.currentTime
   filter.type='lowpass';filter.frequency.value=980
   filter.connect(amp).connect(ctx.destination)
   amp.gain.setValueAtTime(0,now)
   amp.gain.linearRampToValueAtTime(.12,now+.04)
   amp.gain.exponentialRampToValueAtTime(.0001,now+1.8)
   for(const interval of [0,tone.m?3:4,7]){
    const voice=ctx.createOscillator()
    voice.type='triangle'
    voice.frequency.value=440*2**((48+tone.root+interval-69)/12)
    voice.connect(filter)
    if(interval===7)voice.onended=()=>{if(seq===chordSeqRef.current)stop()}
    voice.start(now);voice.stop(now+1.8)
   }
  }catch{
   if(seq===chordSeqRef.current){stop();notify('Chord playback is unavailable in this browser.')}
  }
 }
 return <button type="button" className="ss-secondary hear-key-btn" onClick={toggle}>{playing?'Stop':`Hear ${shortLabel(tone.key)}`}</button>
}
