'use client'
import './analyzer-handoff.css'
import {testLoop} from '@/lib/batch'
import AudioWaveform,{type WaveformBuffer} from './AudioWaveform'
import ProCard from './ProCard'
import {count} from '@/lib/free-events'
import {
 CONFIRM_BATCH_HREF,
 CONFIRM_BATCH_LINK_TEXT,
 CONFIRM_BATCH_NOTE_TEXT,
 isEligibleForConfirmBatchHandoff,
} from '@/lib/confirm-batch-handoff'

import {useState,useRef,useEffect} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {tempo} from '@/lib/tempo'
import {loopWords as t} from '@/lib/ui-strings'
function PadCue(){
 return <svg className="pad-cue" aria-hidden="true" viewBox="0 0 24 24"><svg x="8" y="8" width="8" height="8" viewBox="0 0 8 8"><path fill="currentColor" d="M1 0L8 4 1 8Z"/></svg></svg>
}

import {readAudio,issue} from '@/lib/decode'
import {diagnoseDecodeFailure,type DecodeFailureDiagnosis} from '@/lib/decode-fallback'
import DecodeFallbackCard from './DecodeFallbackCard'
type NameTpl = 'suffix'|'prefix'|'hyphen'|'bracket'
const templates = [['suffix','_BPM'],['prefix','BPM_'],['hyphen','-bpm'],['bracket','[BPM]']] as const

function StudioStrip({n,tpl,select}:{n:number;tpl:NameTpl;select:(value:NameTpl)=>void}){
 const [flash,setFlash]=useState<{label:string;message:string}|null>(null)
 const timer=useRef<number|undefined>(undefined)
 const request=useRef(0)
 useEffect(()=>()=>{request.current++;window.clearTimeout(timer.current)},[])
 async function copyTiming(label:string,value:string){
  const id=++request.current
  let message='✓ Copied'
  try{await navigator.clipboard.writeText(value)}catch{message='Copy failed'}
  if(id!==request.current)return
  window.clearTimeout(timer.current)
  setFlash({label,message})
  timer.current=window.setTimeout(()=>setFlash(null),1300)
 }
 const timings=[
  ['1/4 Delay',(60000/n).toFixed(1)+' ms'],
  ['1/8D Delay',(45000/n).toFixed(1)+' ms'],
  ['Pre-Delay',(7500/n).toFixed(1)+' ms'],
  ['1/4 LFO',(n/60).toFixed(2)+' Hz']
 ]
 return <div className="daw-studio-strip" role="group" aria-label="DAW studio timing and filename template">
  <div className="daw-sync-group"><span className="daw-strip-tag">DAW SYNC</span>
   {timings.map(([label,value])=>{
    const feedback=flash?.label===label?flash.message:null
    return <button key={label} type="button" className={feedback==='✓ Copied'?'daw-pill is-copied':'daw-pill'} onClick={()=>copyTiming(label,value)}>{label} {feedback||value}</button>
   })}
  </div>
  <div className="daw-tpl-group"><span className="daw-strip-tag">TPL</span>
   {templates.map(([id,label])=><button type="button" key={id} className="daw-tpl-btn" aria-pressed={tpl===id} onClick={()=>select(id)}>{label}</button>)}
  </div>
  <div className="daw-hotkeys"><kbd>Space</kbd> Play · <kbd>M</kbd> Click · <kbd>[</kbd><kbd>]</kbd> Grid · <kbd>1–3</kbd> Scale</div>
 </div>
}

export function TimingComparison({beats}:{beats:16|64}) {
 const duration=beats/2
 return <div className="ss-scroll"><table>
  <caption>{beats} beats at 120 BPM</caption>
  <thead><tr><th scope="col">Beat count</th><th scope="col">Reading</th></tr></thead>
  <tbody>{[duration,duration+0.2].map(seconds=><tr key={seconds}>
   <td><a href="#beat-count" onClick={event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    document.getElementById('beat-count')?.dispatchEvent(new CustomEvent('try-count',{detail:{beats,seconds}}))
   }}>Try {beats} beats in {seconds} s</a></td>
   <td>{seconds===duration?120:beats===16?117.07:119.25} BPM</td>
  </tr>)}</tbody>
 </table></div>
}

