'use client'
import {useBilling,checkout} from '@/lib/billing'
import {tempo} from '@/lib/tempo'
import {useEffect,useRef,useState} from 'react'
import {Pack} from './OwnerTesting'
import ProCard from './ProCard'
import {count} from '@/lib/free-events'
import {LoopLimitError,download,preview,testLoop} from '@/lib/batch'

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
  if (!/\.(mp3|wav)$/i.test(file.name)) throw Error('Choose a WAV or MP3 file.')
  if (file.size > 8000000) throw new LoopLimitError('Over 8 MB. Choose a smaller file.')
  if (!file.size) throw Error('Empty file. Choose another recording.')
  const bytes = await file.arrayBuffer()
  const header = new Uint8Array(bytes,0,Math.min(12,bytes.byteLength))
  const tag = String.fromCharCode(...header)
  if (/\.wav$/i.test(file.name) ? !(tag.startsWith('RIFF') && tag.endsWith('WAVE')) : !(tag.startsWith('ID3') || (header[0]===255 && (header[1]&230)===226))) throw Error('Invalid audio header. Check the file format.')
  if(!mounted.current)throw Error()
  const context = audioCtxRef.current ??= new AudioContext()
  const buffer = await context.decodeAudioData(bytes)
  if (!buffer.length || !Number.isFinite(buffer.duration)) throw Error('No readable audio.')
  if (buffer.duration > 30) throw new LoopLimitError('Over 30 seconds. Trim the loop first.')
  if(context!==audioCtxRef.current)throw Error()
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
 async function add(files:File[],demo=false){
  if(!files.length||busy)return
  setDrawer(!demo && files.length>=4)
  if(files.length+rows.length>limit){if(!demo)count('batch_limit','batch',{reason:'capacity'});setMessage(`Choose up to ${limit} files in total. Remove a row or reset to make room.`);return}
  setBusy(true)
  if(!rows.length)countedConfirmation.current=false
  if(demo)count('demo_start','batch_sample')
  else {
   count('file_selected','batch')
   count('task_start','batch')
  }
  let usable=0,manual=false,limited=false
  const added=files.map(file=>({id:'row-' + ++nextRowIdRef.current,demo,file,note:'Waiting',value:''}))
  setRows(old=>old.concat(added))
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
   }catch(error){if(error instanceof LoopLimitError)limited=true;patch(id,{note:error instanceof Error && !(error instanceof DOMException)?error.message:'Cannot decode this file. Try another WAV or MP3.'})}
  }
  if(limited&&!demo)count('batch_limit','batch',{reason:'file_limit'})
  if(usable){
   const state=usable<files.length?'partial':'complete'
   count(demo?'demo_complete':'task_complete',demo?'batch_sample':'batch',{state,operation:manual?'manual_needed':'estimated'})
  }else if(!demo)count('task_error','batch',{reason:limited?'file_limit':'unreadable'})
  setBusy(false);setMessage('')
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
   setMessage('ZIP ready. Check your browser downloads.')}
  catch{if(!example)count('export_error','batch',{format:'zip',reason:'download'});setMessage('Could not start the ZIP download. Check your download permissions and try again.')}
  finally{setBusy(false)}
 }
 const [over,setOver]=useState(false)
 const pending=rows.filter(r=>r.ready&&!r.skipped&&!r.confirmed&&valid(+r.value))
 function confirmAll(){
  if(!countedConfirmation.current&&pending.some(r=>!r.demo)){
   countedConfirmation.current=true
   count('batch_confirm','batch')
  }
  setRows(rows.map(r=>pending.some(row=>row.id===r.id)?{...r,confirmed:true}:r));setMessage('')
 }
 const paywallMoment=rows.length===limit?'limit':entries.length?'export':null
 if(pro && rows.length===0)return <Pack qa={false} paidAccess/>
 return <div data-clarity-mask="true" className="ss-flow batch-shell"  onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOver(false)}} onDrop={e=>{setOver(false);e.preventDefault();void add(Array.from(e.dataTransfer.files))}}>
 <input data-clarity-mask="true" hidden multiple type="file" accept=".wav,.mp3" aria-label="Local audio files" ref={picker} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void add(files)}}/>
 <div className={`ss-drop batch-drop${over?' is-over':''}${rows.length?' is-compact':''}`}>
 {!rows.length&&<div>Drop up to {limit} WAV or MP3 loops here</div>}
 <div className="ss-cluster batch-toolbar">
 {rows.length<limit&&<button type="button" className={rows.length?'ss-secondary':'ss-primary'} disabled={busy} onClick={()=>picker.current?.click()}>{rows.length?'Add files':'Choose files'}</button>}
 {!rows.length?<button type="button" data-shipsite-sample="" className="ss-secondary" disabled={busy} onClick={()=>add([testLoop(124,'Break_124.wav'),testLoop(124,'break_124.wav'),testLoop(140,'Loop_140.wav')],true)}>Try 3 test loops</button>:<>
 <div role="group" aria-label="Filename pattern" className="batch-patterns">
 {(Object.keys(patterns) as Pattern[]).map(key=><button type="button" className="batch-pat-btn" key={key} aria-pressed={pattern===key} disabled={busy} onClick={()=>{setPattern(key);setMessage('')}}>{patterns[key]}</button>)}
 </div>
 <button type="button" className="batch-btn batch-confirm-all" disabled={busy||!pending.length} onClick={confirmAll}>Confirm all ({pending.length})</button>
 <button type="button" className="batch-btn" disabled={busy} onClick={()=>{release();setRows([]);setDrawer(false);setMessage('')}}>Reset</button></>}
 </div>
 </div>
 {pro ? <strong role="status">Pro active · Reset to open the 50-loop workspace</strong> : billing.products.includes('pro') ? <button type="button" className="ss-primary" onClick={()=>void checkout('pro')}>Unlock 50 loops per batch · $4.99 once via Waffo</button> : null}
 {drawer&&!billing.ready&&<LaunchNotice close={()=>{setDrawer(false);picker.current?.parentElement?.querySelector("button")?.focus()}}/>}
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
   <button type="button" className="batch-btn" disabled={busy} onClick={()=>{if(isPlaying)stop();bufferCacheRef.current.delete(id);setRows(old=>old.filter(r=>r.id!==id));setMessage('')}}>Remove</button>
   </div>
  </div>
 })}
 <div className="ss-cluster">
 <button type="button" className={entries.length?'ss-primary':'ss-secondary'} disabled={busy||!entries.length} onClick={save}>Download ZIP{entries.length?` (${entries.length})`:''}</button>
 {!!rows.length&&<button type="button" className="ss-secondary batch-copy-list" disabled={busy||!tracks.length} onClick={copyList}>{copied?'✓ Tracklist copied':'Copy Tracklist'}</button>}
 <span role="status">{message|| (entries.length?'Only confirmed files are included.':'Confirm each BPM you want to include.')}</span>
 </div>{!pro && !billing.ready && paywallMoment && <ProCard key={paywallMoment} moment={paywallMoment}/>}</div>
}

