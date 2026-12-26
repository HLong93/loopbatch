'use client'
import AudioWaveform,{type WaveformBuffer} from './AudioWaveform'
import {IdleScreen,BpmStepper} from './Analyzer'
import {useState} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {decode} from '@/lib/decode'
import {tempo} from '@/lib/tempo'
import {detectKey,keys,formatTaggedName} from '@/lib/key'
import {count} from '@/lib/free-events'
import {keyBpmWords as t} from '@/lib/ui-strings'
import ProCard from './ProCard'

const privacy=<span className="det-privacy">Audio stays on your device — nothing is uploaded or sent to a server.</span>
const pause=()=>new Promise(resolve=>setTimeout(resolve,30))
type Result=ReturnType<typeof detectKey>&ReturnType<typeof tempo>&{name:string,audioBuffer:WaveformBuffer,file:File}
export default function KeyBpmDetector(){
 const [file,setFile]=useState<File>(),[over,drag]=useState(false),[sample,setSample]=useState(false)
 const [stage,step]=useState(-1),[error,fail]=useState(''),[result,show]=useState<Result>()
 const [bpm,setBpm]=useState(''),[code,setCode]=useState(''),[message,notify]=useState('')
 const working=stage>=0,state=sample?'idle':working?'working':error?'error':result?'result':'idle'
 const key=keys.find(k=>k.camelot===code)
 const preview=result?formatTaggedName(result.name,Number(bpm),code,key?.shortKey||''):''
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
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/>Local BPM & key engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span></div></div>
 <div className={result?"tool-stage is-result":"tool-stage"}>
 {!result&&!working&&<IdleScreen/>}
 <div className={result?"console-deck is-result":"console-deck"}>
 {working?<div className="det-stage-bar" role="status"><strong>{t.stages[stage]}</strong> <progress max={3} value={stage+1} aria-label={t.stages[stage]}/>{privacy}</div>:result?<div className="reading" data-clarity-mask="true" data-tool-output="analysis">
 <div className="reading-meter oled-screen oled-grid"><div className="oled-left"><strong className="figure" data-clarity-mask="true">{bpm||'—'} BPM · {key?.key||'Key unknown'} · Camelot {code||'—'}</strong>
 <p className="reading-meta">Relative key: {key?`${key.relative} (${key.relativeCamelot})`:'—'} · Detected key confidence: <span className={`conf-chip conf-${result.level}`}>{result.level}</span>{result.alt&&` (alternative: ${result.alt})`}</p>
 {(result.level==='low'||result.level==='none')&&<p className="det-warning" role="status">No clear tonal match. Check the key by ear or leave it out.</p>}
 {!result.strong&&<p className="det-warning">Weak pulse. Check the BPM or enter your own.</p>}
 {result.bpm>0&&<div className="choices">{['Half','Original','Double'].map((label,i)=><button aria-pressed={Number(bpm)===+(result.bpm*2**(i-1)).toFixed(2)} key={label} onClick={()=>{setBpm(String(+(result.bpm*2**(i-1)).toFixed(2)));notify('')}}>{label}</button>)}</div>}
 {privacy}</div>
 <div className="oled-right"><AudioWaveform compact buffer={result.audioBuffer} file={result.file} bpm={Number(bpm)}/></div></div>
 <div className="reading-dock det-dock-grid">
 <Wheel code={code} select={value=>{setCode(value);notify('')}}/>
 <div className="reading-manual"><div className="det-controls">
 <div className="det-bpm-field"><label htmlFor="detector-bpm">BPM</label><BpmStepper id="detector-bpm" value={bpm} change={value=>{setBpm(value);notify('')}}/></div>
 <label>Key <select data-clarity-mask="true" value={code} onChange={e=>{setCode(e.target.value);notify('')}}><option value="">Omit key</option>{keys.map(k=><option key={k.camelot} value={k.camelot}>{k.key} · {k.camelot}</option>)}</select></label></div>
 <div className="reading-preview"><span className="reading-preview-label">Filename preview:</span><output data-clarity-mask="true" style={{overflowWrap:'anywhere'}}>{preview}</output>
 <PrimaryAction onClick={copy}>Copy filename</PrimaryAction><span role="status">{message}</span></div></div>
 <button className="btn-reset-loop" onClick={()=>pick()}>Choose another loop</button></div></div>:<div className="console-input">
 <div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files[0])}}>
 <Dropzone over={over} choose={file?'Change audio':t.choose} file={<input type="file" data-clarity-mask="true" data-tool-input="audio" aria-label={t.choose} accept=".wav,.mp3" onChange={e=>{pick(e.target.files?.[0]);e.target.value=''}}/>}>{!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong data-clarity-mask="true">{file?.name||t.drop}</strong></Dropzone></div>
 {error&&<p role="alert">{error}</p>}
 {file&&<PrimaryAction data-tool-action="run" onClick={()=>run()}>{t.run}</PrimaryAction>}
 {privacy}</div>}
 {!working&&!result&&<div className="det-idle-side"><div className="sample"><div className="sample-pills"><button className="sample-pad" data-shipsite-sample="" onClick={()=>run(true)}><span className="pad-led"/><strong>Try Funkorama</strong><small>16s</small></button></div><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">Kevin MacLeod, excerpt</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
 <div className="camelot-legend"><div><strong>A</strong>Minor keys · inner ring</div><div><strong>B</strong>Major keys · outer ring</div><div><strong>±1</strong>Neighboring keys for mixing</div></div></div>}
 </div></div></ToolFrame>{result&&<ProCard moment="result" variant="key_detector_result"/>}</div>
}

function Wheel({code,select}:{code:string;select:(value:string)=>void}){
 const number=parseInt(code),ring=code.slice(-1)
 return <svg className="camelot-wheel" viewBox="-120 -120 240 240" role="group" aria-label="Camelot key wheel">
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
  return <g key={value} data-code={value} role="button" aria-label={`${value} ${keys.find(k=>k.camelot===value)?.key}`} aria-pressed={active} tabIndex={0} cursor="pointer" onClick={()=>select(value)} onKeyDown={event=>{
   if(event.key===' '||event.key==='Enter'){event.preventDefault();select(value)}
  }}>
   <path d={arc} stroke="#050608" strokeWidth={2} fill={active?'#ff5a1f':related?'#fbbf24':'#262a35'}/>
   <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill={active||related?'#050608':'#f3f4f6'}>{value}</text>
  </g>
 }))}
 <text textAnchor="middle" dominantBaseline="central" fill="#ff8c5a" fontWeight={700}>{code||'Key'}</text>
 </svg>
}
