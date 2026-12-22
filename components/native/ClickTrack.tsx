'use client'
import {useEffect,useRef,useState} from 'react'

type Settings={bpm:number,meter:number,accent:boolean}
export function useClickTrack(){
 const [beat,show]=useState(0),[playing,setPlaying]=useState(false),[error,warn]=useState('')
 const session=useRef<{dispose:()=>void,change:(s:Settings)=>void}|null>(null)
 function stop(){session.current?.dispose();session.current=null;show(0);setPlaying(false)}
 useEffect(()=>{
  function hide(){if(document.hidden)stop()}
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',stop)
  return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',stop);stop()}
 },[])
 async function start(settings:Settings){
  if(session.current||document.hidden)return
  warn('')
  let disposed=false
  try{
   const ctx=new AudioContext()
   let timer=0,next=0,number=0,ready=false
   const pending=new Map<OscillatorNode,{time:number,beat:number}>()
   function flush(){
    window.clearInterval(timer)
    for(const node of pending.keys()){node.disconnect();node.stop()}
    pending.clear();show(0)
   }
   function schedule(){
    const now=ctx.currentTime
    if(next<now-.05)next=now+.01
    while(next<now+.1){
     const osc=ctx.createOscillator(),gain=ctx.createGain()
     osc.frequency.value=number===0&&settings.accent?1100:720
     gain.gain.setValueAtTime(0,next)
     gain.gain.linearRampToValueAtTime(.085,next+.003)
     gain.gain.exponentialRampToValueAtTime(.0001,next+.045)
     osc.connect(gain).connect(ctx.destination)
     pending.set(osc,{time:next,beat:number+1})
     osc.start(next);osc.stop(next+.05)
     next+=60/settings.bpm;number=(number+1)%settings.meter
    }
    for(const [node,item] of pending){
     if(item.time<=now&&item.beat){show(item.beat);item.beat=0}
     if(item.time+.06<now)pending.delete(node)
    }
   }
   function change(s:Settings){
    flush();settings=s;number=0
    if(ready){next=ctx.currentTime+.035;timer=window.setInterval(schedule,20);schedule()}
   }
   session.current={change,dispose(){disposed=true;flush();void ctx.close().catch(()=>{})}}
   setPlaying(true);await ctx.resume()
   if(!disposed){ready=true;change(settings)}
  }catch{if(!disposed){stop();warn('Audio unavailable. Allow sound or try a browser with Web Audio support.')}}
 }
 return {beat,playing,error,start,stop,change:(s:Settings)=>session.current?.change(s)}
}
