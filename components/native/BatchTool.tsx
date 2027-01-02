'use client'
import {useBilling,checkPayment} from '@/lib/billing'
import {BatchPro,CapacityMeter} from './ProOffer'
import {tempo} from '@/lib/tempo'
import {useEffect,useRef,useState} from 'react'
import {Pack} from './OwnerTesting'
import {PrintButton, TrackSheet} from './StudioSheet'
import ProCard from './ProCard'
import EmailReportCard from './EmailReportCard'
import {count} from '@/lib/free-events'
import {readAudio,issue,LoopLimitError} from '@/lib/decode'
import {diagnoseDecodeFailure,type DecodeFailureDiagnosis} from '@/lib/decode-fallback'
import DecodeFallbackCard from './DecodeFallbackCard'
import {download,preview,testLoop} from '@/lib/batch'
import {assessBatchAttempt,describeFreeLimitNotice,type BatchLimitAssessment} from '@/lib/batch-offer'
import {resolveBatchEntrySource,type ProAnchorMode,type ProEntrySource} from '@/lib/pro-funnel'
import {emitPricingMicroscope} from '@/lib/pricing-microscope'

type Row={id:string,duration?:number;peakDb?:number;peaks?:number[],demo:boolean, file:File, note:string, value:string, ready?:boolean, confirmed?:boolean, skipped?:boolean}
const patterns={suffix:'{name}_{bpm}BPM',prefix:'{bpm}BPM_{name}',hyphen:'{name}-{bpm}bpm',bracket:'[{bpm}] {name}'}
type Pattern=keyof typeof patterns
function formatted(file:File,bpm:number,used:Set<string>,pattern:Pattern){
 if(pattern==='suffix')return preview(file,bpm,used)
 const safe=preview(file,bpm,new Set<string>())
 const stem=safe.slice(0,-(`_${bpm}BPM`.length+4))
 const base=patterns[pattern].replace('{bpm}',String(bpm)).replace('{name}',()=>stem)
 for(let n=1;;n++){
  const name=base+(n===1?'':`_${n}`)+safe.slice(-4)
  const key=name.normalize('NFKC').toUpperCase().toLowerCase()
  if(!used.has(key)){used.add(key);return name}
 }
}
function peaksFromBuffer(buf:AudioBuffer){
 const peaks=Array<number>(36).fill(0)
 for(let c=0;c<buf.numberOfChannels;c++){
  const data=buf.getChannelData(c)
  for(let i=0;i<data.length;i++){
   const bin=Math.floor(i*36/data.length)
   peaks[bin]=Math.max(peaks[bin],Math.abs(data[i]))
  }
 }
 const rawPeak=Math.max(...peaks)
 return {duration:buf.duration,peakDb:rawPeak?+(20*Math.log10(rawPeak)).toFixed(1):-Infinity,peaks:peaks.map(v=>v/(rawPeak||1))}
}
function draw(svg:SVGSVGElement,ratio:number){
 const x=String(2+ratio*108)
 const line=svg.querySelector('line')!
 line.setAttribute('x1',x);line.setAttribute('x2',x)
 svg.setAttribute('aria-valuenow',String(Math.round(ratio*100)))
 svg.querySelectorAll('rect').forEach((el,i)=>el.setAttribute('fill',i<ratio*36?'#fbbf24':'#64748b'))
}
function valid(n:number){return n>=1 && n<=999 && Number.isFinite(n)}
export default function BatchTool(){
 const billing=useBilling()
 const pro=billing.grants.includes('pro')
 const limit=3
 const countedConfirmation=useRef(false)
 const picker=useRef<HTMLInputElement>(null)
 const [rows,setRows]=useState<Row[]>([])
 const [busy,setBusy]=useState(false)
 const [drawer,setDrawer]=useState(false)
 const [limitAttempt,setLimitAttempt]=useState<BatchLimitAssessment|null>(null)
 const [exported,setExported]=useState(false)
 const [decodeFailure,setDecodeFailure]=useState<DecodeFailureDiagnosis|null>(null)
 const [message,setMessage]=useState('')
 const nextRowIdRef=useRef(0)
 const audioCtxRef=useRef<AudioContext|null>(null)
 const bufferCacheRef=useRef(new Map<string,AudioBuffer>())
 const source=useRef<AudioBufferSourceNode|null>(null)
 const playTokenRef=useRef(0)
 const mounted=useRef(true)
 const [playing,setPlaying]=useState<string|null>(null)
 const [pattern,setPattern]=useState<Pattern>('suffix')
 const [copied,setCopied]=useState(false)
 const flash=useRef(0),copyToken=useRef(0),frame=useRef(0)
 const waves=useRef(new Map<string,SVGSVGElement>())
 const active=useRef<SVGSVGElement|null>(null)
 function stop(){
  cancelAnimationFrame(frame.current)
  if(active.current)draw(active.current,0)
  active.current=null
  ++playTokenRef.current
  source.current?.stop();source.current?.disconnect();source.current=null
  if(mounted.current)setPlaying(null)
 }
 function release(){
  suspend();bufferCacheRef.current.clear()
 }
 function suspend(){
  stop();copyToken.current++;window.clearTimeout(flash.current)
  if(mounted.current)setCopied(false)
  void audioCtxRef.current?.close().catch(()=>{});audioCtxRef.current=null
 }
 useEffect(()=>{
  mounted.current=true
  function hide(){if(document.hidden)suspend()}
  window.addEventListener('pagehide',suspend)
  document.addEventListener('visibilitychange',hide)
  return ()=>{mounted.current=false;release();window.removeEventListener('pagehide',suspend);document.removeEventListener('visibilitychange',hide)}
 },[])
 async function decodeAndCache(id:string,file:File){
  const cached=bufferCacheRef.current.get(id)
  if(cached)return cached
  const buffer=await readAudio(file,true)
  if(!mounted.current)throw Error()
  bufferCacheRef.current.set(id,buffer)
  return buffer
 }
 async function play(id:string,offset?:number){
  stop()
  const buffer=bufferCacheRef.current.get(id),svg=waves.current.get(id)
  if((offset===undefined&&playing===id)||!svg||!buffer||document.hidden)return
  const token=playTokenRef.current
  setPlaying(id)
  try{
   const ctx=audioCtxRef.current??=new AudioContext()
   await ctx.resume()
   if(token!==playTokenRef.current)return
   const node=ctx.createBufferSource()
   source.current=node;node.buffer=buffer;node.loop=true;node.connect(ctx.destination);const start=ctx.currentTime
   node.start(start,offset??0)
   active.current=svg
   function tick(){
    if(token!==playTokenRef.current)return
    draw(svg!,((ctx.currentTime-start+(offset??0))/buffer!.duration)%1)
    frame.current=requestAnimationFrame(tick)
   }
   tick()
  }catch{if(token===playTokenRef.current){stop();setMessage('Cannot play audio. Check browser permissions.')}}
 }
 function patch(id:string, changes:Partial<Row>){
  setRows(old=>old.map(r=>r.id===id?{...r,...changes}:r))
 }
 async function add(files:File[],demo=false,replace=false){
  if(!files.length||busy)return
  const existingFiles=replace?[]:rows.map(r=>r.file)
  const assessment=assessBatchAttempt(existingFiles,files,limit)
  const overLimit=!demo && assessment.overFreeLimit
  setDrawer(overLimit)
  setLimitAttempt(overLimit?assessment:null)
  if(overLimit)setProCollapsed(false)
  if(assessment.overFreeLimit){if(!demo)count('batch_limit','batch',{reason:'capacity'});setMessage('');return}
  if(replace)release()
  setBusy(true);setExported(false);setDecodeFailure(null)
  if(replace||!rows.length)countedConfirmation.current=false
  if(demo)count('demo_start','batch_sample')
  else {
   count('file_selected','batch')
   count('task_start','batch')
  }
  let reason='',usable=0,manual=false,limited=false
  let firstFailure:DecodeFailureDiagnosis|null=null
  const added=files.map(file=>({id:'row-' + ++nextRowIdRef.current,demo,file,note:'Waiting',value:''}))
  setRows(old=>replace?added:old.concat(added))
  for(const [i,{file,id}] of added.entries()){
   if(!mounted.current)return
   setMessage(`Checking file ${i+1} of ${files.length}…`)
   patch(id,{note:'Reading audio…'})
   try{
    const buf=await decodeAndCache(id,file)
    const {bpm,strong}=buf.getChannelData(0).some(x=>Math.abs(x)>.0001)?tempo(buf):{bpm:0,strong:false}
    const value=valid(bpm)?String(+bpm.toFixed(2)):''
    usable++
    if(!value)manual=true
    patch(id,{ready:true,...peaksFromBuffer(buf),value,note:value?`${strong?'Estimate':'Uncertain estimate'}: ${value} BPM`:'Silence or no clear beat. Enter a known BPM or skip.'})
    }catch(error){
    const failure=issue(error)
    const diagnosis=diagnoseDecodeFailure(error,file)
    if(!firstFailure)firstFailure=diagnosis
    if(error instanceof LoopLimitError)limited=true
    reason=!reason||reason===failure.code?failure.code:'mixed_errors'
    patch(id,{note:failure.message})
   }
  }
  if(firstFailure&&!demo)setDecodeFailure(firstFailure)
  if(limited&&!demo)count('batch_limit','batch',{reason:'file_limit'})
  if(usable){
   const state=usable<files.length?'partial':'complete'
   count(demo?'demo_complete':'task_complete',demo?'batch_sample':'batch',{state,operation:manual?'manual_needed':'estimated'})
  }else if(!demo){
   count('task_error','batch',firstFailure?firstFailure.telemetryProps:{reason:reason||'unreadable'})
  }
  setBusy(false);setMessage('')
 }
 function tryThreeTestLoops(){
  emitPricingMicroscope('sample_open',{sku:'pro',surface:'batch_sample',source:'direct_batch'},{path:'/batch/'})
  void add([testLoop(120,'Break.wav'),testLoop(120,'break.wav'),testLoop(140,'Loop.wav')],true,true)
 }
 const used=new Set<string>()
 const list=rows.map(r=>({...r,name:!r.skipped && valid(+r.value)?formatted(r.file,+r.value,used,pattern):''}))
 const entries=list.filter(r=>r.confirmed && r.name)
 const tracks=list.filter(r=>r.ready&&r.name&&!r.skipped)
 async function copyList(){
  const token=++copyToken.current
  try{
   await navigator.clipboard.writeText(tracks.map((r,i)=>`${i+1}. ${r.file.name} -> ${r.name} (${+r.value} BPM · ${(r.duration!*+r.value/240).toFixed(1)} bars · ${r.peakDb!.toFixed(1)} dBFS)`).join('\n'))
   if(token!==copyToken.current)return
   window.clearTimeout(flash.current);setCopied(true)
   flash.current=window.setTimeout(()=>setCopied(false),1600)
  }catch{if(token===copyToken.current)setMessage('Allow clipboard access to copy the tracklist.')}
 }
 async function save(){
  setBusy(true);setMessage('Preparing ZIP…')
  const example=entries.some(row=>row.demo)
  try{
   await download(entries,example)
   setExported(true)
   setMessage('ZIP ready. Check your browser downloads.')}
  catch{if(!example)count('export_error','batch',{format:'zip',reason:'download'});setMessage('Could not start the ZIP download. Check your download permissions and try again.')}
  finally{setBusy(false)}
 }
 const [over,setOver]=useState(false)
 const [proTarget,setProTarget]=useState(false)
 const [proAnchor,setProAnchor]=useState<{seq:number;mode:ProAnchorMode}>({seq:0,mode:'passive'})
 const [proCollapsed,setProCollapsed]=useState(false)
 const [entrySource,setEntrySource]=useState<ProEntrySource>('direct_batch')
 const dropRef=useRef<HTMLDivElement>(null)
 const chooseBtnRef=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  const initialHash=location.hash==='#pro'
  setEntrySource(resolveBatchEntrySource(location,document.referrer))
  if(initialHash){
   setProTarget(true)
   setProCollapsed(false)
   setProAnchor({seq:1,mode:'passive'})
  }
  const onHashChange=()=>{
   if(location.hash==='#pro'){
    setProTarget(true)
    setProCollapsed(false)
    setProAnchor(prev=>({seq:prev.seq+1,mode:'passive'}))
   }else{
    setProTarget(false)
   }
  }
  window.addEventListener('hashchange',onHashChange)
  return ()=>window.removeEventListener('hashchange',onHashChange)
 },[])
 function handleDismissFree(){
  setProCollapsed(true)
  setProTarget(false)
  if(location.hash==='#pro'){
   history.replaceState(history.state,'',location.pathname+location.search)
  }
  window.requestAnimationFrame(()=>{
   dropRef.current?.scrollIntoView({
    block:'nearest',
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',
   })
   const focusTarget=chooseBtnRef.current??dropRef.current?.querySelector<HTMLElement>('button:not(:disabled)')
   focusTarget?.focus({preventScroll:true})
  })
 }
 function handleExpandPro(){
  const explicit=billing.loaded&&!pro&&!billing.returning
  setProCollapsed(false)
  setProTarget(true)
  setProAnchor(prev=>({seq:prev.seq+1,mode:explicit?'explicit':'passive'}))
  if(location.hash!=='#pro'){
   history.replaceState(history.state,'',location.pathname+location.search+'#pro')
  }
 }
 const pending=rows.filter(r=>r.ready&&!r.skipped&&!r.confirmed&&valid(+r.value))
 function confirmAll(){
  if(!countedConfirmation.current&&pending.some(r=>!r.demo)){
   countedConfirmation.current=true
   count('batch_confirm','batch')
  }
  setRows(rows.map(r=>pending.some(row=>row.id===r.id)?{...r,confirmed:true}:r));setMessage('')
 }
 const paywallMoment=drawer?'limit':exported?'export':null
 if(pro && rows.length===0)return <Pack qa={false} paidAccess/>
 return <div data-clarity-mask="true" data-pro-target={proTarget?'true':undefined} className="ss-flow batch-shell"  onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOver(false)}} onDrop={e=>{setOver(false);e.preventDefault();void add(Array.from(e.dataTransfer.files))}}>
 <input data-clarity-mask="true" hidden multiple type="file" accept=".wav,.mp3,.m4a,audio/mp4" aria-label="Local audio files" ref={picker} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void add(files)}}/>
 <div ref={dropRef} className={`ss-drop batch-drop${over?' is-over':''}${rows.length?' is-compact':''}`}>
 {!rows.length&&<><div className="batch-drop-lead">Drop up to {limit} loops free</div><div className="batch-drop-spec">WAV, MP3, or M4A up to 8 MB and 30s each. Processed locally on this device.</div></>}
 <div className="ss-cluster batch-toolbar">
 {rows.length<limit&&<button ref={chooseBtnRef} type="button" className={rows.length||drawer?'ss-secondary':'ss-primary'} disabled={busy} onClick={()=>picker.current?.click()}>{rows.length?'Add files':'Choose files'}</button>}
 {!rows.length?<button type="button" data-shipsite-sample="" className="ss-secondary" disabled={busy} onClick={tryThreeTestLoops}>Try 3 test loops</button>:<>
 <div role="group" aria-label="Filename pattern" className="batch-patterns">
 {(Object.keys(patterns) as Pattern[]).map(key=><button type="button" className="batch-pat-btn" key={key} aria-pressed={pattern===key} disabled={busy} onClick={()=>{setPattern(key);setMessage('')}}>{patterns[key]}</button>)}
 </div>
 <button type="button" className="batch-btn batch-confirm-all" disabled={busy||!pending.length} onClick={confirmAll}>Confirm all ({pending.length})</button>
 <button type="button" className="batch-btn" disabled={busy} onClick={()=>{release();setRows([]);setDrawer(false);setLimitAttempt(null);setDecodeFailure(null);setExported(false);setMessage('')}}>Reset</button></>}
 </div>
 </div>
 {pro ? <strong role="status">Pro active · Reset to open the 50-loop workspace · <a href="/api/pay/account">Google account</a></strong> : billing.returning ? <div className="ss-flow">
  <strong role="status">{billing.slow?'Payment not confirmed yet':'Confirming your payment with Waffo…'}</strong>
  <p>Your Pro workspace opens automatically once confirmed. If you paid, do not buy again. Keep your receipt and stay in this browser.</p>
  <div className="ss-cluster">
   <button type="button" className="ss-secondary" onClick={()=>checkPayment()}>Check payment again</button>
   <a href="/contact/">Get help with a payment</a>
   {billing.slow&&<button type="button" className="batch-btn" onClick={()=>checkPayment(true)}>I left checkout without paying</button>}
  </div>
 </div> : null}
 {drawer&&limitAttempt&&<LaunchNotice assessment={limitAttempt} canUpgrade={billing.loaded&&billing.ready===true&&billing.products.includes('pro')&&!pro&&!billing.returning} onJumpToPro={handleExpandPro} close={()=>{setDrawer(false);setLimitAttempt(null);setMessage('');(chooseBtnRef.current??dropRef.current?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus()}}/>}
 {decodeFailure&&!busy&&<DecodeFallbackCard diagnosis={decodeFailure} surface="batch" busy={busy} onTrySample={tryThreeTestLoops} onChooseAnother={()=>picker.current?.click()}/>}
 {list.map(({id,peaks,duration=0,peakDb=-Infinity,demo,file,note,value,name,confirmed,skipped,ready},i)=>{
  const isPlaying=playing===id
  function edit(value:string){patch(id,{value,confirmed:false});setMessage('')}
  const status=skipped?'Skipped':confirmed?'Confirmed':ready?(name?'Review':'Enter BPM'):busy?'Checking':'Error'
  const state=skipped?'skipped':confirmed?'confirmed':(ready?!name:!busy)?'error':'idle'
  function step(direction:number){
   return <button type="button" className="batch-btn" disabled={busy||!name} aria-label={direction>0?'Increase BPM':'Decrease BPM'} title="Shift for 0.1 BPM" onClick={e=>edit(String(+Math.min(999,Math.max(1,+value+direction*(e.shiftKey ? 0.1 : 1))).toFixed(2)))}>{direction>0?'+':'−'}</button>
  }
  return <div className={`ss-flow batch-strip is-${state}`} role="group" aria-label={`File ${i+1}`} key={id}>
   <div className="batch-strip-head ss-cluster">
    <button type="button" className="batch-play-btn" aria-pressed={isPlaying} aria-label={`${isPlaying?'Stop':'Play'} ${file.name}`} disabled={!ready} onClick={()=>void play(id)}>
     <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" fill="currentColor">
      {isPlaying?<rect x="1.5" y="1.5" width="7" height="7" rx="1"/>:<polygon points="2,1 9,5 2,9"/>}
     </svg>
    </button>
    <svg className="batch-mini-wf is-interactive" width="112" height="26" viewBox="0 0 112 26" fill="#64748b"
     ref={el=>{if(el)waves.current.set(id,el);else waves.current.delete(id)}}
     role="slider" aria-label={`Seek ${file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} aria-disabled={!ready} tabIndex={ready?0:-1}
     onClick={e=>{if(ready){const box=e.currentTarget.getBoundingClientRect();void play(id,duration*Math.min(1,Math.max(0,(e.clientX-box.left)/box.width)))}}}
     onKeyDown={e=>{
      if(!ready)return
      if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)void play(id)}
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
       e.preventDefault()
       const pos=Number(e.currentTarget.getAttribute('aria-valuenow'))
       void play(id,duration*Math.max(0,Math.min(100,pos+(e.key==='ArrowLeft'?-10:10)))/100)
      }
     }}>
     {Array.from({length:36},(_,bin)=>{
      const height=Math.max(2,(peaks?.[bin]??0)*22)
      return <rect key={bin} x={2+bin*3} y={13-height/2} width="2" height={height} rx="0.75"/>
     })}
     <line className="batch-wf-needle" x1="2" x2="2" y1="0" y2="26" opacity={isPlaying?1:0}/>
    </svg>
    {ready&&<span className="batch-badges">
     <span className={`batch-badge${peakDb>=-0.3?' is-hot':''}`}>Peak {peakDb.toFixed(1)} dBFS</span>
     <span className="batch-badge">{valid(+value)?(duration*+value/240).toFixed(1):'--'} bars</span>
    </span>}
    <span><i className="batch-led" aria-hidden="true"/>{status}</span>
    <strong className="batch-file">{i+1}. {file.name}</strong>
    <span className="batch-note">{note}</span>
    {name&&<strong className="batch-out">→ {name.split(/([_-]?\d+(?:\.\d+)?BPM|\[\d+(?:\.\d+)?\]\s*)/i).map((part,k)=>k%2?<span className="batch-out-bpm" key={k}>{part}</span>:part)}</strong>}
   </div>
   <div className="ss-cluster batch-actions">
   {ready&&!skipped&&<>
   <div className="batch-stepper ss-cluster">{step(-1)}<label>BPM <input data-clarity-mask="true" type="text" aria-label={`BPM for ${file.name}`} size={6} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} disabled={busy} onChange={e=>{const next=e.target.value.replace(',','.');if(/^\d{0,3}(\.\d{0,2})?$/.test(next))edit(next)}}/></label>{step(1)}</div>
   {[0.5,2].map(f=><button type="button" key={f} aria-label={f===2?'Double BPM':'Half BPM'} className="batch-btn" disabled={busy||!name||!valid(+value*f)} onClick={()=>edit(String(+(+value*f).toFixed(2)))}>{f===2?'2×':'½×'}</button>)}
   {name?<button type="button" className={confirmed?'batch-btn is-confirmed':'batch-btn'} aria-pressed={!!confirmed} disabled={busy} onClick={()=>{if(!confirmed&&!demo&&!countedConfirmation.current){
      countedConfirmation.current=true
      count('batch_confirm','batch')
     }
     patch(id,{confirmed:!confirmed});setMessage('')}}>{confirmed?'Confirmed ✓':'Confirm BPM'}</button>:<span>Enter 1–999 BPM</span>}
   </>}
   {ready&&<button type="button" className="batch-btn" disabled={busy} onClick={()=>{patch(id,{skipped:!skipped,confirmed:false});setMessage('')}}>{skipped?'Restore':'Skip'}</button>}
   <button type="button" className="batch-btn" disabled={busy} onClick={()=>{if(isPlaying)stop();bufferCacheRef.current.delete(id);const remaining=rows.filter(r=>r.id!==id);setRows(remaining);if(!remaining.some(r=>!r.ready))setDecodeFailure(null);setExported(false);setDrawer(false);setLimitAttempt(null);setMessage('')}}>Remove</button>
   </div>
  </div>
 })}
 {!!rows.length&&<div className="ss-cluster">
 <button type="button" className={entries.length?'ss-primary':'ss-secondary'} disabled={busy||!entries.length} onClick={save}>Download ZIP{entries.length?` (${entries.length})`:''}</button>
 <button type="button" className="ss-secondary batch-copy-list" disabled={busy||!tracks.length} onClick={copyList}>{copied?'✓ Tracklist copied':'Copy Tracklist'}</button>
 <PrintButton disabled={busy||!tracks.length}/>
 <span role="status">{message|| (entries.length?'Only confirmed files are included.':'Confirm each BPM you want to include.')}</span>
 </div>}
 {!rows.length&&!drawer&&<RenameExample/>}
 {!pro && !billing.returning && <BatchPro
   billing={billing}
   demo={rows.some(row=>row.demo)}
   limitAttempt={drawer?limitAttempt:null}
   exported={exported}
   proTarget={proTarget}
   anchorSeq={proAnchor.seq}
   anchorMode={proAnchor.mode}
   collapsed={proCollapsed}
   entrySource={entrySource}
   onDismissFree={handleDismissFree}
   onExpandPro={handleExpandPro}
 />}
 {!pro && !billing.ready && !billing.returning && paywallMoment && <ProCard key={paywallMoment} moment={paywallMoment}/>}
 <EmailReportCard sourcePath="/batch/" pattern={pattern} tracks={tracks.map(r=>({
   original:r.file.name,filename:r.name,bpm:+r.value,confirmed:!!r.confirmed
 }))}/>
 <TrackSheet busy={busy} omitted={rows.length-tracks.length} tracks={tracks.map(r=>({
   original:r.file.name,filename:r.name,bpm:+r.value,confirmed:!!r.confirmed,demo:r.demo
 }))}/>
 </div>
}

function RenameExample(){
 const arrow=<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 7h9M8.5 3.5L12 7l-3.5 3.5"/></svg>
 return <figure className="bp-rename-preview">
  <figcaption className="bp-rename-head"><strong>Collision-safe rename preview</strong><span>Same stem, two takes kept separate</span></figcaption>
  <div className="bp-rename-rows">
   <span className="bp-rename-col">Original file</span><span className="bp-rename-col" aria-hidden="true"/><span className="bp-rename-col">Renamed inside ZIP</span>
   <code>Break.wav</code><span className="bp-rename-arrow" aria-hidden="true">{arrow}</span><code>Break<span className="bp-tok-bpm">_120BPM</span>.wav</code>
   <code>break.wav</code><span className="bp-rename-arrow" aria-hidden="true">{arrow}</span><code>break<span className="bp-tok-bpm">_120BPM</span><span className="bp-tok-safe">_2</span>.wav</code>
  </div>
 </figure>
}

function LaunchNotice({assessment,canUpgrade,onJumpToPro,close}:{assessment:BatchLimitAssessment,canUpgrade:boolean,onJumpToPro:()=>void,close:()=>void}){
 const hasRows=assessment.existingCount>0
 const proRightBelow=canUpgrade&&!hasRows
 const notice=describeFreeLimitNotice(assessment,canUpgrade)
 return <aside className={`bp-limit${proRightBelow?' is-inline':''}`} aria-label="Batch limits" role="status">
  <div className="bp-limit-head">
   <strong>{notice.heading}</strong>
   <p>{notice.body}</p>
  </div>
  {!canUpgrade&&<CapacityMeter compact/>}
  <div className="bp-limit-actions">
   {canUpgrade&&hasRows&&<button type="button" className="ss-secondary bp-limit-jump" onClick={onJumpToPro}>Jump to Pro ($4.99 once)</button>}
   {!canUpgrade&&<a className="ss-secondary bp-limit-jump" href="/pricing/">Compare Free vs Pro</a>}
   <button type="button" className="ss-secondary bp-limit-dismiss" onClick={close}>{notice.dismissLabel}</button>
  </div>
 </aside>
}
