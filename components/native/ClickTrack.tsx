'use client'
import {useCallback,useEffect,useRef,useState} from 'react'

export type ClickKit='woodblock'|'mpc'|'analog'|'hat'
export type ClickSubdiv=1|2|3|4
export type ClickSettings={bpm:number,meter:number,accent:boolean,kit?:ClickKit,subdiv?:ClickSubdiv}
export type ClickPhase={playing:boolean,beatIndex:number,beatFraction:number}

function voices(ctx:AudioContext){
 const nodes=new Set<AudioNode>()
 const sources=new Set<AudioScheduledSourceNode>()
 let buffer:AudioBuffer|undefined
 function play(source:AudioScheduledSourceNode,time:number,duration:number,level:number,filter?:BiquadFilterNode){
  const gain=ctx.createGain()
  const chain=filter?[source,filter,gain]:[source,gain]
  for(const node of chain)nodes.add(node)
  sources.add(source)
  source.onended=()=>{
   sources.delete(source)
   for(const node of chain){node.disconnect();nodes.delete(node)}
   source.onended=null
  }
  gain.gain.setValueAtTime(0,time)
  gain.gain.linearRampToValueAtTime(level,time+.0015)
  gain.gain.exponentialRampToValueAtTime(.00001,time+duration)
  if(filter)source.connect(filter)
  ;(filter??source).connect(gain).connect(ctx.destination)
  source.start(time);source.stop(time+duration)
 }
 function tone(time:number,type:OscillatorType,hz:number,duration:number,level:number,endHz?:number,slide=.018){
  const osc=ctx.createOscillator()
  osc.type=type;osc.frequency.setValueAtTime(hz,time)
  if(endHz)osc.frequency.exponentialRampToValueAtTime(endHz,time+slide)
  play(osc,time,duration,level)
 }
 function noise(time:number,type:'bandpass'|'highpass',hz:number,duration:number,level:number,q=.7){
  if(!buffer){
   buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.12),ctx.sampleRate)
   const samples=buffer.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  source.buffer=buffer;filter.type=type;filter.frequency.value=hz;filter.Q.value=q
  play(source,time,duration,level,filter)
 }
 function flush(){
  for(const source of sources){source.onended=null;source.stop()}
  for(const node of nodes)node.disconnect()
  nodes.clear();sources.clear()
 }
 return {tone,noise,flush}
}
export type Voices=ReturnType<typeof voices>

type Sequencer<S>={tick:(now:number)=>void,change:(s:S)=>void,phase?:()=>ClickPhase}
// A session owns its clock, audio graph and lifecycle listeners, including during resume().
export function useTransport<S>(create:(settings:S,bank:Voices,ctx:AudioContext)=>Sequencer<S>){
 const [playing,setPlaying]=useState(false),[error,warn]=useState('')
 const session=useRef<(Sequencer<S>&{dispose:()=>void})|null>(null)
 const stop=useCallback(()=>{
  session.current?.dispose();session.current=null;setPlaying(false)
 },[])
 useEffect(()=>stop,[stop])
 async function start(settings:S){
  if(session.current||document.hidden)return
  warn('')
  let disposed=false
  function fail(){if(!disposed){stop();warn('Audio unavailable. Allow sound or try a browser with Web Audio support.')}}
  try{
   const ctx=new AudioContext(),bank=voices(ctx)
   let timer=0
   function hide(){if(document.hidden)stop()}
   function dispose(){
    disposed=true;window.clearInterval(timer)
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('pagehide',stop)
    bank.flush();void ctx.close().catch(()=>{})
   }
   session.current={dispose,tick(){},change(){}}
   const seq=create(settings,bank,ctx)
   session.current={...seq,dispose}
   document.addEventListener('visibilitychange',hide)
   window.addEventListener('pagehide',stop)
   setPlaying(true);await ctx.resume()
   if(disposed)return
   function schedule(){if(!disposed)try{seq.tick(ctx.currentTime)}catch{fail()}}
   timer=window.setInterval(schedule,10);schedule()
  }catch{fail()}
 }
 const getPhase=useCallback(()=>session.current?.phase?.()??{playing:false,beatIndex:0,beatFraction:0},[])
 return {playing,error,start,stop,change:(s:S)=>session.current?.change(s),getPhase}
}

function click(bank:Voices,time:number,kit:ClickKit,down:boolean,main:boolean){
 const level=down?1:main?.78:.38
 switch(kit){
  case 'woodblock':{
   const hz=down?1320:main?920:680
   bank.tone(time,'sine',hz,.034,.14*level,hz*.92);break
  }
  case 'mpc':
   bank.tone(time,'triangle',down?1580:main?1180:860,.026,.15*level)
   bank.noise(time,'bandpass',2800,.012,.25*level,2.5);break
  case 'analog':
   bank.tone(time,'triangle',down?1100:main?720:540,.044,.14*level);break
  case 'hat':
   bank.noise(time,'highpass',7200,down?.05:main?.026:.015,.23*level)
   bank.tone(time,'square',6400,.018,.025*level)
 }
}

export function useClickTrack(){
 const [beat,show]=useState(0)
 const track=useTransport<ClickSettings>((settings,bank,ctx)=>{
  let next=-1,step=0,index=0,lastMainTime=Infinity,lastMainIdx=0
  const pending:{time:number,beat:number,index:number}[]=[]
  function advance(now:number){
   while(pending.length&&pending[0].time<=now){
    const item=pending.shift()!
    lastMainTime=item.time;lastMainIdx=item.index;show(item.beat)
   }
  }
  function tick(now:number){
   const {bpm,meter,accent,kit='woodblock',subdiv=1}=settings
   const stepDur=60/(bpm*subdiv),totalSteps=meter*subdiv
   if(next<now-.05)next=now+.01
   while(next<now+.025){
    const main=step%subdiv===0
    click(bank,next,kit,step===0&&accent,main)
    if(main)pending.push({time:next,beat:step/subdiv+1,index:index++})
    next+=stepDur;step=(step+1)%totalSteps
   }
   advance(now)
  }
  function phase(){
   const now=ctx.currentTime,beatDur=60/settings.bpm
   advance(now)
   return {playing:true,beatIndex:lastMainIdx,beatFraction:Math.max(0,Math.min(1,(now-lastMainTime)/beatDur))}
  }
  function change(s:ClickSettings){
   if(s.bpm!==settings.bpm||s.meter!==settings.meter||s.subdiv!==settings.subdiv){
    bank.flush();pending.length=0;show(0)
    step=index=lastMainIdx=0;next=-1;lastMainTime=Infinity
   }
   settings=s
  }
  return {tick,phase,change}
 })
 return {...track,beat:track.playing?beat:0,start:(s:ClickSettings)=>{if(!track.playing)show(0);return track.start(s)}}
}
