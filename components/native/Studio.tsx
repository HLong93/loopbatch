'use client'
import {useState,useRef,useEffect,useId,type CSSProperties,type PointerEvent} from 'react'
import {useClickTrack,useTransport,type ClickKit,type ClickSubdiv,type ClickPhase} from './ClickTrack'
import {PrintButton, StudioSheet} from './StudioSheet'

const fmt=(n:number)=>String(+n.toFixed(3))
function valid(text:string,min:number,max:number){return /^\d+(?:\.\d{1,3})?$/.test(text.trim())&&+text>=min&&+text<=max}
function clean(text:string,sep:string){
 return text.normalize('NFC').trim().replace(/(?:\.(?:wav|mp3)[\s.]*?)+$/i,'').replace(/[^\p{L}\p{M}\p{N}#♯♭+]+/gu,sep).replace(/^[-_ ]+|[-_ ]+$/g,'')
}
const kits={woodblock:'Woodblock',mpc:'MPC Rim',analog:'Analog Beep',hat:'Closed Hat'}
const divisions=['1/4','1/8','Triplet','1/16']
function Pendulum({playing,getPhase}:{playing:boolean,getPhase:()=>ClickPhase}){
 const needle=useRef<SVGGElement>(null)
 useEffect(()=>{
  const arm=needle.current
  if(!arm||!playing)return
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let frame=0
  function draw(){
   const phase=getPhase()
   if(!phase.playing)return
   const {beatIndex,beatFraction}=phase
   const angle=reduced.matches?(beatIndex%2?-36:36):Math.cos(Math.PI*(beatIndex+beatFraction))*42
   arm?.setAttribute('transform',`rotate(${angle} 110 60)`)
   frame=requestAnimationFrame(draw)
  }
  draw()
  return ()=>{cancelAnimationFrame(frame);arm.removeAttribute('transform')}
 },[playing,getPhase])
 return <svg className="metro-arc" viewBox="0 0 220 68" aria-hidden="true">
  <path d="M 58 60 A 52 52 0 0 1 162 60" stroke="currentColor" opacity=".45" fill="none"/>
  {[-42,-21,0,21,42].map(a=><line key={a} transform={`rotate(${a} 110 60)`} x1="110" y1="5" x2="110" y2="11" stroke="currentColor"/>)}
  <g ref={needle} fill="#ff773f"><line x1="110" y1="60" x2="110" y2="14" stroke="#ff773f" strokeWidth="2"/><circle cx="110" cy="14" r="3.8"/><circle cx="110" cy="60" r="4"/></g>
 </svg>
}

type Groove={bpm:number,ratio:number,part:number}
function useGroove(){
 const bpmRef=useRef(120),ratioRef=useRef(.6),partRef=useRef(16)
 const [step,highlight]=useState(-1)
 const audio=useTransport<Groove>((initial,bank,ctx)=>{
  let t0=-1,pair=0,off=false
  const pending:{time:number,step:number}[]=[]
  function change(s:Groove){
   // Preserve position in quarter notes across live tempo and division edits.
   if(t0>=0&&(s.bpm!==bpmRef.current||s.part!==partRef.current)){
    const now=ctx.currentTime
    const quarters=pair*8/partRef.current+(now-t0)*bpmRef.current/60
    const position=Math.max(0,quarters*s.part/8)
    pair=Math.floor(position);off=position-pair>0
    t0=now-(position-pair)*60/s.bpm*8/s.part
    if(position-pair>=s.ratio){pair++;off=false;t0+=60/s.bpm*8/s.part}
    pending.length=0;bank.flush()
   }
   bpmRef.current=s.bpm;ratioRef.current=s.ratio;partRef.current=s.part
  }
  change(initial);highlight(-1)
  function tick(now:number){
   const perQuarter=partRef.current/8,pairSec=60/bpmRef.current/perQuarter
   if(t0<0)t0=now+.01
   while(true){
    const t1=t0+pairSec*ratioRef.current,time=off?t1:t0
    if(time>=now+.025)break
    pair%=8*perQuarter
    if(time>=now-.01){
     const quarter=pair/perQuarter
     if(off?pair===(perQuarter===1?5:11):quarter%2===0)bank.tone(time,'sine',135,.21,.42,46,.075)
     if(!off&&quarter%2===1){
      bank.noise(time,'bandpass',1800,.116,.42)
      bank.tone(time,'triangle',210,.09,.16)
     }
     bank.noise(time,'highpass',7500,off?.035:.055,off?.16:.21)
     pending.push({time,step:off?1:0})
    }
    if(off){pair++;t0+=pairSec}
    off=!off
   }
   while(pending.length&&pending[0].time<=now)highlight(pending.shift()!.step)
  }
  return {tick,change}
 })
 return {...audio,step:audio.playing?step:-1}
}
export default function Studio({path}:{path:string}){
 const metro=path==='/metronome/',swing=path==='/swing-calculator/',name=path==='/sample-name-generator/'
 const defaults={tempo:name?'96':metro?'90':swing?'120':'140',kit:'woodblock' as ClickKit,subdiv:'1',meter:'4',accent:true,part:'16',ratio:'60',sample:'Velvet Kit',key:'Am',ext:'wav',sep:'_',focus:1}
 const [v,set]=useState(defaults),[message,note]=useState('')
 const version=useRef(0),track=useClickTrack(),groove=useGroove()
 const taps=useRef<number[]>([])
 function tap(){
  const now=performance.now(),list=taps.current
  if(now-list[list.length-1]>=2000)list.length=0
  list.push(now);if(list.length>6)list.shift()
  if(list.length>1){
   const nextBpm=Math.max(30,Math.min(240,Math.round(60000*(list.length-1)/(now-list[0]))))
   update({tempo:String(nextBpm)})
  }
 }
 const timer=useRef(0)
 useEffect(()=>()=>{version.current++;clearTimeout(timer.current)},[])
 const settings=(s:typeof v)=>({bpm:+s.tempo,meter:+s.meter,accent:s.accent,kit:s.kit,subdiv:+s.subdiv as ClickSubdiv})
 function update(patch:Partial<typeof v>,stop=false){
  const next={...v,...patch};set(next);note('');version.current++
  if(stop)taps.current=[]
  if(swing){
   if(stop||!valid(next.tempo,1,999)||(next.ratio!==triplet&&!valid(next.ratio,50,75)))groove.stop()
   else groove.change({bpm:+next.tempo,ratio:next.ratio===triplet?2/3:+next.ratio/100,part:+next.part})
  }
  if(metro){if(stop||!valid(next.tempo,30,240))track.stop();else track.change(settings(next))}
 }
 const range=metro?'30–240':'1–999'
 const ok=valid(v.tempo,metro?30:1,metro?240:999)
 const bpm=ok?+v.tempo:120,ms=60000/bpm,total=ms*8/+v.part
 const triplet=String(200/3),ratio=v.ratio===triplet?2/3:+v.ratio/100
 const gradient=useId()
 const meterNum=+v.meter,activeBeat=track.playing?track.beat:0
 const sliderPct=ok?Math.max(0,Math.min(100,((bpm-30)/210)*100)):0
 const swingWidth=240*ratio,delayMs=total*(ratio-.5)
 function adjust(percent:number){update({ratio:fmt(Math.max(50,Math.min(75,percent)))})}
 function scrub(e:PointerEvent<SVGSVGElement>){
  const matrix=e.currentTarget.getScreenCTM()
  if(!matrix)return
  const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  adjust(Math.round(point.x/240*200)/2)
 }
 const stem=clean(v.sample,v.sep),key=clean(v.key,v.sep)
 const filename=[stem,`${bpm}BPM`,key].filter(Boolean).join(v.sep)+'.'+v.ext
 const error=!ok?`Enter ${range} BPM with up to three decimal places.`:swing&&v.ratio!==triplet&&!valid(v.ratio,50,75)?'Enter 50 to 75 percent.':name&&!/[\p{L}\p{N}]/u.test(stem)?'Include a letter or number in the sample name.':name&&v.key.trim()&&!key?'Enter a key like Am or leave it blank.':name&&new TextEncoder().encode(filename).length>200?'Shorten the name to fit 200 bytes.':''
 const pulses=['Half-time','Original','Double-time'].map((label,i)=>{
  const factor=2**(i-1)
  return {label,count:4*factor,tempo:`${fmt(bpm*factor)} BPM`,beat:`${fmt(ms/factor)} ms per beat`}
 })
 const swingStats:[string,string][]=swing?[
  ['First',`${fmt(total*ratio)} ms`],['Second',`${fmt(total*(1-ratio))} ms`],
  ['Delay',`${delayMs>0.0005?'+':''}${fmt(Math.max(0,delayMs))} ms`]
 ]:[]
 const title=metro?'Metronome':name?'Sample name':swing?'Swing timing':'Half-time & double-time'
 const report:[string,string][]=error?[]:metro?[
  ['Tempo',`${bpm} BPM`],['Beat length',`${ms.toFixed(1)} ms`],['Time signature',`${v.meter}/4`],
  ['Kit',kits[v.kit]],['Subdivision',divisions[+v.subdiv-1]],['Accent beat one',v.accent?'Yes':'No']
 ]:name?[['Tempo',`${bpm} BPM`],['Filename preview',filename]]:swing?[
  ['Quarter-note BPM',String(bpm)],['Note pair',`1/${v.part}`],['Swing',`${fmt(ratio*100)}%`],['Pair',`${fmt(total)} ms`],...swingStats
 ]:pulses.map(({label,tempo,beat},i)=>[label+(v.focus===i?' (selected)':''),`${tempo} · ${beat}`])
 async function copy(){const id=++version.current;try{await navigator.clipboard.writeText(filename);if(id===version.current){
   note('Copied');clearTimeout(timer.current)
   timer.current=window.setTimeout(()=>{if(id===version.current)note('')},1500)
  }}catch{if(id===version.current)note('Select the filename above and copy it manually.')}}
 function field(k:'tempo'|'sample'|'key'|'ratio',label:string,numeric=true){return <label>{label}<input type="text" data-clarity-mask="true" autoComplete="off" spellCheck={false} inputMode={numeric?'decimal':'text'} maxLength={numeric?20:k==='key'?16:120} value={k==='ratio'&&v.ratio===triplet?'66.667':v[k]} onChange={e=>update({[k]:e.target.value})}/></label>}
 function choose(k:'meter'|'sep'|'ext'|'part',label:string,choices:string[][]){return <label>{label}<select data-clarity-mask="true" value={v[k]} onChange={e=>update({[k]:e.target.value})}>{choices.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label>}
 return <div className="musicCalc studio ss-switcher" data-clarity-mask="true">
 <div className="ss-stack">
 {name&&field('sample','Sample name',false)}
 {field('tempo',`${swing?'Quarter-note ':''}BPM (${range})`)}
 {metro&&<><input data-clarity-mask="true" aria-label="Adjust tempo" type="range" style={{'--pct':`${sliderPct}%`} as CSSProperties} min="30" max="240" value={ok?bpm:30} onChange={e=>update({tempo:e.target.value})}/><div className="studio-range-ticks" aria-hidden="true"><span>30</span><span>240</span></div>{choose('meter','Time signature',[['2','2/4'],['3','3/4'],['4','4/4']])}<label><input data-clarity-mask="true" type="checkbox" checked={v.accent} onChange={e=>update({accent:e.target.checked})}/> Accent beat one</label>
 <div className="studio-seg" role="group" aria-label="Kit">{(Object.keys(kits) as ClickKit[]).map(kit=><button className="studio-seg-btn" type="button" key={kit} aria-pressed={kit===v.kit} onClick={()=>update({kit})}>{kits[kit]}</button>)}</div>
 <div className="studio-seg" role="group" aria-label="Subdivision">{divisions.map((label,i)=><button className="studio-seg-btn" type="button" key={label} aria-pressed={i+1===+v.subdiv} onClick={()=>update({subdiv:String(i+1)})}>{label}</button>)}</div></>}
 {swing&&<>{choose('part','Note pair',[['8','Eighth notes'],['16','Sixteenth notes']])}{field('ratio','Swing (50–75%)')}<div className="ss-cluster studio-presets">{['50','54','58','62',triplet].map(r=><button type="button" className="tap-action quiet" key={r} aria-pressed={v.ratio===r} onClick={()=>update({ratio:r})}>{r===triplet?'2:1':r==='58'?'58% MPC':r+'%'}</button>)}</div></>}
 {name&&<>{field('key','Key (optional)',false)}<div className="ss-grid">{choose('ext','Extension',[['wav','WAV'],['mp3','MP3']])}{choose('sep','Separator',[['_','Underscore'],['-','Hyphen'],[' ','Space']])}</div></>}
 <div className="ss-cluster">{metro&&<button type="button" className={track.playing?'tap-action':'ss-primary'} aria-pressed={track.playing} disabled={!ok} onClick={()=>track.playing?track.stop():track.start(settings(v))}>{track.playing?'Stop':'Start'}</button>}
 {metro&&<button type="button" className="tap-action" onClick={tap}>Tap BPM</button>}
 {swing&&<button type="button" className="ss-primary swing-play-btn" aria-pressed={groove.playing} onClick={()=>groove.playing?groove.stop():!error&&groove.start({bpm,ratio,part:+v.part})}>{groove.playing?'■ Stop':'▶ Hear Swing'}</button>}
 {name&&<button type="button" className="tap-action" onClick={()=>update({...defaults,tempo:'',sample:'',key:'',ratio:''},true)}>Clear</button>}<button type="button" className="tap-action" onClick={()=>update(defaults,true)}>Reset</button><PrintButton disabled={!!error}/></div>
 </div>
 <div className="musicResult ss-stack" data-clarity-mask="true" aria-live={metro?'off':'polite'}>
 {error?<p role="alert">{error}</p>:metro?<>{track.error?<p role="alert">{track.error}</p>:<><strong>{track.playing?'Playing':'Stopped'} · {bpm} BPM</strong>
 <span className="metro-meta-pill">{kits[v.kit]} · {divisions[+v.subdiv-1]}</span>
 <Pendulum playing={track.playing} getPhase={track.getPhase}/>
 <div className="metro-leds">{Array.from({length:+v.meter},(_,i)=><b key={i} data-downbeat={i===0||undefined} aria-current={track.beat===i+1?'true':undefined}>{i+1}</b>)}</div>
 {track.playing&&<div className="metro-chase" aria-hidden="true"><span style={{width:`${100/meterNum}%`,transform:`translateX(${activeBeat>0?(activeBeat-1)*100:0}%)`,opacity:activeBeat>0?1:0.22}}/></div>}
 <span>{ms.toFixed(1)} ms per beat</span></>}</>:name?<><span>Filename preview</span><strong className="studio-name-preview" data-clarity-mask="true" style={{userSelect:'all'}}>{filename}</strong><button type="button" className={message==='Copied'?'tap-action calc-copied':'tap-action'} onClick={copy}>{message==='Copied'?'✓ Copied':'Copy filename'}</button>{message&&message!=='Copied'&&<span>{message}</span>}</>:swing?<>{groove.error&&<p role="alert">{groove.error}</p>}<strong>Pair · {fmt(total)} ms</strong>
 <svg className="studio-swing-svg" viewBox="0 0 240 54" role="slider" tabIndex={0}
  aria-label="Drag to adjust swing percentage" aria-valuemin={50} aria-valuemax={75} aria-valuenow={Math.round(ratio*1000)/10}
  onPointerDown={e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);scrub(e)}}}
  onPointerMove={e=>{if(e.isPrimary&&e.currentTarget.hasPointerCapture(e.pointerId))scrub(e)}}
  onKeyDown={e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
   e.preventDefault()
   adjust(ratio*100+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.5:1))
  }}>
  <defs><linearGradient id={gradient}><stop stopColor="#ff5a1f"/><stop offset="1" stopColor="#fbbf24"/></linearGradient></defs>
  <rect y="20" width="240" height="14" rx="3" fill="#1e222d"/>
  <rect y="20" width={swingWidth} height="14" rx="3" fill={`url(#${gradient})`}/>
  {[0,60,120,180,240].map(x=><line key={x} x1={x} x2={x} y1="18" y2="38" stroke={x===120?'#ff5a1f':'#9ca3af'} strokeDasharray={x===120?'2 2':undefined}/>)}
  <line x1={swingWidth} x2={swingWidth} y1="17" y2="37" stroke="#fef3c7" strokeWidth="2"/>
  <g fontFamily="monospace" fontSize="10" fill="#fef3c7">
   {[2,swingWidth].map((x,i)=><text key={i} x={x} y="14" textAnchor={i?'middle':'start'} className={groove.step===i?'swing-step-active':undefined} fill={groove.step===i?'#ff925a':undefined}>{i?'&':'1'}</text>)}
   <text x="0" y="51">0%</text><text x="120" y="51" textAnchor="middle">50%</text><text x="240" y="51" textAnchor="end">100%</text>
  </g>
 </svg>
 <div className="studio-swing-stats">
  {swingStats.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}
 </div></>:<><span>Choose a pulse · {fmt(ms*4)} ms window</span>{pulses.map(({label,count,tempo,beat},i)=>{return <button type="button" className="studio-pulse-card" key={label} aria-pressed={v.focus===i} onClick={()=>update({focus:i})}>{label} · {tempo}<br/>{beat}<svg viewBox="0 0 160 12" aria-label={`${count} pulses`} role="img">{Array.from({length:count},(_,j)=><circle key={j} cx={6+j*160/count} cy="6" r={j===0?4.5:4} fill="currentColor"/>)}</svg></button>})}</>}
 </div>
 <StudioSheet title={title} fields={report}>{error&&<p>{error}</p>}</StudioSheet>
 </div>
}
