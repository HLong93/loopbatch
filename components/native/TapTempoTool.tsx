'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {advance,emptyRound,estimate} from '../../lib/tap-tempo'
import {count} from '../../lib/free-events'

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
  useEffect(()=>()=>{
    revision.current++;clearTimeout(flash.current);clearTimeout(detent.current)
    void audio.current?.close()
  },[])
  function toggle(){
    try{
      if(audio.current){void audio.current.close();audio.current=null}
      else audio.current=new AudioContext()
      setClick(!!audio.current)
    }catch{setMessage('Audio unavailable.')}
  }
  const clearCopy = useCallback(()=>{ revision.current++; setMessage('') },[])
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
      if(ctx.state==='suspended') void ctx.resume().catch(()=>setMessage('Audio unavailable.'))
      const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime
      osc.type='triangle';osc.frequency.value=(next.count-1)%4===0?1050:760
      gain.gain.setValueAtTime(.18,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.045)
      osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+.045)
    }
    if(next.count===1){setScale(1);count('tap_start','tap_tempo')}
    if(next.count===4) count('tap_result','tap_tempo')
  },[clearCopy])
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
  function reset(){current.current=emptyRound;setRound(emptyRound);setScale(1);clearCopy();pad.current?.focus()}
  const {bpm,timing,stability}=estimate(round.intervals)
  const effectiveBpm=bpm===null?null:bpm*scale
  const value=effectiveBpm===null?'':String(Math.round(effectiveBpm*10)/10)
  async function copy(){
    const id=++revision.current
    try{await navigator.clipboard.writeText(value);if(id===revision.current){setMessage('Copied');clearTimeout(flash.current);flash.current=window.setTimeout(()=>{if(id===revision.current)setMessage('')},1600)}}
    catch{if(id===revision.current)setMessage('Select and copy:')}
  }
  const intervals=round.intervals.slice(-8)
  const avg=intervals.reduce((a,b)=>a+b,0)/Math.max(1,intervals.length)
  const jitterMs=intervals.length<2?null:Math.round(Math.sqrt(intervals.reduce((sum,i)=>sum+(i-avg)**2,0)/intervals.length))
  const avgDelta=jitterMs===null?null:intervals.reduce((sum,i)=>sum+Math.abs(i-avg)/avg,0)/intervals.length
  function quality(delta:number|null){return delta===null?'':delta<=.06?' is-tight':delta>.12?' is-loose':''}
  return <section data-clarity-mask="true" id="tool" aria-label="Tap tempo BPM counter" className="ss-flow tempoCounter tap-console">
    <div className="ss-grid" data-cols="2">
      <div className="ss-flow tap-oled" role="status" aria-atomic="true">
        <div className="tempoRead"><strong className={value?'tap-digits':'tap-digits is-standby'} data-tool-output="bpm">{value||'--.-'}</strong> <span className="tap-unit">BPM</span></div>
        <div className="tap-timing-strip">{effectiveBpm===null?'--':`1/4: ${Math.round(60000/effectiveBpm)} ms · 1/8D: ${Math.round(45000/effectiveBpm)} ms · 1 Bar: ${(240/effectiveBpm).toFixed(2)} s`}</div>
        <div className="tap-meta ss-cluster"><strong>{round.count} {round.count===1?'tap':'taps'} {timing && ` · ${timing}`}</strong>
        <span>{stability || (round.count===1?'Tap again for BPM.':'Stability after four taps.' )}</span></div>
        <div className="ss-cluster">
        <div className="tap-bars" aria-hidden="true">{Array.from({length:8},(_,i)=>{
          const gap=intervals[i+intervals.length-8]
          if(!gap)return <span key={i} className="tap-bar is-empty" style={{height:"22%",backgroundColor:"var(--line)"}}/>
          const d=Math.abs(gap-avg)/avg
          return <span key={i} className={'tap-bar'+quality(d)} style={{backgroundColor:d<=.06?"#34d399":d>.12?"#f87171":"#fbbf24",height:`${Math.round(28+70*Math.max(0,Math.min(1,1-d*5)))}%`}}/>
        })}</div>
        <span className={'tap-jitter'+quality(avgDelta)}>Jitter ±{jitterMs??'--'} ms</span>
        </div>
      </div>
      <button type="button" ref={pad} data-tapping={tapping} className="tempoPad tap-pad-grid" aria-keyshortcuts="Space" onPointerDown={e=>{if(e.isPrimary && e.button===0)tap()}} onClick={e=>{if(e.detail===0)tap()}}>
        {round.count>0&&<span aria-hidden="true" className="tap-ripple" key={round.last}/>}
        <span aria-hidden="true" className="beatLights">{[0,1,2,3].map(i=><i key={i} data-downbeat={i===0||undefined} data-lit={round.count>0&&(round.count-1)%4===i}/>)}</span>
        <strong>Tap the beat</strong><span>or press <kbd>Space</kbd></span>
      </button>
    </div>
    <div className="ss-cluster tap-controls" style={{border:"1px solid var(--line)",borderRadius:"var(--radius-control)",padding:".75rem"}}>
      <div role="group" aria-label="Tempo scale" className="ss-cluster tap-seg">
        {(['Half','As tapped','Double'] as const).map((label,i)=>{
          const factor=[.5,1,2][i]
          return <button type="button" className="tap-action" key={label} aria-pressed={factor===scale} disabled={!value} onClick={()=>{clearCopy();setScale(factor)}}>{label}</button>
        })}
      </div>
      <button type="button" className={message==='Copied'?'tap-action is-copied':'tap-action'} disabled={!value} onClick={copy}>{message==='Copied'?'✓ Copied':'Copy BPM'}</button>
      <button type="button" className="tap-action" aria-pressed={click} onClick={toggle}>Click: {click?'On':'Off'}</button>
      <button type="button" className="tap-action" onClick={reset}>Reset</button>
      <span role="status">{message!=='Copied'&&message} {message.endsWith(':')&&<input data-clarity-mask="true" aria-label="BPM to copy" readOnly size={6} value={value} onFocus={e=>e.target.select()}/>}</span>
    </div>
  </section>
}