export default function Analyzer({ choose }: { choose?: string } = {}){
 const chooseLabel=choose||t.choose
 const drawer=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{
  const node=drawer.current
  if(!node)return
  function load(event:Event){
   if(!node)return
   const pair=(event as CustomEvent<{beats:number,seconds:number}>).detail
   B(String(pair.beats))
   S(String(pair.seconds))
   node.open=true
   node.querySelector('input')?.focus({preventScroll:true})
   requestAnimationFrame(()=>node.scrollIntoView({block:'center'}))
  }
  node.addEventListener('try-count',load)
  return ()=>node.removeEventListener('try-count',load)
 },[])
 const [tpl,setTpl]=useState<NameTpl>('suffix')
 const [hoverPad,setHoverPad]=useState<{bpm:number;label:string}|null>(null)
 function previewPad(bpm:number,label:string){
  const enter=()=>setHoverPad({bpm,label}),leave=()=>setHoverPad(null)
  return {onPointerEnter:enter,onFocus:enter,onPointerLeave:leave,onBlur:leave}
 }
 const [file,setFile]=useState<File>(),[over,drag]=useState(false),[stage,set]=useState(0),[error,fail]=useState(''),[decodeFailure,setDecodeFailure]=useState<DecodeFailureDiagnosis|null>(null),[result,show]=useState<{audioBuffer:WaveformBuffer|null,file:File,isSample:boolean,bpm:number,strong:boolean}>(),[text,edit]=useState(''),[beats,B]=useState(''),[seconds,S]=useState('')
 const [reason,setReason]=useState('')
 const [sample,setSample]=useState(false)
 const [confirmed,confirm]=useState(false)
 const input=useRef<HTMLInputElement>(null),job=useRef(0)
 const copyBtnRef=useRef<HTMLButtonElement>(null)
 const downloadRef=useRef<HTMLAnchorElement>(null)
 const confirmActionsRef=useRef<HTMLDivElement>(null)
 const confirmViaKeyboard=useRef(false)
 const focusZoneRef=useRef<'download'|'handoff'|null>(null)
 const wasConfirmed=useRef(false)
 const wasHandoff=useRef(false)
 async function analyze(f=file,demo=sample){
 if(!f){input.current?.focus();return}
 setSample(demo);if(demo)count('demo_start','home_sample')
 const id=++job.current;setFile(f);show(undefined);confirm(false);edit('');B('');S('');fail('');setDecodeFailure(null);setReason('');set(1)
 try{
 await new Promise(r=>setTimeout(r,40))
 const data=await readAudio(f);if(id!==job.current)return
 set(2);await new Promise(r=>setTimeout(r,40));if(id!==job.current)return
 const reading=tempo(data);confirm(false);show({audioBuffer:data,file:f,isSample:demo,...reading});edit(reading.bpm?String(reading.bpm):'');set(3);if(demo)count('demo_complete','home_sample')
 }catch(err){if(id===job.current){const problem=issue(err);const diagnosis=diagnoseDecodeFailure(err,f);setReason(problem.code);setDecodeFailure(diagnosis);set(0);fail(problem.message);if(!demo)count('task_error','home_analyzer',diagnosis.telemetryProps)}}
 }
 function pick(files:FileList|null){if(files?.length===1)void analyze(files[0],false);else if(files?.length){job.current++;show(undefined);setFile(undefined);confirm(false);set(0);setReason('multiple_files');setDecodeFailure(null);fail(t.many)}}
 const working=stage===1||stage===2,n=Number(text),rate=Number(beats)/Number(seconds),base=result?.bpm||120
 const [url,setUrl]=useState(''),[copied,status]=useState('')
 const name=result?.file.name||'',dot=name.lastIndexOf('.')
 const stem=dot>=0?name.slice(0,dot).replace(/_\d+(?:\.\d+)?BPM$/i,''):name
 const ext=dot>=0?name.slice(dot):''
 const [before,token,after]={
  suffix:[stem,`_${n}BPM`,ext],
  prefix:['',`${n}BPM_`,stem+ext],
  hyphen:[stem,`-${n}bpm`,ext],
  bracket:['',`[${n}]`,' '+stem+ext]
 }[tpl]
 const filename=before+token+after
 const showBatchHandoff=isEligibleForConfirmBatchHandoff({
  confirmed,
  isSample:sample||Boolean(result?.isSample),
  hasResult:Boolean(result),
  working,
  hasError:Boolean(error),
  bpm:n,
  fileName:result?.file?.name,
  fileSizeBytes:result?.file?.size,
  durationSeconds:result?.audioBuffer?.duration,
 })
 useEffect(()=>{
  if(confirmed&&url&&confirmViaKeyboard.current){
   confirmViaKeyboard.current=false
   downloadRef.current?.focus({preventScroll:true})
  }else if(!confirmed){
   confirmViaKeyboard.current=false
  }
  if((wasConfirmed.current&&!confirmed)||(wasHandoff.current&&!showBatchHandoff)){
   if(focusZoneRef.current&&(document.activeElement===document.body||!document.activeElement)){
    const fallback=confirmActionsRef.current?.querySelector<HTMLElement>('.ss-primary')??copyBtnRef.current??input.current
    fallback?.focus({preventScroll:true})
   }
   focusZoneRef.current=null
  }
  wasConfirmed.current=confirmed
  wasHandoff.current=showBatchHandoff
 },[confirmed,showBatchHandoff,url])
 useEffect(()=>{
  status('')
  if(!confirmed||!result){setUrl('');return}
  const link=URL.createObjectURL(result.file);setUrl(link)
  return ()=>URL.revokeObjectURL(link)
 },[confirmed,result,filename])
 async function copy(){try{await navigator.clipboard.writeText(filename);status('Copied')}catch{status('Select the filename to copy manually.')}}
 const active=(name:string)=>sample&&file?.name===name
 return <div data-shipsite-manual-tasks="" data-clarity-mask="true" data-tool="loop-tempo" data-capability="loop-tempo" data-operation="analyze" data-state={working?"working":error?"error":result?"result":"idle"} data-error={error?reason:undefined}><ToolFrame label={t.run} state={sample?'idle':working?'working':error?'error':result?'result':'idle'} error={reason}>
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/><span className="hw-silk">CH 01 // LOCAL DSP</span>Local audio engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span><span className="spec-chip">M4A</span><span className="spec-chip hw-chip-zero">ZERO UPLOAD</span></div><span className="tool-bar-note">{t.local}</span></div>
 <div className={result?'tool-stage is-result':'tool-stage'}>
 {!result&&<IdleScreen preview={hoverPad}/>}
 <div className={result?"console-deck is-result":"console-deck"}><div className="console-input">
 <div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files)}}>
 <Dropzone over={over} choose={file?t.change:chooseLabel} file={<input data-clarity-mask="true" type="file" ref={input} accept=".wav,.mp3,.m4a,audio/mp4" aria-label={chooseLabel} name="audio" data-tool-input="audio" onChange={e=>{pick(e.target.files);e.target.value=''}}/>}>
 {!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong>{file?.name||t.drop}</strong></Dropzone></div>
 {decodeFailure?<DecodeFallbackCard diagnosis={decodeFailure} surface="analyzer" busy={working} onTrySample={()=>void analyze(testLoop(124,'House_124_Demo.wav'),true)} onChooseAnother={()=>input.current?.click()}/>:error&&<p role="alert">{error}</p>}
 {file&&stage!==3&&<PrimaryAction aria-disabled={!file||working} data-tool-action="run" onClick={()=>!working&&analyze()}>{working?stage===1?t.wait:t.count:t.run}</PrimaryAction>}
 {working&&<progress max={3} value={stage} aria-label={t.run}/>}
 </div>
 {result&&<div className="reading" data-tool-output="filename" aria-live="polite">
 <div className="reading-meter oled-screen oled-grid"><div className="oled-left"><strong className="figure">{result.bpm||'—'} {t.unit}</strong>
 <span className={`conf-chip conf-${!result.bpm?'none':result.strong?'high':'low'}`}>{!result.bpm?t.none:result.strong?t.high:t.low}</span>
 <div className="choices">{[.5,1,2].map((scale,i)=><div key={scale}><button id={`scale-${i}`} aria-labelledby={`scale-${i} tempo-${i}`} type="button" className="ss-secondary" data-half={i===0||undefined} aria-pressed={n===scale*base} onClick={()=>{confirm(false);edit(String(base*scale))}}>{[t.half,result.bpm?t.original:t.manualBase,t.double][i]}</button><span id={`tempo-${i}`}>{`${base*scale} ${t.unit}`}</span></div>)}</div>
 </div><div className="oled-right"><AudioWaveform compact active={!working} enableHotkeys onScaleShortcut={i=>{confirm(false);edit(String(base*[.5,1,2][i]))}} buffer={result.audioBuffer} file={result.file} bpm={n}/></div></div>
 <div className="reading-dock">
 <div className="reading-manual"><label htmlFor="analyzer-bpm">{t.manual}</label>
 <BpmStepper id="analyzer-bpm" value={text} change={value=>{confirm(false);edit(value)}}/></div>
 {n>0&&isFinite(n)?<div className="reading-preview">
 <span className="reading-preview-label">{confirmed?t.done:t.preview}</span>
 <output data-name>{before}<span className="preview-bpm">{token}</span>{after}</output>
 <div className="confirm-actions" ref={confirmActionsRef}>
 {confirmed&&<span className="confirm-badge">Confirmed</span>}
 <button ref={copyBtnRef} type="button" className="ss-secondary copy-btn" onClick={copy}>{copied||(confirmed?'Copy filename':'Copy')}</button>
 {confirmed?<a ref={downloadRef} className="ss-primary download-btn" href={url||undefined} download={filename} onFocus={()=>{focusZoneRef.current='download'}} onBlur={e=>{if(e.relatedTarget&&focusZoneRef.current==='download')focusZoneRef.current=null}}>Download</a>:<PrimaryAction onClick={e=>{confirmViaKeyboard.current=e.detail===0;confirm(true)}}>{t.confirm}</PrimaryAction>}
 </div>
 {showBatchHandoff&&<div className="confirm-batch-handoff" data-confirm-batch-handoff="">
 <a className="confirm-batch-link" href={CONFIRM_BATCH_HREF} onFocus={()=>{focusZoneRef.current='handoff'}} onBlur={e=>{if(e.relatedTarget&&focusZoneRef.current==='handoff')focusZoneRef.current=null}}>{CONFIRM_BATCH_LINK_TEXT}</a>
 <p className="confirm-batch-note">{CONFIRM_BATCH_NOTE_TEXT}</p>
 </div>}
 </div>:<p role="alert">{t.bad}</p>}
 </div></div>}
 {result&&n>0&&isFinite(n)&&<StudioStrip key={n} n={n} tpl={tpl} select={setTpl}/> }
 <div className="sample">
 <div className="sample-pills">
 <button className={active('House_124_Demo.wav')?'sample-pad is-active':'sample-pad'} aria-pressed={active('House_124_Demo.wav')} {...previewPad(124,'HOUSE · CH 01')} type="button" data-shipsite-sample="" disabled={working} onClick={()=>analyze(testLoop(124,'House_124_Demo.wav'),true)}><span className="pad-led"/><span className="pad-num">01</span><strong className="pad-title">124 BPM</strong><small className="pad-sub">House</small><PadCue/></button>{' '}
 <button className={active('Trap_140_Demo.wav')?'sample-pad is-active':'sample-pad'} aria-pressed={active('Trap_140_Demo.wav')} {...previewPad(140,'TRAP · CH 02')} type="button" data-shipsite-sample="" disabled={working} onClick={()=>analyze(testLoop(140,'Trap_140_Demo.wav'),true)}><span className="pad-led"/><span className="pad-num">02</span><strong className="pad-title">140 BPM</strong><small className="pad-sub">Trap</small><PadCue/></button>{' '}
 <button className={active('Funkorama.wav')?'sample-pad is-active':'sample-pad'} aria-pressed={active('Funkorama.wav')} {...previewPad(101,'FUNKORAMA · CH 03')} data-shipsite-example disabled={working} onClick={async()=>{const id=++job.current;setSample(true);confirm(false);set(1);try{const res=await fetch("/Funkorama.wav");if(!res.ok)throw Error();const blob=await res.blob();if(id===job.current)await analyze(new File([blob],"Funkorama.wav",{type:"audio/wav"}),true)}catch{if(id===job.current){set(0);fail(t.error)}}}}><span className="pad-led"/><span className="pad-num">03</span><strong className="pad-title">Funkorama</strong><small className="pad-sub">16s</small><PadCue/></button></div> <span data-shipsite-example-credit><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">{t.credit}</a> (<a href="https://creativecommons.org/licenses/by/4.0/">{t.license}</a>)</span></div>
 </div></div>
 <details ref={drawer} id="beat-count" data-clarity-mask="true" className="beat-drawer"><summary>{t.options}</summary><div className="beat-grid"><label>{t.beats}<input data-clarity-mask="true" name="beats" data-tool-input="beats" type="number" value={beats} onChange={e=>B(e.target.value)}/></label><label>{t.seconds}<input data-clarity-mask="true" name="seconds" step="any" data-tool-input="seconds" type="number" value={seconds} onChange={e=>S(e.target.value)}/></label></div>{Number.isSafeInteger(+beats)&&+beats>0&&+seconds>0&&Number.isFinite(rate*60)&&rate*60>=0.005&&<output data-clarity-mask="true" data-tool-output="tempo">{+(rate*60).toFixed(2)} {t.unit}, {+rate.toFixed(3)} {t.rate}</output>}</details>
</ToolFrame>{result && <ProCard moment="result"/>}</div>
}

