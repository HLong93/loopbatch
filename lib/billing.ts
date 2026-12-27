'use client'
import {useEffect, useState} from 'react'

type Plan={products:string[],grants:string[],credits:number,ready:boolean,mode:string}
const empty:Plan={products:[],grants:[],credits:0,ready:false,mode:'setup'}
let inflight:Promise<Plan>|undefined
export function readPlan():Promise<Plan>{
  if(!inflight)inflight=fetch('/api/pay/plan',{cache:'no-store'})
    .then(async r=>{
      if(!r.ok)throw Error('unavailable')
      const result=await r.json()
      if(!Array.isArray(result.grants)||!Array.isArray(result.products))throw Error('invalid')
      return result as Plan
    }).finally(()=>{inflight=undefined})
  return inflight
}
export function useBilling(){
  const [state,set]=useState(empty)
  useEffect(()=>{
    let alive=true, timer:number|undefined, retries=0
    const returned=new URLSearchParams(location.search).get('waffo')==='return'
    async function refresh(){
      window.clearTimeout(timer)
      try{
        const next=await readPlan()
        if(alive)set(next)
      }catch{if(alive)set(empty)}
      if(alive)timer=window.setTimeout(refresh,returned&&retries++<12?2500:120000)
    }
    void refresh()
    window.addEventListener('focus',refresh)
    return ()=>{alive=false;window.clearTimeout(timer);window.removeEventListener('focus',refresh)}
  },[])
  return state
}
let pending=false
export async function checkout(sku:string){
  if(pending)return
  pending=true
  try{
    const r=await fetch('/api/pay/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sku})})
    if(!r.ok)throw Error('unavailable')
    const target=new URL((await r.json()).redirect)
    if(target.origin!=='https://pancake.waffo.ai')throw Error('invalid')
    window.location.assign(target.href)
  }catch{
    window.alert('Checkout could not open. Please refresh to check your access before trying again.')
  }finally{pending=false}
}
