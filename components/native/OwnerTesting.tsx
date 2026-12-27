'use client'
import {useEffect,useRef,useState} from 'react'
import {readPlan} from '@/lib/billing'
import {decode} from '@/lib/decode'
import {tempo} from '@/lib/tempo'
import {detectKey,keys} from '@/lib/key'
import {startZip} from '@/lib/batch'
import {archive,checkPack,names,valid,type Take} from '@/lib/pro-pack'

type Session={paid:boolean,pending:boolean,expires:number,resume?:{token:string,state:string},canCancel?:boolean}
type Callback={token:string,state:string,result:string}
const host='loopbatch-preview.qq1411919280.workers.dev'
const proofKey='lb-session-recovery'
const callbackKey='lb-return'
async function post(action:string,data:object={}){
 const res=await fetch('/api/preview/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Loopbatch':'owner'},cache:'no-store',redirect:'error',credentials:'same-origin',referrerPolicy:'origin',body:JSON.stringify(data)})
 const body=await res.json()
 if(!res.ok)throw Error(body.error)
 return body
}
export default function OwnerTesting(){
 const [visible,show]=useState(false),[session,set]=useState<Session|null>(null)
 const [message,say]=useState(''),[busy,wait]=useState(false),[qa,demo]=useState(false)
 const callback=useRef<Callback|null>(null),started=useRef(false)
 function lock(){set(null);demo(false)}
 function clearReturn(){callback.current=null;sessionStorage.removeItem(callbackKey)}
 async function run(action:string,code?:string){
  wait(true);say('Checking owner session…')
  try{
   if(action==='create'){
    const {link}=await post(action)
    const url=new URL(link)
    if(url.origin!=='https://www.sandbox.paypal.com'||url.username||url.password)throw Error()
    say('Opening PayPal Sandbox…');window.top!.location.href=url.href;return
   }
   const status=await post(action,{code,proof:action==='unlock'?sessionStorage.getItem(proofKey):undefined})
   if(status.proof)sessionStorage.setItem(proofKey,status.proof)
   set(status);say('')
   if(!callback.current&&status.resume&&action==='status'&&session?.pending)callback.current={...status.resume,result:'return'}
   if(callback.current){
    const cancel=callback.current.result==='cancel'
    say(cancel?'Cancelling…':'Checking approval with PayPal Sandbox…')
    const next=await post(cancel?'cancel':'capture',callback.current)
    clearReturn();set(cancel?{...status,pending:false,resume:undefined,canCancel:false}:next)
    say(cancel?'Cancelled. No Pro access granted.':'Sandbox capture verified.')
   }
  }catch(err){
   const reason=err instanceof Error?err.message:''
   if(['invalid_code','locked','unavailable'].includes(reason))lock()
   if(reason==='order_mismatch')clearReturn()
   say(reason==='locked'?(callback.current?'Unlock again in this tab to check your return.':''):reason==='invalid_code'?'Incorrect owner code.':reason==='slow_down'?'Too many attempts. Wait ten minutes.':reason==='order_mismatch'?'Order does not match or was already handled. Refresh status.':reason==='not_approved'?'Not approved. Check again after approval.':'Could not verify this request. Refresh status or try again later.')
  }finally{wait(false)}
 }
 useEffect(()=>{
  if(started.current||process.env.NEXT_PUBLIC_BUILD_ENV!=='preview'||location.origin!=='https://'+host||location.pathname!=='/batch/')return
  started.current=true;show(true)
  const q=new URLSearchParams(location.search)
  try{
   if(q.has('result')){
    const result=q.get('result')||''
    history.replaceState(history.state,'','/batch/')
    if(!['return','cancel'].includes(result)||['token','state','result'].some(k=>q.getAll(k).length!==1)){say('Invalid return.');return}
    sessionStorage.setItem(callbackKey,JSON.stringify({result,token:q.get('token'),state:q.get('state')}))
   }
   callback.current=JSON.parse(sessionStorage.getItem(callbackKey)||'null')
   void run('status')
  }catch{say('Enable cookies and tab storage for owner testing.')}
  function restore(e:PageTransitionEvent){if(e.persisted)location.reload()}
  window.addEventListener('pageshow',restore)
  return ()=>window.removeEventListener('pageshow',restore)
 },[])
 useEffect(()=>{if(session){const id=setTimeout(()=>{lock();say('Session expired.')},Math.max(0,session.expires-Date.now()));return ()=>clearTimeout(id)}},[session])
 return !visible?null:<div className="ss-flow">
 {!session?<details><summary>Owner testing</summary>
 <form className="ss-cluster" method="post" onSubmit={e=>{e.preventDefault();const field=e.currentTarget.querySelector('input')!;void run('unlock',field.value);field.value=''}}>
 <label>Owner code <input data-clarity-mask="true" required type="password" autoComplete="off" maxLength={240}/></label><button disabled={busy} className="ss-secondary">Unlock</button>
 </form></details>:<>
 <h2>LoopBatch Pro · PayPal Sandbox</h2>
 <p>Test only · No real money. {session.paid?'Verified · Pro active for this session.':session.pending?'Pending · Not verified.':'Free · No verified payment.'} Session ends at {new Date(session.expires).toLocaleTimeString()}.</p>
 <div className="ss-cluster">
 {!session.paid&&!session.pending&&<button className="ss-secondary" disabled={busy} onClick={()=>run('create')}>Test checkout · USD 4.99 once</button>}
 <button className="ss-secondary" disabled={busy} onClick={()=>run('status')}>{session.pending?'Verify pending approval & capture':'Refresh status'}</button>
 {session.canCancel&&session.resume&&<button className="ss-secondary" disabled={busy} onClick={()=>{callback.current={...session.resume!,result:'cancel'};void run('status')}}>Cancel pending order</button>}
 </div>
 {!session.paid&&<><h3>Separate QA demo · No payment</h3><p>Test the export without changing payment status.</p>
 {!qa&&<button className="ss-secondary" disabled={busy} onClick={async()=>{try{await post('export',{qa:true});demo(true)}catch{lock();say('Unlock again to test export.')}}}>Start QA demo</button>}</>}
 {(qa||session.paid)&&<Pack key={String(session.paid)} qa={!session.paid}/>}
 </>}
 <span role="status">{message}</span></div>
}

