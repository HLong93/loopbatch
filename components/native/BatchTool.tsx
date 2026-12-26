'use client'
import {useRef,useState} from 'react'
import ProCard from './ProCard'
import {count} from '@/lib/free-events'
import {LoopLimitError,download,inspect,preview,testLoop} from '@/lib/batch'

type Row={demo:boolean, file:File, note:string, value:string, ready?:boolean, confirmed?:boolean, skipped?:boolean}
function valid(n:number){return n>=1 && n<=999 && Number.isFinite(n)}
export default function BatchTool(){
 const countedConfirmation=useRef(false)
 const picker=useRef<HTMLInputElement>(null)
 const [rows,setRows]=useState<Row[]>([])
 const [busy,setBusy]=useState(false)
 const [drawer,setDrawer]=useState(false)
 const [message,setMessage]=useState('')
 function patch(file:File, changes:Partial<Row>){
  setRows(old=>old.map(r=>r.file===file?{...r,...changes}:r))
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
  setRows(old=>old.concat(files.map(file=>({demo,file,note:'Waiting',value:''}))))
  for(const [i,file] of files.entries()){
   setMessage(`Checking file ${i+1} of ${files.length}…`)
   patch(file,{note:'Reading audio…'})
   try{
    const {bpm,strong}=await inspect(file)
    const value=valid(bpm)?String(+bpm.toFixed(2)):''
    usable++
    if(!value)manual=true
    patch(file,{ready:true,value,note:value?`${strong?'Estimate':'Uncertain estimate'}: ${value} BPM`:'Silence or no clear beat. Enter a known BPM or skip.'})
   }catch(error){if(error instanceof LoopLimitError)limited=true;patch(file,{note:error instanceof Error && !(error instanceof DOMException)?error.message:'Cannot decode this file. Try another WAV or MP3.'})}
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
  setRows(rows.map(r=>pending.includes(r)?{...r,confirmed:true}:r));setMessage('')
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
 <button type="button" className="batch-btn" disabled={busy} onClick={()=>{setRows([]);setDrawer(false);setMessage('')}}>Reset</button></>}
 </div>
 </div>
 {drawer&&<LaunchNotice close={()=>{setDrawer(false);picker.current?.parentElement?.querySelector("button")?.focus()}}/>}
 {list.map(({file,note,value,name,confirmed,skipped,ready},i)=>{
  function edit(value:string){patch(file,{value,confirmed:false});setMessage('')}
  const status=skipped?'Skipped':confirmed?'Confirmed':ready?(name?'Review':'Enter BPM'):busy?'Checking':'Error'
  const state=skipped?'skipped':confirmed?'confirmed':(ready?!name:!busy)?'error':'idle'
  function step(direction:number){
   return <button type="button" className="batch-btn" disabled={busy||!name} aria-label={direction>0?'Increase BPM':'Decrease BPM'} title="Shift for 0.1 BPM" onClick={e=>edit(String(+Math.min(999,Math.max(1,+value+direction*(e.shiftKey ? 0.1 : 1))).toFixed(2)))}>{direction>0?'+':'−'}</button>
  }
  return <div className={`ss-flow batch-strip is-${state}`} role="group" aria-label={`File ${i+1}`} key={i}>
   <div className="batch-strip-head ss-cluster">
    <span><i className="batch-led" aria-hidden="true"/>{status}</span>
    <strong className="batch-file">{i+1}. {file.name}</strong>
    <span className="batch-note">{note}</span>
    {name&&<strong className="batch-out">→ {name.split(/([_-]\d+(?:\.\d+)?BPM)/i).map((part,k)=>k%2?<span className="batch-out-bpm" key={k}>{part}</span>:part)}</strong>}
   </div>
   <div className="ss-cluster batch-actions">
   {ready&&!skipped&&<>
   <div className="batch-stepper ss-cluster">{step(-1)}<label>BPM <input data-clarity-mask="true" type="text" size={6} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} disabled={busy} onChange={e=>{const next=e.target.value.replace(',','.');if(/^\d{0,3}(\.\d{0,2})?$/.test(next))edit(next)}}/></label>{step(1)}</div>
   {[0.5,2].map(f=><button type="button" key={f} aria-label={f===2?'Double BPM':'Half BPM'} className="batch-btn" disabled={busy||!name||!valid(+value*f)} onClick={()=>edit(String(+(+value*f).toFixed(2)))}>{f===2?'×2':'÷2'}</button>)}
   {name?<button type="button" className="batch-btn" aria-pressed={!!confirmed} disabled={busy} onClick={()=>{if(!confirmed&&!rows.find(row=>row.file===file)?.demo&&!countedConfirmation.current){
      countedConfirmation.current=true
      count('batch_confirm','batch')
     }
     patch(file,{confirmed:!confirmed});setMessage('')}}>{confirmed?'Confirmed ✓':'Confirm BPM'}</button>:<span>Enter 1–999 BPM</span>}
   </>}
   {ready&&<button type="button" className="batch-btn" disabled={busy} onClick={()=>{patch(file,{skipped:!skipped,confirmed:false});setMessage('')}}>{skipped?'Restore':'Skip'}</button>}
   <button type="button" className="batch-btn" disabled={busy} onClick={()=>{setRows(rows.filter(r=>r.file!==file));setMessage('')}}>Remove</button>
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
