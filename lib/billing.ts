'use client'
import {useEffect,useState} from 'react'

type Receipt='pending'|'confirmed'|'unknown'|'expired'|'refunded'
type Plan={account?:{label:string}|null,products:string[],grants:string[],credits:number,ready:boolean,mode:string,receiptStatus?:Receipt}
type View=Plan & {loaded:boolean,returning:boolean,slow:boolean}
const empty:View={products:[],grants:[],credits:0,ready:false,mode:'setup',loaded:false,returning:false,slow:false}
const receiptKey='loopbatch.waffo.ref.v1'
const isReturn=()=>new URLSearchParams(location.search).get('waffo')==='return'
const validRef=(ref:unknown):ref is string=>typeof ref==='string' && /^[a-f0-9-]{36}$/.test(ref)

function readRef(){
  try{
    const ref=sessionStorage.getItem(receiptKey)
    if(validRef(ref))return ref
  }catch{/* Access is still checked against the HttpOnly cookie. */}
}
function clearReturn(){
  const url=new URL(location.href)
  url.searchParams.delete('waffo')
  history.replaceState(history.state,'',url)
  try{sessionStorage.removeItem(receiptKey)}catch{/* Optional reference. */}
}
async function requestPlan(ref?:string):Promise<Plan>{
  const r=await fetch('/api/pay/plan',{cache:'no-store',signal:AbortSignal.timeout(12000),
    headers:ref?{'X-Checkout-Ref':ref}:{}})
  if(!r.ok)throw Error('unavailable')
  const result=await r.json()
  if(!Array.isArray(result.grants)||!Array.isArray(result.products))throw Error('invalid')
  return result as Plan
}
let inflight:Promise<Plan>|undefined
export function readPlan():Promise<Plan>{
  if(!inflight)inflight=requestPlan(isReturn()?readRef():undefined).finally(()=>{inflight=undefined})
  return inflight
}
export function useBilling(){
  const [state,set]=useState(empty)
  useEffect(()=>{
    let alive=true, timer:number|undefined, checking=false
    const start=Date.now()
    async function refresh(){
      if(checking || !alive)return
      checking=true
      window.clearTimeout(timer)
      let retry=false
      const returning=isReturn()
      try{
        const next=await readPlan()
        if(!alive)return
        const active=next.grants.includes('pro')
        const closed=next.receiptStatus==='refunded'||next.receiptStatus==='expired'
        const waiting=returning&&!active&&!closed
        if(returning&&!waiting)clearReturn()
        set({...next,loaded:true,returning:waiting,slow:waiting&&Date.now()-start>=45000})
      }catch{
        // A transient read failure must not unmount an active workspace and lose local files.
        retry=true
        if(alive)set(last=>({...last,loaded:true,ready:false,products:[],returning,slow:returning&&Date.now()-start>=45000}))
      }finally{
        checking=false
        if(alive)timer=window.setTimeout(refresh,isReturn()?(Date.now()-start<45000?2500:15000):retry?10000:120000)
      }
    }
    void refresh()
    window.addEventListener('focus',refresh)
    window.addEventListener('pageshow',refresh)
    window.addEventListener('loopbatch:check-payment',refresh)
    return ()=>{
      alive=false
      window.clearTimeout(timer)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('pageshow',refresh)
      window.removeEventListener('loopbatch:check-payment',refresh)
    }
  },[])
  return state
}
export function checkPayment(cancelled=false){
  if(cancelled&&isReturn())clearReturn()
  window.dispatchEvent(new Event('loopbatch:check-payment'))
}
let pending=false
export type CheckoutStartResult='redirecting'|'busy'|'storage_blocked'
export async function checkout(sku:string, options:{silentAlert?:boolean}={}):Promise<CheckoutStartResult>{
  if(pending || isReturn())return 'busy'
  pending=true
  const message='Checkout requires first-party cookies and tab storage. Enable them for this site and try again.'
  try{
    sessionStorage.setItem(receiptKey,'check')
    sessionStorage.removeItem(receiptKey)
    if(!navigator.cookieEnabled)throw Error('cookies')
    window.location.assign('/api/pay/account?sku='+encodeURIComponent(sku))
    return 'redirecting'
  }catch{
    if(!options.silentAlert)window.alert(message)
    checkPayment()
    return 'storage_blocked'
  }
  finally{pending=false}
}