// Four four-second cuts of the site's PCM excerpt; reuse the cuts for the limit test.
async function samples(count:number){
 const response=await fetch('/Funkorama.wav')
 if(!response.ok)throw Error()
 const bytes=await response.arrayBuffer(),length=44100*4
 return Array.from({length:count},(_,i)=>{
  const start=182+i%4*length,header=new DataView(bytes.slice(0,182))
  header.setUint32(4,length+174,true);header.setUint32(178,length,true)
  return new File([header,bytes.slice(start,start+length)],`Funk ${i%4+1}.wav`,{type:'audio/wav'})
 })
}
const tagged='{name}_{bpm}BPM_{camelot}_{key}'
async function analyze(file:File):Promise<Take>{
  const bytes = await file.arrayBuffer()
  const header = new Uint8Array(bytes,0,Math.min(12,bytes.byteLength))
  const tag = String.fromCharCode(...header)
  if (/\.wav$/i.test(file.name) ? !(tag.startsWith('RIFF') && tag.endsWith('WAVE')) : !(tag.startsWith('ID3') || (header[0]===255 && (header[1]&230)===226))) throw Error('Invalid audio header. Check the file format.')
  const buf=await decode(bytes,/\.wav$/i.test(file.name)).catch(e=>{
   if(/chunk|module|wasm|webassembly|fetch|loading script/i.test(String(e)))throw Error('Audio decoder could not load. Check your connection and retry.')
   throw Error('Unreadable audio.')
  })
  const samples=buf.getChannelData(0)
  if(!samples.length||!Number.isFinite(buf.duration))throw Error('No readable audio.')
  if(buf.duration>30)throw Error('Over 30 seconds. Trim the loop first.')
  if(!samples.some(x=>Math.abs(x)>0.0001))return {file,ready:true,bpm:'',key:'',camelot:'',note:'Silence · enter tempo'}
  const {bpm,strong}=tempo(buf),d=detectKey(buf)
  let note=!bpm?'Enter tempo':strong?'Estimate':'Uncertain · check tempo'
  if(d.level==='low'||d.level==='none')note+=' · Key uncertain: check or omit'
  return {file,ready:true,bpm:bpm?String(+bpm.toFixed(2)):'',key:d.shortKey,camelot:d.camelot,note}
}
export function Pack({qa,paidAccess=false}:{qa:boolean,paidAccess?:boolean}){
 const [rows,update]=useState<Take[]>([]),[pattern,edit]=useState(tagged)
 const [confirmed,confirm]=useState(false),[busy,wait]=useState(false),[message,say]=useState('')
 const picker=useRef<HTMLInputElement>(null)
 function change(next:Take[]){update(next);confirm(false);say('')}
 async function load(input:File[]|number){
  wait(true);say('Preparing loops…')
  try{
   const files=typeof input==='number'?await samples(input):input
   try{checkPack(files)}catch(e){say((e as Error).message);return}
   const next:Take[]=files.map(file=>({file,note:'Waiting',bpm:'',ready:false}))
   change(next.slice())
   for(const [i,item] of next.entries()){
    say(`Checking ${i+1} of ${files.length}…`)
    try{
     next[i]=await analyze(item.file)
    }catch(e){next[i]={...item,note:e instanceof Error&&!(e instanceof DOMException)?e.message:'Unreadable audio'}}
    update(next.slice())
   }
   say('Review tempos and keys, then confirm the set.')
  }catch{say('Could not load the sample loops. Check your connection and retry.')}
  finally{wait(false)}
 }
 async function retry(i:number){
  wait(true);say('Checking loop…')
  try{
   const result=await analyze(rows[i].file)
   change(rows.map((r,j)=>j===i?result:r))
  }catch(e){say(e instanceof Error?e.message:'Unreadable audio.')}
  finally{wait(false)}
 }
 async function save(){
  wait(true);say('Packing originals and mapping…')
  try{
   const zip=await archive(rows,pattern)
   try{
    if(paidAccess){
     if(!(await readPlan()).grants.includes('pro'))throw Error('Pro required')
    }else await post('export',{qa})
   }catch{say('Could not verify export access. Check your connection and access, then try again.');return}
   await startZip(zip,'batch_pro')
   say('ZIP ready. Check downloads.')
  }catch{say('Could not start the ZIP download. Check your download permissions and try again.')}
  finally{wait(false)}
 }
 const paths=names(rows,pattern)
 return <div data-clarity-mask="true" className="ss-flow"><h3>{qa?'QA':'Verified Pro'} · Local export</h3>
 <p>Replace the set with up to 50 WAV or MP3 loops · 30 seconds and 8 MB each · 64 MB total. Audio stays here.</p>
 <input data-clarity-mask="true" hidden ref={picker} type="file" multiple accept=".wav,.mp3" aria-label="Pro files" onChange={e=>{const list=Array.from(e.target.files||[]);e.target.value='';if(list.length)void load(list)}}/>
 <div className="ss-cluster"><button disabled={busy} className="ss-secondary" onClick={()=>picker.current?.click()}>Choose Pro files</button>
 {[4,50,51].map(n=><button key={n} className="ss-secondary" disabled={busy} onClick={()=>load(n)}>{n===51?'Test rejection · 51':`Generate ${n} loops`}</button>)}</div>
 <small>Cuts from <a href="https://incompetech.com/music/royalty-free/mp3-royaltyfree/Funkorama.mp3">“Funkorama” by Kevin MacLeod</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Limit tests repeat the four cuts.</small>
 <div className="ss-cluster">
 <button className="ss-secondary" disabled={busy} onClick={()=>{edit(tagged);change(rows)}}>BPM+Camelot+Key</button>
 <button className="ss-secondary" disabled={busy} onClick={()=>{edit('{index}_{name}_{bpm}BPM');change(rows)}}>BPM only</button>
 </div>
 <label>Template · {'{name} {bpm} {camelot} {key} {index}'} <input data-clarity-mask="true" value={pattern} disabled={busy} maxLength={120} onChange={e=>{edit(e.target.value);change(rows)}}/></label>
 <span role="status">{message}</span>
 {!!rows.length&&<><div className="ss-scroll"><table><thead><tr><th>Original</th><th>Tempo</th><th>Key / Camelot</th><th>Export</th><th>Set</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td data-clarity-mask="true">{r.file.name}</td><td data-clarity-mask="true">{r.note} {r.ready&&<label>BPM <input data-clarity-mask="true" size={6} maxLength={8} inputMode="decimal" disabled={busy} value={r.bpm} onChange={e=>change(rows.map((v,j)=>j===i?{...v,bpm:e.target.value.replace(',','.')}:v))}/>{!valid(r)&&' Enter a positive BPM (up to 9999.999).'}</label>}</td>
 <td data-clarity-mask="true">{r.ready?<select data-clarity-mask="true" disabled={busy} aria-label={`Key / Camelot ${i+1}`} value={r.camelot||''} onChange={e=>{
  const k=keys.find(k=>k.camelot===e.target.value)
  change(rows.map((v,j)=>i===j?{...v,key:k?.shortKey||'',camelot:k?.camelot||''}:v))
 }}><option value="">Omit key</option>{keys.map(k=><option key={k.camelot} value={k.camelot}>{k.key} · {k.camelot}</option>)}</select>:
 <button className="ss-secondary" disabled={busy} onClick={()=>retry(i)}>Retry</button>}</td>
 <td data-clarity-mask="true">{valid(r)?paths[i]:'—'}</td><td data-clarity-mask="true"><button className="ss-secondary" disabled={busy} onClick={()=>change(rows.filter((_,j)=>j!==i))}>Remove</button></td></tr>)}</tbody></table></div>
 <label><input data-clarity-mask="true" type="checkbox" disabled={busy||!rows.every(valid)} checked={confirmed} onChange={e=>confirm(e.target.checked)}/> Confirm all {rows.length} tempos, keys and filenames</label>
 <button className="ss-primary" disabled={busy||!confirmed} onClick={save}>Download ZIP with CSV</button></>}
 </div>
}
