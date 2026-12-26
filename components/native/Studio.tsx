'use client'
import {useState,useRef,useEffect,useId,type CSSProperties,type PointerEvent} from 'react'
import {useClickTrack} from './ClickTrack'

const fmt=(n:number)=>String(+n.toFixed(3))
function valid(text:string,min:number,max:number){return /^\d+(?:\.\d{1,3})?$/.test(text.trim())&&+text>=min&&+text<=max}
function clean(text:string,sep:string){
 return text.normalize('NFC').trim().replace(/(?:\.(?:wav|mp3)[\s.]*?)+$/i,'').replace(/[^\p{L}\p{M}\p{N}#♯♭+]+/gu,sep).replace(/^[-_ ]+|[-_ ]+$/g,'')
}
export default function Studio({path}:{path:string}){
 const metro=path==='/metronome/',swing=path==='/swing-calculator/',name=path==='/sample-name-generator/'
 const defaults={tempo:name?'96':metro?'90':swing?'120':'140',meter:'4',accent:true,part:'16',ratio:'60',sample:'Velvet Kit',key:'Am',ext:'wav',sep:'_',focus:1}
 const [v,set]=useState(defaults),[message,note]=useState('')
 const version=useRef(0),track=useClickTrack()
 const timer=useRef(0)
 useEffect(()=>()=>{version.current++;clearTimeout(timer.current)},[])
 const settings=(s:typeof v)=>({bpm:+s.tempo,meter:+s.meter,accent:s.accent})
 function update(patch:Partial<typeof v>,stop=false){
  const next={...v,...patch};set(next);note('');version.current++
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
 {metro&&<><input data-clarity-mask="true" aria-label="Adjust tempo" type="range" style={{'--pct':`${sliderPct}%`} as CSSProperties} min="30" max="240" value={ok?bpm:30} onChange={e=>update({tempo:e.target.value})}/><div className="studio-range-ticks" aria-hidden="true"><span>30</span><span>240</span></div>{choose('meter','Time signature',[['2','2/4'],['3','3/4'],['4','4/4']])}<label><input data-clarity-mask="true" type="checkbox" checked={v.accent} onChange={e=>update({accent:e.target.checked})}/> Accent beat one</label></>}
 {swing&&<>{choose('part','Note pair',[['8','Eighth notes'],['16','Sixteenth notes']])}{field('ratio','Swing (50–75%)')}<div className="ss-cluster">{['50','60',triplet].map(r=><button type="button" className="tap-action quiet" key={r} aria-pressed={v.ratio===r} onClick={()=>update({ratio:r})}>{r===triplet?'2:1 triplet':r+'%'}</button>)}</div></>}
 {name&&<>{field('key','Key (optional)',false)}<div className="ss-grid">{choose('ext','Extension',[['wav','WAV'],['mp3','MP3']])}{choose('sep','Separator',[['_','Underscore'],['-','Hyphen'],[' ','Space']])}</div></>}
 <div className="ss-cluster">{metro&&<button type="button" className={track.playing?'tap-action':'ss-primary'} aria-pressed={track.playing} disabled={!ok} onClick={()=>track.playing?track.stop():track.start(settings(v))}>{track.playing?'Stop':'Start'}</button>}{name&&<button type="button" className="tap-action" onClick={()=>update({...defaults,tempo:'',sample:'',key:'',ratio:''},true)}>Clear</button>}<button type="button" className="tap-action" onClick={()=>update(defaults,true)}>Reset</button></div>
 </div>
 <div className="musicResult ss-stack" data-clarity-mask="true" aria-live={metro?'off':'polite'}>
 {error?<p role="alert">{error}</p>:metro?<>{track.error?<p role="alert">{track.error}</p>:<><strong>{track.playing?'Playing':'Stopped'} · {bpm} BPM</strong><div className="metro-leds">{Array.from({length:+v.meter},(_,i)=><b key={i} data-downbeat={i===0||undefined} aria-current={track.beat===i+1?'true':undefined}>{i+1}</b>)}</div>
 <div className="metro-chase" aria-hidden="true"><span style={{width:`${100/meterNum}%`,transform:`translateX(${activeBeat>0?(activeBeat-1)*100:0}%)`,opacity:activeBeat>0?1:0.22}}/></div>
 <span>{fmt(ms)} ms per beat</span></>}</>:name?<><span>Filename preview</span><strong className="studio-name-preview" data-clarity-mask="true" style={{userSelect:'all'}}>{filename}</strong><button type="button" className={message==='Copied'?'tap-action calc-copied':'tap-action'} onClick={copy}>{message==='Copied'?'✓ Copied':'Copy filename'}</button>{message&&message!=='Copied'&&<span>{message}</span>}</>:swing?<><strong>Pair · {fmt(total)} ms</strong>
 <svg className="studio-swing-svg" viewBox="0 0 240 48" role="slider" tabIndex={0}
  aria-label="Drag to adjust swing percentage" aria-valuemin={50} aria-valuemax={75} aria-valuenow={Math.round(ratio*1000)/10}
  onPointerDown={e=>{if(e.isPrimary&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);scrub(e)}}}
  onPointerMove={e=>{if(e.isPrimary&&e.currentTarget.hasPointerCapture(e.pointerId))scrub(e)}}
  onKeyDown={e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
   e.preventDefault()
   adjust(ratio*100+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?.5:1))
  }}>
  <defs><linearGradient id={gradient}><stop stopColor="#ff5a1f"/><stop offset="1" stopColor="#fbbf24"/></linearGradient></defs>
  <rect y="16" width="240" height="14" rx="3" fill="#1e222d"/>
  <rect y="16" width={swingWidth} height="14" rx="3" fill={`url(#${gradient})`}/>
  {[0,60,120,180,240].map(x=><line key={x} x1={x} x2={x} y1="14" y2="34" stroke={x===120?'#ff5a1f':'#9ca3af'} strokeDasharray={x===120?'2 2':undefined}/>)}
  <line x1={swingWidth} x2={swingWidth} y1="13" y2="33" stroke="#fef3c7" strokeWidth="2"/>
  <g fontFamily="monospace" fontSize="10" fill="#fef3c7">
   <text x="2" y="11">1</text><text x={swingWidth} y="11" textAnchor="middle">&amp;</text>
   <text x="0" y="46">0%</text><text x="120" y="46" textAnchor="middle">50%</text><text x="240" y="46" textAnchor="end">100%</text>
  </g>
 </svg>
 <div className="studio-swing-stats">
  <div><small>First</small><strong>{fmt(total*ratio)} ms</strong></div>
  <div><small>Second</small><strong>{fmt(total*(1-ratio))} ms</strong></div>
  <div><small>Delay</small><strong>{delayMs>0.0005?`+${fmt(delayMs)} ms`:`${fmt(Math.max(0,delayMs))} ms`}</strong></div>
 </div></>:<><span>Choose a pulse · {fmt(ms*4)} ms window</span>{['Half-time','Original','Double-time'].map((label,i)=>{const factor=2**(i-1),count=4*factor;return <button type="button" className="studio-pulse-card" key={label} aria-pressed={v.focus===i} onClick={()=>update({focus:i})}>{label} · {fmt(bpm*factor)} BPM<br/>{fmt(ms/factor)} ms per beat<svg viewBox="0 0 160 12" aria-label={`${count} pulses`} role="img">{Array.from({length:count},(_,j)=><circle key={j} cx={6+j*160/count} cy="6" r={j===0?4.5:4} fill="currentColor"/>)}</svg></button>})}</>}
 </div></div>
}
