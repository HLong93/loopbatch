'use client'
import {testLoop} from '@/lib/batch'
import ProCard from './ProCard'
import {count} from '@/lib/free-events'
import {decode} from "@/lib/decode"
import {useState,useRef} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {tempo} from '@/lib/tempo'
import {loopWords as t} from '@/lib/ui-strings'
export default function Analyzer(){
 const [file,setFile]=useState<File>(),[over,drag]=useState(false),[stage,set]=useState(0),[error,fail]=useState(''),[result,show]=useState<{file:File,bpm:number,strong:boolean}>(),[text,edit]=useState(''),[beats,B]=useState(''),[seconds,S]=useState('')
 const [sample,setSample]=useState(false)
 const [confirmed,confirm]=useState(false)
 const input=useRef<HTMLInputElement>(null),job=useRef(0)
 async function analyze(f=file,demo=sample){
 if(!f){input.current?.focus();return}
 setSample(demo);if(demo)count('demo_start','home_sample')
 const id=++job.current;setFile(f);fail('');set(1)
 try{
 await new Promise(r=>setTimeout(r,40));if(!/\.(wav|mp3)$/i.test(f.name))throw Error()
 const bytes=await f.arrayBuffer()
 const header=new TextDecoder().decode(bytes.slice(0,44))
 const empty=header.startsWith('RIFF')&&header.slice(8,12)==='WAVE'&&header.slice(36,40)==='data'&&new DataView(bytes).getUint32(40,true)===0
 const data=empty?null:await decode(bytes,header.startsWith("RIFF"));if(id!==job.current)return
 set(2);await new Promise(r=>setTimeout(r,40));if(id!==job.current)return
 const reading=data?tempo(data):{bpm:0,strong:false};confirm(false);show({file:f,...reading});edit(String(reading.bpm||120));set(3);if(demo)count('demo_complete','home_sample')
 }catch{if(id===job.current){set(0);fail(t.error)}}
 }
 function pick(files:FileList|null){if(files?.length===1)void analyze(files[0],false);else if(files?.length)fail(t.many)}
 const working=stage===1||stage===2,n=Number(text),rate=Number(beats)/Number(seconds),base=result?.bpm||120
 return <div data-shipsite-manual-tasks="" data-clarity-mask="true" data-tool="loop-tempo" data-capability="loop-tempo" data-operation="analyze" data-state={working?"working":error?"error":result?"result":"idle"} data-error={error?"decode":undefined}><ToolFrame label={t.run} state={sample?'idle':working?'working':error?'error':result?'result':'idle'} error="decode">
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/>Local audio engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span></div><span className="tool-bar-note">{t.local}</span></div>
 <div className={result?'tool-stage is-result':'tool-stage'}>
 {!result&&<IdleScreen/>}
 <div className="console-deck"><div className="console-input">
 <div onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files)}}>
 <Dropzone over={over} choose={file?t.change:t.choose} file={<input data-clarity-mask="true" type="file" ref={input} accept=".wav,.mp3" aria-label={t.choose} name="audio" data-tool-input="audio" onChange={e=>{pick(e.target.files);e.target.value=''}}/>}>
 {!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong>{file?.name||t.drop}</strong></Dropzone></div>
 {error&&<p role="alert">{error}</p>}
 {file&&stage!==3&&<PrimaryAction aria-disabled={!file||working} data-tool-action="run" onClick={()=>!working&&analyze()}>{working?stage===1?t.wait:t.count:t.run}</PrimaryAction>}
 {working&&<progress max={3} value={stage} aria-label={t.run}/>}
 </div>
 {result&&<div className="reading" data-tool-output="filename" aria-live="polite">
 <div className="reading-meter oled-screen"><strong className="figure">{result.bpm||''} {result.bpm?t.unit:''}</strong><p className="reading-meta">{result.bpm?result.strong?t.high:t.low:t.none}</p>
 <div className="choices">{[.5,1,2].map((scale,i)=><div key={scale}><button id={`scale-${i}`} aria-labelledby={`scale-${i} tempo-${i}`} type="button" className="ss-secondary" data-half={i===0||undefined} aria-pressed={n===scale*base} onClick={()=>{confirm(false);edit(String(base*scale))}}>{[t.half,result.bpm?t.original:t.manualBase,t.double][i]}</button><span id={`tempo-${i}`}>{`${base*scale} ${t.unit}`}</span></div>)}</div>
 </div>
 <div className="reading-dock"><label className="reading-manual">{t.manual}<input data-clarity-mask="true" name="bpm" data-tool-input="bpm" data-bpm data-state="ready" type="number" step="any" value={text} onChange={e=>{confirm(false);edit(e.target.value)}}/></label>
 {n>0&&isFinite(n)?<div className="reading-preview"><span className="reading-preview-label">{confirmed?t.done:t.preview}</span><output data-name>{result.file.name.replace(/(\.[^.]+)$/,`_${n}BPM$1`)}</output>{!confirmed&&<PrimaryAction onClick={()=>confirm(true)}>{t.confirm}</PrimaryAction>}</div>:<p role="alert">{t.bad}</p>}
 </div></div>}
 <div className="sample">
 <div className="sample-pills">
 <button className="sample-pad" type="button" data-shipsite-sample="" disabled={working} onClick={()=>analyze(testLoop(124,'House_124_Demo.wav'),true)}><span className="pad-led"/><span>01</span><strong>124 BPM</strong><small>House</small></button>{' '}
 <button className="sample-pad" type="button" data-shipsite-sample="" disabled={working} onClick={()=>analyze(testLoop(140,'Trap_140_Demo.wav'),true)}><span className="pad-led"/><span>02</span><strong>140 BPM</strong><small>Trap</small></button>{' '}
 <button className="sample-pad" data-shipsite-example disabled={working} onClick={async()=>{const id=++job.current;setSample(true);set(1);try{const res=await fetch("/Funkorama.wav");if(!res.ok)throw Error();const blob=await res.blob();if(id===job.current)await analyze(new File([blob],"Funkorama.wav",{type:"audio/wav"}),true)}catch{if(id===job.current){set(0);fail(t.error)}}}}><span className="pad-led"/><span>03</span><strong>Funkorama</strong><small>16s</small></button></div> <span data-shipsite-example-credit><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">{t.credit}</a> (<a href="https://creativecommons.org/licenses/by/4.0/">{t.license}</a>)</span></div>
 </div></div>
 <details className="beat-drawer"><summary>{t.options}</summary><div className="beat-grid"><label>{t.beats}<input data-clarity-mask="true" name="beats" data-tool-input="beats" type="number" value={beats} onChange={e=>B(e.target.value)}/></label><label>{t.seconds}<input data-clarity-mask="true" name="seconds" data-tool-input="seconds" type="number" value={seconds} onChange={e=>S(e.target.value)}/></label></div>{+beats>0&&+seconds>0&&<output data-tool-output="tempo">{+(rate*60).toFixed(2)} {t.unit}, {+rate.toFixed(3)} {t.rate}</output>}</details>
</ToolFrame>{result && <ProCard moment="result"/>}</div>
}

export function IdleScreen(){
 return <div className="oled-screen idle-screen" aria-hidden="true"><strong>--.- BPM</strong>
 <svg className="oled-wave" viewBox="0 0 216 56" fill="#fbbf24">
 {[6,13,8,20,34,17,27,44,52,30,14,22,10,6,12,20,9,14,24,42,30,18,38,50,32,14,7,12,28,34,16,22,10,14,8,4].map((h,i)=><rect key={i} x={i*6} y={28-h/2} width="3" height={h} rx="1.5" fill={i>23?'#ff5a1f':undefined}/>)}
 </svg></div>
}
