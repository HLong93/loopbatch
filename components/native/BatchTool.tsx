'use client'
import {useRef,useState} from 'react'
import {download,inspect,preview,testLoop} from '@/lib/batch'

type Row={file:File, note:string, value:string, ready?:boolean, confirmed?:boolean, skipped?:boolean}
function valid(n:number){return n>=1 && n<=999 && Number.isFinite(n)}
export default function BatchTool(){
 const picker=useRef<HTMLInputElement>(null)
 const [rows,setRows]=useState<Row[]>([])
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 function patch(file:File, changes:Partial<Row>){
  setRows(old=>old.map(r=>r.file===file?{...r,...changes}:r))
 }
 async function add(files:File[]){
  if(!files.length||busy)return
  if(files.length+rows.length>3){setMessage('Choose up to 3 files in total. Remove a row or reset to make room.');return}
  setBusy(true)
  setRows(old=>old.concat(files.map(file=>({file,note:'Waiting',value:''}))))
  for(const [i,file] of files.entries()){
   setMessage(`Checking file ${i+1} of ${files.length}…`)
   patch(file,{note:'Reading audio…'})
   try{
    const {bpm,strong}=await inspect(file)
    const value=valid(bpm)?String(+bpm.toFixed(2)):''
    patch(file,{ready:true,value,note:value?`${strong?'Estimate':'Uncertain estimate'}: ${value} BPM`:'Silence or no clear beat. Enter a known BPM or skip.'})
   }catch(error){patch(file,{note:error instanceof Error && !(error instanceof DOMException)?error.message:'Cannot decode this file. Try another WAV or MP3.'})}
  }
  setBusy(false);setMessage('')
 }
 const used=new Set<string>()
 const list=rows.map(r=>({...r,name:!r.skipped && valid(+r.value)?preview(r.file,+r.value,used):''}))
 const entries=list.filter(r=>r.confirmed && r.name)
 async function save(){
  setBusy(true);setMessage('Preparing ZIP…')
  try{await download(entries);setMessage('ZIP ready. Check your browser downloads.')}
  catch{setMessage('Could not create the ZIP. Try fewer files or select them again.')}
  finally{setBusy(false)}
 }
 return <div className="ss-flow">
 <input hidden multiple type="file" accept=".wav,.mp3" aria-label="Local audio files" ref={picker} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';void add(files)}}/>
 <div className="ss-cluster">
 {rows.length<3&&<button className={rows.length?'ss-secondary':'ss-primary'} disabled={busy} onClick={()=>picker.current?.click()}>{rows.length?'Add files':'Choose files'}</button>}
 {!rows.length?<button className="ss-secondary" disabled={busy} onClick={()=>add([testLoop(120,'Break.wav'),testLoop(120,'break.wav'),testLoop(100,'Shuffle.wav')])}>Try 3 test loops</button>:<button className="ss-secondary" disabled={busy} onClick={()=>{setRows([]);setMessage('')}}>Reset</button>}
 </div>
 {list.map(({file,note,value,name,confirmed,skipped,ready},i)=>{
  function edit(value:string){patch(file,{value,confirmed:false});setMessage('')}
  return <div className="ss-flow" role="group" aria-label={`File ${i+1}: ${file.name}`} key={i}>
   <div><strong>{i+1}. {file.name}</strong> · {skipped?'Skipped':note}{name&&<> → <strong>{name}</strong></>}</div>
   <div className="ss-cluster">
   {ready&&!skipped&&<>
   <label>BPM <input type="text" size={6} inputMode="decimal" autoComplete="off" spellCheck={false} value={value} disabled={busy} onChange={e=>{const next=e.target.value.replace(',','.');if(/^\d{0,3}(\.\d{0,2})?$/.test(next))edit(next)}}/></label>
   {[0.5,2].map(f=><button key={f} className="ss-secondary" disabled={busy||!name||!valid(+value*f)} onClick={()=>edit(String(+(+value*f).toFixed(2)))}>{f===2?'Double':'Half'}</button>)}
   {name?<button className="ss-secondary" aria-pressed={!!confirmed} disabled={busy} onClick={()=>{patch(file,{confirmed:!confirmed});setMessage('')}}>{confirmed?'Confirmed ✓':'Confirm BPM'}</button>:<span>Enter 1–999 BPM</span>}
   </>}
   {ready&&<button className="ss-secondary" disabled={busy} onClick={()=>{patch(file,{skipped:!skipped,confirmed:false});setMessage('')}}>{skipped?'Restore':'Skip'}</button>}
   <button className="ss-secondary" disabled={busy} onClick={()=>{setRows(rows.filter(r=>r.file!==file));setMessage('')}}>Remove</button>
   </div>
  </div>
 })}
 <div className="ss-cluster">
 <button className={entries.length?'ss-primary':'ss-secondary'} disabled={busy||!entries.length} onClick={save}>Download ZIP{entries.length?` (${entries.length})`:''}</button>
 <span role="status">{message|| (entries.length?'Only confirmed files are included.':'Confirm each BPM you want to include.')}</span>
 </div></div>
}
