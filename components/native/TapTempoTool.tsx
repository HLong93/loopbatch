'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {advance,emptyRound,estimate,tempoScales} from '../../lib/tap-tempo'
import {count} from '../../lib/free-events'
import {PrintButton, StudioSheet} from './StudioSheet'

export default function TapTempoTool(){
  const pad = useRef<HTMLButtonElement>(null)
  const current = useRef(emptyRound)
  const revision = useRef(0)
  const [round,setRound] = useState(emptyRound)
  const [scale,setScale] = useState(1)
  const [message,setMessage] = useState('')
  const audio=useRef<AudioContext|null>(null)
  const [click,setClick]=useState(false)
  const [tapping,setTapping]=useState(false)
  const flash=useRef(0), detent=useRef(0)
  const activeOscs=useRef(new Set<OscillatorNode>())
  const scheduler=useRef(0), lights=useRef(new Set<number>())
  const [autoBeat,setAutoBeat]=useState<number|null>(null)
  const [copied,setCopied]=useState(''), [fallback,setFallback]=useState('')
  const clearCopy=useCallback(()=>{
    revision.current++; clearTimeout(flash.current);setCopied('');setMessage('');setFallback('')
  },[])
  const stopScheduler=useCallback(()=>{
    clearInterval(scheduler.current)
    lights.current.forEach(id=>clearTimeout(id));lights.current.clear()
    activeOscs.current.forEach(osc=>{osc.stop();osc.disconnect()});activeOscs.current.clear()
    setAutoBeat(null)
  },[])
  const close=useCallback(()=>{
    stopScheduler();setClick(false)
    void audio.current?.close().catch(()=>{});audio.current=null
  },[stopScheduler])
  useEffect(()=>{
    function dispose(){close();clearCopy();clearTimeout(detent.current);setTapping(false)}
    function hide(){if(document.hidden)dispose()}
    document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',dispose)
    return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',dispose);dispose()}
  },[close,clearCopy])
  const fireClick=useCallback((ctx:AudioContext,t:number,beat:number)=>{
    const osc=ctx.createOscillator(), gain=ctx.createGain()
    osc.type='triangle';osc.frequency.value=beat===0?1050:760
    gain.gain.setValueAtTime(.18,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.048)
    osc.connect(gain).connect(ctx.destination);activeOscs.current.add(osc)
    osc.onended=()=>{activeOscs.current.delete(osc);osc.disconnect();gain.disconnect()}
    osc.start(t);osc.stop(t+.048)
  },[])
  const startScheduler=useCallback((tempo:number,time:number,preserveOscs=false)=>{
    if(!preserveOscs)stopScheduler()
    const ctx=audio.current
    if(!ctx||tempo<20||tempo>600)return
    let beat=preserveOscs?current.current.count%4:0
    function schedule(){
      if(!ctx||ctx!==audio.current)return
      const now=ctx.currentTime
      while(time<now+.1){
        if(time>=now-.025){
          const index=beat
          fireClick(ctx,Math.max(time,now),index)
          const id=window.setTimeout(()=>{lights.current.delete(id);setAutoBeat(index)},Math.max(0,time-now)*1000)
          lights.current.add(id)
        }
        beat=(beat+1)%4;time+=60/tempo
      }
    }
    schedule();scheduler.current=window.setInterval(schedule,25)
  },[stopScheduler,fireClick])
  function toggle(){
    if(audio.current){close();return}
    try{
      const ctx=audio.current=new AudioContext()
      setClick(true)
      void ctx.resume().catch(()=>{if(audio.current===ctx){close();setMessage('Audio unavailable.')}})
      if(effectiveBpm)startScheduler(effectiveBpm,ctx.currentTime)
    }catch{close();setMessage('Audio unavailable.')}
  }
  const tap = useCallback(()=>{
    const next = advance(current.current,performance.now())
    if(next===current.current) return
    current.current=next
    clearCopy()
    setRound(next)
    setTapping(true);clearTimeout(detent.current)
    detent.current=window.setTimeout(()=>setTapping(false),120)
    const ctx=audio.current
    if(ctx){
      stopScheduler()
      const tapBeat=(next.count-1)%4
      fireClick(ctx,ctx.currentTime,tapBeat);setAutoBeat(tapBeat)
      const newEff=(estimate(next.intervals).bpm??0)*scale
      if(newEff)startScheduler(newEff,ctx.currentTime+60/newEff,true)
    }
    if(next.count===1){setScale(1);count('tap_start','tap_tempo')}
    if(next.count===4) count('tap_result','tap_tempo')
  },[clearCopy,scale,fireClick,startScheduler,stopScheduler])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
      const onPad=e.target===pad.current
      if(!onPad && e.target!==document.body && e.target!==document.documentElement) return
      if(e.key!==' ' && e.code!=='Space' && !(onPad && e.key==='Enter')) return
      e.preventDefault()
      if(!e.repeat) tap()
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[tap])
  function reset(){stopScheduler();clearTimeout(detent.current);setTapping(false);current.current=emptyRound;setRound(emptyRound);setScale(1);clearCopy();pad.current?.focus()}
  const {bpm,stability}=estimate(round.intervals)
  const references=tempoScales(bpm)
  const effectiveBpm=bpm===null?null:bpm*scale
  const value=effectiveBpm===null?'':String(Math.round(effectiveBpm*10)/10)
  async function copy(text:string,label=''){
    clearCopy()
    const id=revision.current
    try{
      await navigator.clipboard.writeText(text)
      if(id!==revision.current)return
      if(label)setCopied(label);else setMessage('Copied')
      flash.current=window.setTimeout(clearCopy,label?1300:1600)
    }catch{if(id===revision.current){setMessage('Select and copy:');setFallback(text)}}
  }
  const intervals=round.intervals.slice(-8)
  const avg=intervals.reduce((a,b)=>a+b,0)/Math.max(1,intervals.length)
  const jitterMs=intervals.length<2?null:Math.round(Math.sqrt(intervals.reduce((sum,i)=>sum+(i-avg)**2,0)/intervals.length))
  const avgDelta=jitterMs===null?null:intervals.reduce((sum,i)=>sum+Math.abs(i-avg)/avg,0)/intervals.length
  function quality(delta:number|null){return delta===null?'':delta<=.06?' is-tight':delta>.12?' is-loose':''}
  const points=intervals.map((i,idx)=>{
    const deltaMs=Math.round(i-avg),abs=Math.abs(deltaMs)
    return {deltaMs,x:140+Math.max(-30,Math.min(30,deltaMs))/30*124,y:8+idx*5.8,color:abs<=8?'#34d399':abs<=18?'#fbbf24':'#f87171'}
  })
  const drift=points[points.length-1]?.deltaMs
  const subdivisions=([['1/4',60],['1/8',30],['1/8D',45],['1/16',15],['1/16T',10],['1 Bar',240],['4 Bars',960]] as const).map(([label,n])=>{
    const bars=n>=240
    const text=!effectiveBpm?'--':bars?`${(n/effectiveBpm).toFixed(2)} s`:String(Math.round(n*1000/effectiveBpm))
    const unit=!effectiveBpm?'--':bars?`${n/60} beats`:`${(effectiveBpm/n).toFixed(2)} Hz`
    return {label,text,unit,display:text+(effectiveBpm&&!bars?' ms':'')}
  })
  return <section data-clarity-mask="true" id="tool" aria-label="Tap tempo BPM counter" className="ss-flow tempoCounter tap-console">
    <div className="ss-grid" data-cols="2">
      <div className="ss-flow tap-oled" role="status" aria-atomic="true">
        <div className="tempoRead"><strong className={value?'tap-digits':'tap-digits is-standby'} data-tool-output="bpm">{value||'--.-'}</strong> <span className="tap-unit">BPM</span></div>
        <div className="tap-meta ss-cluster"><strong>{round.count} {round.count===1?'tap':'taps'}</strong>
          {points.length>0&&<span className={'tap-drift'+quality(Math.abs(drift)/avg)}>{Math.abs(drift)<=4?'On grid':`${Math.abs(drift)} ms ${drift<0?'early':'late'}`}</span>}
          <span>{stability || (round.count===1?'Tap again for BPM.':'Stability after four taps.')}</span>
        </div>
        <div className="tap-scope-wrap">
          <div className="tap-scope-head"><span>−30ms EARLY</span><span>0 GRID</span><span>LATE +30ms</span>
            <span className={'tap-jitter'+quality(avgDelta)}>Jitter ±{jitterMs??'--'} ms</span>
          </div>
          <svg className="tap-scope" viewBox="0 0 280 56" aria-hidden="true">
            <rect x="107" width="66" height="56" fill="rgba(52,211,153,.09)"/>
            <line x1="140" x2="140" y2="56" stroke="#94a3b8" strokeDasharray="3 3"/>
            {[16,78,202,264].map(x=><line key={x} x1={x} x2={x} y2="56" stroke="#ffffff22"/>)}
            <polyline points={points.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#94a3b8"/>
            {points.map(({x,y,color},idx)=><g key={idx} opacity={idx===points.length-1?1:.55}>
              <line x1="140" x2={x} y1={y} y2={y} stroke={color}/>
              <circle cx={x} cy={y} r={idx===points.length-1?4:2.5} fill={color}/>
            </g>)}
          </svg>
        </div>
      </div>
      <button type="button" ref={pad} data-tapping={tapping} className="tempoPad tap-pad-grid" aria-keyshortcuts="Space" onPointerDown={e=>{if(e.isPrimary && e.button===0)tap()}} onClick={e=>{if(e.detail===0)tap()}}>
        {round.count>0&&<span aria-hidden="true" className="tap-ripple" key={round.last}/>}
        <span aria-hidden="true" className="beatLights">{[0,1,2,3].map(i=><i key={i} data-downbeat={i===0||undefined} data-lit={round.count>0&&(autoBeat??(round.count-1)%4)===i}/>)}</span>
        <strong>Tap the beat</strong><span>or press <kbd>Space</kbd></span>
      </button>
    </div>
    <div className="ss-cluster tap-controls" style={{border:"1px solid var(--line)",borderRadius:"var(--radius-control)",padding:".75rem"}}>
      <div role="group" aria-label="Tempo scale and quarter-note delay" className="tap-seg tap-references">
        {(['Half','As tapped','Double'] as const).map((label,i)=>{
          const factor=[.5,1,2][i]
          return <button type="button" className="tap-action" key={label} aria-pressed={factor===scale} disabled={!value} onClick={()=>{clearCopy();setScale(factor);if(audio.current&&bpm)startScheduler(bpm*factor,audio.current.currentTime)}}>
            {label}
            <strong>{references ? `${references[i].bpm} BPM` : '— BPM'}</strong>
            <small>¼ · {references ? references[i].ms : '—'} ms</small>
          </button>
        })}
      </div>
      <button type="button" className={message==='Copied'?'tap-action is-copied':'tap-action'} disabled={!value} onClick={()=>copy(value)}>{message==='Copied'?'✓ Copied':'Copy BPM'}</button>
      <button type="button" className="tap-action" aria-pressed={click} onClick={toggle}>Click: {click?'On':'Off'}</button>
      <button type="button" className="tap-action" onClick={reset}>Reset</button>
      <PrintButton disabled={!value}/>
      <span role="status">{message!=='Copied'&&message} {message.endsWith(':')&&<input data-clarity-mask="true" aria-label="Value to copy" readOnly size={6} value={fallback} onFocus={e=>e.target.select()}/>}</span>
    </div>
    <a href="/batch/">Check BPM for multiple audio files in Batch →</a>
    <div className="tap-subdiv-grid">
      {subdivisions.map(({label,text,unit,display})=>{
        const done=copied===label
        return <button type="button" key={label} disabled={!effectiveBpm} className={'tap-subdiv-btn'+(done?' calc-copied':'')} onClick={()=>copy(text,label)}>
          <span className="tap-subdiv-label">{label}</span>
          <span className="tap-subdiv-val">{done?'✓ Copied':display}</span>
          <span className="tap-subdiv-sub">{unit}</span>
        </button>
      })}
    </div>
    <StudioSheet title="Tap tempo" fields={value?[
      ['Tempo',`${value} BPM · ${round.count} taps · ${scale}×`],
      ...subdivisions.map(({label,display,unit}):[string,string]=>[label,`${display} · ${unit}`])
    ]:[]}>{!value&&<p>Tap a tempo before printing.</p>}</StudioSheet>
  </section>
}
