'use client'
import {tempo} from '@/lib/tempo'
import {useEffect,useRef,useState} from 'react'
import ProCard from './ProCard'
import {count} from '@/lib/free-events'
import {LoopLimitError,download,preview,testLoop} from '@/lib/batch'

type Row={id:string,peaks?:number[],demo:boolean, file:File, note:string, value:string, ready?:boolean, confirmed?:boolean, skipped?:boolean}
function peaksFromBuffer(buf:AudioBuffer){
 const bins=Array<number>(28).fill(0)
 for(let channel=0;channel<buf.numberOfChannels;channel++){
  const samples=buf.getChannelData(channel)
  for(let i=0;i<samples.length;i++){
   const bin=Math.floor(i*28/samples.length)
   bins[bin]=Math.max(bins[bin],Math.abs(samples[i]))
  }
 }
 const max=Math.max(...bins)||1
 return bins.map(x=>x/max)
}
function valid(n:number){return n>=1 && n<=999 && Number.isFinite(n)}
export default function BatchTool(){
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
 function stop(){
  ++playTokenRef.current
  source.current?.stop();source.current?.disconnect();source.current=null
  if(mounted.current)setPlaying(null)
 }
 function release(){
  stop();bufferCacheRef.current.clear()
  void audioCtxRef.current?.close().catch(()=>{});audioCtxRef.current=null
 }
 useEffect(()=>{
  mounted.current=true
  function hide(){if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hide)
  return ()=>{mounted.current=false;release();document.removeEventListener('visibilitychange',hide)}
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
 async function play(id:string){
  stop()
  const ctx=audioCtxRef.current,buffer=bufferCacheRef.current.get(id)
  if(playing===id||!ctx||!buffer)return
  const token=playTokenRef.current
  setPlaying(id)
  try{
   await ctx.resume()
   if(token!==playTokenRef.current)return
   const node=ctx.createBufferSource()
   source.current=node;node.buffer=buffer;node.loop=true;node.connect(ctx.destination);node.start()
  }catch{if(token===playTokenRef.current){stop();setMessage('Cannot play audio. Check browser permissions.')}}
 }
 function patch(id:string, changes:Partial<Row>){
  setRows(old=>old.map(r=>r.id===id?{...r,...changes}:r))
 }
 async function add(files:File[],demo=false){
  if(!files.length||busy)return
  setDrawer(!demo && files.length>=4)
  if(files.length+rows.length>3){if(!demo)count('batch_limit','batch',{reason:'capacity'});setMessage('Choose up to 3 files in total. Remove a row or reset to make room.');return}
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
    patch(id,{ready:true,peaks:peaksFromBuffer(buf),value,note:value?`${strong?'Estimate':'Uncertain estimate'}: ${value} BPM`:'Silence or no clear beat. Enter a known BPM or skip.'})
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
 const list=rows.map(r=>({...r,name:!r.skipped && valid(+r.value)?preview(r.file,+r.value,used):''}))
 const entries=list.filter(r=>r.confirmed && r.name)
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
 const paywallMoment=rows.length===3?'limit':entries.length?'export':null
 return <div data-clarity-mask="true" className="ss-flow batch-shell" onDragOver={e=>{e.preventDefault();setOver(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOver(false)}} onDrop={e=>{setOver(false);e.preventDefault();void add(Array.from(e.dataTransfer.files))}}>
 <input data-clarity-mask="true" hidden multiple type="file" accept=".wav,.mp3" aria-label="Local audio files" ref={picker} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void add(files)}}/>
 <div className={`ss-drop batch-drop${over?' is-over':''}${rows.length?' is-compact':''}`}>
 {!rows.length&&<div>Drop up to 3 WAV or MP3 loops here</div>}
 <div className="ss-cluster batch-toolbar">
 {rows.length<3&&<button type="button" className={rows.length?'ss-secondary':'ss-primary'} disabled={busy} onClick={()=>picker.current?.click()}>{rows.length?'Add files':'Choose files'}</button>}
 {!rows.length?<button type="button" data-shipsite-sample="" className="ss-secondary" disabled={busy} onClick={()=>add([testLoop(124,'Break_124.wav'),testLoop(124,'break_124.wav'),testLoop(140,'Loop_140.wav')],true)}>Try 3 test loops</button>:<>
 <button type="button" className="batch-btn batch-confirm-all" disabled={busy||!pending.length} onClick={confirmAll}>Confirm all ({pending.length})</button>
 <button type="button" className="batch-btn" disabled={busy} onClick={()=>{release();setRows([]);setDrawer(false);setMessage('')}}>Reset</button></>}
 </div>
 </div>
 {drawer&&<LaunchNotice close={()=>{setDrawer(false);picker.current?.parentElement?.querySelector("button")?.focus()}}/>}
 {list.map(({id,peaks,demo,file,note,value,name,confirmed,skipped,ready},i)=>{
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
    <svg className="batch-mini-wf" aria-hidden="true" width="88" height="24" viewBox="0 0 88 24" fill={!peaks?'#2a2f3d':isPlaying?'#fbbf24':'#64748b'}>
     {Array.from({length:28},(_,bin)=>{
      const height=Math.max(2,(peaks?.[bin]??0)*22)
      return <rect key={bin} x={2.5+bin*3} y={12-height/2} width="2" height={height} rx="0.75"/>
     })}
    </svg>
    <span><i className="batch-led" aria-hidden="true"/>{status}</span>
    <strong className="batch-file">{i+1}. {file.name}</strong>
    <span className="batch-note">{note}</span>
    {name&&<strong className="batch-out">→ {name.split(/([_-]\d+(?:\.\d+)?BPM)/i).map((part,k)=>k%2?<span className="batch-out-bpm" key={k}>{part}</span>:part)}</strong>}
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
 <span role="status">{message|| (entries.length?'Only confirmed files are included.':'Confirm each BPM you want to include.')}</span>
 </div>{paywallMoment && <ProCard key={paywallMoment} moment={paywallMoment}/>}</div>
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
