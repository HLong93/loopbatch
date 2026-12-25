'use client'
import {IdleScreen} from './Analyzer'
import {useState} from 'react'
import {ToolFrame,Dropzone,PrimaryAction} from '../Layout'
import {decode} from '@/lib/decode'
import {tempo} from '@/lib/tempo'
import {detectKey,keys,formatTaggedName} from '@/lib/key'
import {count} from '@/lib/free-events'
import {keyBpmWords as t} from '@/lib/ui-strings'
import ProCard from './ProCard'

const pause=()=>new Promise(resolve=>setTimeout(resolve,30))
type Result=ReturnType<typeof detectKey>&ReturnType<typeof tempo>&{name:string}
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
   show({...beat,...detected,name:audio.name})
   count(demo?'demo_complete':'task_complete',source)
  }catch{fail(t.error)}finally{step(-1)}
 }
 async function copy(){try{await navigator.clipboard.writeText(preview);notify('Filename copied.')}catch{notify('Select the filename above and copy it manually.')}}
 return <div data-capability="bpm-key-detector" data-operation="analyze" data-state={state} data-shipsite-manual-tasks="" data-clarity-mask="true">
 <ToolFrame label={t.run} state={state} error="decode">
 <div className="tool-bar"><div className="tool-bar-specs"><span className="tool-dot"/>Local BPM & key engine<span className="spec-chip">WAV</span><span className="spec-chip">MP3</span></div><span className="tool-bar-note">Audio stays on your device — nothing is uploaded or sent to a server.</span></div>
 {!result&&!working&&<IdleScreen/>}
 <div className={result?"console-deck is-result":"console-deck"}>
 {working?<div role="status"><strong>{t.stages[stage]}</strong> <progress max={3} value={stage+1} aria-label={t.stages[stage]}/></div>:result?<div className="reading" data-clarity-mask="true" data-tool-output="analysis">
 <div className="reading-meter oled-screen"><strong className="figure" data-clarity-mask="true">{bpm||'—'} BPM · {key?.key||'Key unknown'} · Camelot {code||'—'}</strong>
 <p className="reading-meta">Relative key: {key?`${key.relative} (${key.relativeCamelot})`:'—'} · Detected key confidence: {result.level}{result.alt&&` (alternative: ${result.alt})`}</p>
 {(result.level==='low'||result.level==='none')&&<p role="status">No clear tonal match. Check the key by ear or leave it out.</p>}
 {!result.strong&&<p>Weak pulse. Check the BPM or enter your own.</p>}
 {result.bpm>0&&<div className="choices">{['Half','Original','Double'].map((label,i)=><button aria-pressed={Number(bpm)===+(result.bpm*2**(i-1)).toFixed(2)} key={label} onClick={()=>{setBpm(String(+(result.bpm*2**(i-1)).toFixed(2)));notify('')}}>{label}</button>)}</div>}
 </div>
 <div className="reading-dock"> <div className="reading-manual"><label>BPM <input data-clarity-mask="true" type="number" min="0" step="any" value={bpm} onChange={e=>{setBpm(e.target.value);notify('')}}/></label>
 <label>Key <select data-clarity-mask="true" value={code} onChange={e=>{setCode(e.target.value);notify('')}}><option value="">Omit key</option>{keys.map(k=><option key={k.camelot} value={k.camelot}>{k.key} · {k.camelot}</option>)}</select></label></div>
 <div className="reading-preview"><span className="reading-preview-label">Filename preview:</span><output data-clarity-mask="true" style={{overflowWrap:'anywhere'}}>{preview}</output>
 <PrimaryAction onClick={copy}>Copy filename</PrimaryAction><span role="status">{message}</span></div></div>
 <button onClick={()=>pick()}>Choose another loop</button></div>:<>
 <div className="tool-stage" onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{e.preventDefault();drag(false);pick(e.dataTransfer.files[0])}}>
 <Dropzone over={over} choose={file?'Change audio':t.choose} file={<input type="file" data-clarity-mask="true" data-tool-input="audio" aria-label={t.choose} accept=".wav,.mp3" onChange={e=>{pick(e.target.files?.[0]);e.target.value=''}}/>}>{!file&&<span className="drop-icon"><svg width="26" height="26" viewBox="0 0 76 76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M30 65H12V8H45L62 25V52M44 8V26H62M25 42L36 31L47 42M36 32V55M36 65H51M56 65H70"/></svg></span>}<strong data-clarity-mask="true">{file?.name||t.drop}</strong></Dropzone></div>
 {error&&<p role="alert">{error}</p>}
 {file&&<PrimaryAction data-tool-action="run" onClick={()=>run()}>{t.run}</PrimaryAction>}
 </>}
 {!working&&!result&&<div className="sample"><div className="sample-pills"><button className="sample-pad" data-shipsite-sample="" onClick={()=>run(true)}><span className="pad-led"/><strong>Try Funkorama</strong><small>16s</small></button></div><a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">Kevin MacLeod, excerpt</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>}
 </div></ToolFrame>{result&&<ProCard moment="result" variant="key_detector_result"/>}</div>
}