function LaunchNotice({close}:{close:()=>void}){
 const [state,status]=useState<'idle'|'pending'|'error'|'sent'>('idle')
 const pending=state==='pending'
 return <aside className="ss-flow batch-row" aria-label="Batch limits and launch notification" data-clarity-mask="true">
  <div className="ss-cluster"><strong>Free · 3 loops per batch</strong><button type="button" className="ss-secondary" onClick={close}>Dismiss</button></div>
  <p>Choose up to 3 files at a time for free. Planned Pro · $4.99 once · Coming soon: up to 50 loops per batch.</p>
  {state!=='sent'&&<form className="ss-flow" data-clarity-mask="true" onSubmit={async e=>{
    e.preventDefault()
    if(pending)return
    const email=String(new FormData(e.currentTarget).get('email')).trim()
    status('pending')
    try{
     const response=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,subject:'Pro launch',message:'Please email me when LoopBatch Pro launches.'}),signal:AbortSignal.timeout(15000)})
     status(response.status===201&&(await response.json())?.ok===true?'sent':'error')
    }catch{status('error')}
   }}>
   <p>Optional: send your email and a launch alert request to the site owner. No audio or filenames are sent.</p>
   <div className="ss-cluster"><label>Email <input type="email" required pattern=".+@.+\..+" maxLength={254} name="email" readOnly={pending} data-clarity-mask="true"/></label>
   <button className="ss-secondary" disabled={pending} type="submit">{pending?'Sending…':state==='error'?'Retry':'Notify me at launch'}</button></div>
  </form>}
  <div role="status" data-clarity-mask="true">{state==='sent'?'Launch notification request received.':state==='error'?'Could not confirm your request. Check your email address and try again.':pending?'Sending request…':''}</div>
 </aside>
}
