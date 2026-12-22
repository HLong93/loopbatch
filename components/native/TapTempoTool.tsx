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
  const clearCopy = useCallback(()=>{ revision.current++; setMessage('') },[])
  const tap = useCallback(()=>{
    const next = advance(current.current,performance.now())
    if(next===current.current) return
    current.current=next
    clearCopy()
    setRound(next)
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
  const value=bpm===null?'':String(Math.round(bpm*scale*10)/10)
  async function copy(){
    const id=++revision.current
    try{await navigator.clipboard.writeText(value);if(id===revision.current)setMessage('Copied')}
    catch{if(id===revision.current)setMessage('Select and copy:')}
  }
  return <section data-clarity-mask="true" id="tool" aria-label="Tap tempo BPM counter" className="ss-flow tempoCounter">
    <div className="ss-grid" data-cols="2">
      <div className="ss-flow" role="status" aria-atomic="true">
        <div className="tempoRead"><strong data-tool-output="bpm">{value||'—'}</strong> BPM</div>
        <strong>{round.count} {round.count===1?'tap':'taps'} {timing && ` · ${timing}`}</strong>
        <span>{stability || (round.count===1?'Tap again for BPM.':'Stability after four taps.')}</span>
      </div>
      <button type="button" ref={pad} className="tempoPad" aria-keyshortcuts="Space" onPointerDown={e=>{if(e.isPrimary && e.button===0)tap()}} onClick={e=>{if(e.detail===0)tap()}}>
        <span aria-hidden="true" className="beatLights">{[0,1,2,3].map(i=><i key={i} data-lit={(round.count-1)%4===i}/>)}</span>
        <strong>Tap the beat</strong><span>or press Space</span>
      </button>
    </div>
    <div className="ss-cluster">
      <div role="group" aria-label="Tempo scale" className="ss-cluster">
        {(['Half','As tapped','Double'] as const).map((label,i)=>{
          const factor=[.5,1,2][i]
          return <button key={label} aria-pressed={factor===scale} disabled={!value} onClick={()=>{clearCopy();setScale(factor)}}>{label}</button>
        })}
      </div>
      <button disabled={!value} onClick={copy}>Copy BPM</button>
      <button onClick={reset}>Reset</button>
      <span role="status">{message} {message.endsWith(':')&&<input data-clarity-mask="true" aria-label="BPM to copy" readOnly size={6} value={value} onFocus={e=>e.target.select()}/>}</span>
    </div>
  </section>
}