export function IdleScreen({preview}:{preview?:{bpm:number;label:string}|null}={}){
 return <div className="oled-screen idle-screen" aria-hidden="true">
 <div className={preview?"idle-readout is-preview":"idle-readout"}><strong>{preview?`${preview.bpm}.0 BPM`:'--.- BPM'}</strong><div className="idle-status"><small>{preview?preview.label:'STANDBY'}</small></div></div>
 <AudioWaveform buffer={null} bpm={preview?.bpm||120} previewBpm={preview?.bpm||null} previewActive={!!preview}/></div>
}

export function BpmStepper({id,value,change}:{id:string,value:string,change:(value:string)=>void}){
 function adjust(direction:number,fine:boolean){change(String(Math.max(.1,+(Number(value)+direction*(fine?.1:1)).toFixed(3))))}
 return <div className="bpm-stepper">
 <button type="button" aria-label="Decrease BPM" title="Shift for 0.1 BPM" onClick={e=>adjust(-1,e.shiftKey)}>−</button>
 <input id={id} data-clarity-mask="true" {...(id==='analyzer-bpm'?{name:'bpm','data-tool-input':'bpm','data-bpm':true,'data-state':'ready'}:{min:0})} type="number" step="any" value={value} onChange={e=>change(e.target.value)}/>
 <button type="button" aria-label="Increase BPM" title="Shift for 0.1 BPM" onClick={e=>adjust(1,e.shiftKey)}>+</button></div>
}
