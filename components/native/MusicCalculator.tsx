'use client'
import {useEffect,useRef,useState} from 'react'
import {PrintButton, StudioSheet} from './StudioSheet'

const defaults = {bars:'4',meter:'4',bpm:'120',seconds:'8',source:'100',target:'120',duration:'30',rate:'48000',frames:'480',ms:'1',mode:'forward'}
type Key = keyof typeof defaults
const labels = {bars:'Bars',bpm:'Tempo (BPM)',seconds:'Exact length (seconds)',source:'Original BPM',target:'Target BPM',duration:'Original duration (seconds)',frames:'Frames per channel',ms:'Milliseconds'}
type Numeric = keyof typeof labels
function error(key:Numeric,raw:string){
  const integer = key==='bars'||key==='frames'
  const min = key==='frames'||key==='ms'?0:integer?1:0.001
  const max = key==='frames'?10000000000:key==='ms'?100000000:key==='bars'?100000:key==='seconds'||key==='duration'?86400:1000
  const v=Number(raw)
  if(!(integer?/^\d+$/:/^(?:\d+(?:\.\d*)?|\.\d+)$/).test(raw.trim()) || !Number.isFinite(v)||v<min||v>max)
    return `Enter a ${integer?'whole ':''}number from ${min} to ${max}.`
}
function fmt(n:number,digits=2){
  if(n!==0 && Math.abs(n)<10**-digits) return Number(n.toPrecision(5)).toString()
  return String(Number(n.toFixed(digits)))
}
const signed=(n:number,digits=2)=>(n>0?'+':'')+fmt(n,digits)
function CopyValue({value,hz,echoing,onAudition}:{value:string,hz?:string,echoing?:boolean,onAudition?:()=>void}){
  const [status,setStatus]=useState('')
  const timer=useRef(0), version=useRef(0)
  useEffect(()=>{
    setStatus('')
    return ()=>{version.current++;clearTimeout(timer.current)}
  },[value])
  async function copy(){
    onAudition?.()
    const id=++version.current
    clearTimeout(timer.current)
    try{
      await navigator.clipboard.writeText(value)
      if(id!==version.current)return
      setStatus('Copied')
      timer.current=window.setTimeout(()=>setStatus(''),1400)
    }catch{if(id===version.current)setStatus('Copy failed. Select the value manually.')}
  }
  const copied=status==='Copied'
  const label=hz?`${value} ms · ${hz} Hz LFO`:value
  return <><button type="button" className={`calc-copy-btn${copied?' calc-copied':''}${echoing?' is-echoing':''}`}
    title={hz?`${hz} Hz LFO · Click to copy ${value} ms`:undefined}
    aria-label={`${copied?'Copied':'Copy'} ${label}`} onClick={copy}>
    <strong>{value}</strong>
    {hz&&<small className="calc-cell-hz">{hz} Hz</small>}
    {copied&&<span className="calc-copied-badge" aria-hidden="true">Copied</span>}
  </button>{status&&!copied&&<small role="alert">{status}</small>}</>
}
function Delay({bpm,activeCellKey,onAudition}:{bpm:number,activeCellKey?:string,onAudition?:(ms:number,label:string,cellKey:string)=>void}){
  const quarter=60000/bpm
  return <div className="ss-scroll"><table aria-label={onAudition?undefined:'Delay and LFO times by note'}>{onAudition&&<caption>Delay time (ms)</caption>}<thead><tr>{['Note','Straight','Dotted','Triplet'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{[1,2,4,8,16,32].map(d=>{const straight=4*quarter/d;return <tr key={d}><th scope="row">{d===1?'Whole':`1/${d}`}</th>{[straight,straight*1.5,straight*2/3].map((n,i)=>{
      const hz=n>0?(1000/n).toFixed(2):'0.00'
      const cellKey=`${d}-${i}`, formatted=fmt(n)
      if(!onAudition)return <td key={i}>{formatted} ms<br/>{hz} Hz</td>
      return <td className="calc-copy-cell" key={i}><CopyValue value={formatted} hz={hz}
        echoing={activeCellKey===cellKey} onAudition={()=>onAudition(n,`${formatted} ms`,cellKey)}/></td>
    })}</tr>})}</tbody></table></div>
}
function Result({rows}:{rows:string[][]}){
  return <dl className="ss-flow">{rows.map(([key,value])=><div className="ss-repel" key={key}><dt>{key}</dt><dd><CopyValue value={value}/></dd></div>)}</dl>
}
function results(path:string,v:typeof defaults):[string,string][] {
  const reverse=v.mode==='reverse'
  if(path==='/loop-length-calculator/'){
    const beats=+v.bars * +v.meter
    return [[reverse?'Tempo':'Loop length',reverse?fmt(60*beats/+v.seconds,6)+' BPM':fmt(60*beats/+v.bpm,6)+' s'],['Total beats',String(beats)],['Beat unit',v.meter==='2'?'Dotted quarter':'Quarter note']]
  }
  if(path==='/tempo-change-calculator/'){
    const ratio=+v.target/+v.source
    return [['Playback rate',fmt(ratio,6)+'x'],['Speed change',signed((ratio-1)*100)+'%'],['Target duration',fmt(+v.duration/ratio,6)+' s'],['Share of original length',fmt(100/ratio)+'%'],['Pitch (varispeed only)',signed(12*Math.log2(ratio))+' st']]
  }
  if(!reverse)return [['Duration',fmt(+v.frames*1000/+v.rate,8)+' ms']]
  const exact=+v.ms * +v.rate/1000
  const nearest=Math.round(exact)
  const delta=nearest-exact
  return [['Exact frames',fmt(exact,10)],['Nearest whole frame',String(nearest)],['Rounding error',signed(delta,8)+' frames'],['Timing error',signed(delta*1000/+v.rate,8)+' ms']]
}
export default function MusicCalculator({path}:{path:string}){
  const [v,set]=useState(defaults)
  const delay=path==='/bpm-to-ms/'
  const [hearEcho,setHearEcho]=useState(true)
  const [echoLabel,setEchoLabel]=useState('')
  const [activeCellKey,setActiveCellKey]=useState('')
  const echoCtx=useRef<AudioContext|null>(null)
  const echoNodes=useRef(new Set<AudioScheduledSourceNode>())
  const echoEffects=useRef(new Set<AudioNode>())
  const echoTimer=useRef(0), mounted=useRef(false)

  function clearEchoStatus(){
    echoTimer.current=0
    if(mounted.current){
      setEchoLabel('')
      setActiveCellKey('')
    }
  }
  function stopEcho(){
    clearTimeout(echoTimer.current)
    for(const node of echoNodes.current){
      node.onended=null
      try{node.stop()}catch{/* Source may not have started. */}
      node.disconnect()
    }
    echoNodes.current.clear()
    for(const effect of echoEffects.current)effect.disconnect()
    echoEffects.current.clear()
    clearEchoStatus()
  }
  function closeEchoCtx(){
    stopEcho()
    const ctx=echoCtx.current
    echoCtx.current=null
    if(ctx && ctx.state!=='closed')void ctx.close().catch(()=>{})
  }
  useEffect(()=>{
    if(!delay)return
    mounted.current=true
    function visibility(){if(document.hidden)stopEcho()}
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('pagehide',closeEchoCtx)
    return ()=>{
      mounted.current=false
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('pagehide',closeEchoCtx)
      closeEchoCtx()
    }
  },[delay])
  function toggleEcho(){
    if(hearEcho)stopEcho()
    setHearEcho(!hearEcho)
  }
  function playEcho(ms:number,label:string,cellKey:string){
    if(!hearEcho || !delay)return
    stopEcho()
    try{
      const ctx=echoCtx.current ??= new AudioContext()
      const burst=new Set<AudioScheduledSourceNode>()
      echoNodes.current=burst
      if(ctx.state==='suspended')void ctx.resume().catch(()=>{
        if(echoCtx.current===ctx && echoNodes.current===burst)closeEchoCtx()
      })
      const now=ctx.currentTime, dtSec=Math.min(2.4,Math.max(0.025,ms/1000))
      const peaks=[0.20,0.125,0.075,0.044,0.024], pans=[0,-0.45,0.45,-0.35,0.35]
      for(let k=0;k<=4;k++){
        const t=now+0.01+k*dtSec
        const filter=ctx.createBiquadFilter(), envelope=ctx.createGain(), octave=ctx.createGain()
        const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null
        const effects:AudioNode[]=[filter,envelope,octave]
        if(pan)effects.push(pan)
        for(const effect of effects)echoEffects.current.add(effect)
        octave.gain.value=0.25
        octave.connect(filter)
        filter.type='lowpass'
        filter.frequency.value=2800*0.72**k
        filter.connect(envelope)
        envelope.gain.setValueAtTime(0,t)
        envelope.gain.linearRampToValueAtTime(peaks[k],t+0.003)
        envelope.gain.exponentialRampToValueAtTime(0.00001,t+0.22)
        if(pan){
          pan.pan.value=pans[k]
          envelope.connect(pan)
          pan.connect(ctx.destination)
        }else envelope.connect(ctx.destination)
        let remaining=2
        for(const high of [false,true]){
          const osc=ctx.createOscillator()
          burst.add(osc)
          osc.type=high?'sine':'triangle'
          osc.frequency.value=high?880:440
          osc.connect(high?octave:filter)
          osc.onended=()=>{
            osc.disconnect()
            burst.delete(osc)
            if(--remaining===0){
              for(const effect of effects){
                effect.disconnect()
                echoEffects.current.delete(effect)
              }
            }
          }
          osc.start(t)
          osc.stop(t+0.23)
        }
      }
      setEchoLabel(label)
      setActiveCellKey(cellKey)
      echoTimer.current=window.setTimeout(clearEchoStatus,Math.min(2400,dtSec*4000+300))
    }catch{closeEchoCtx()} // Clipboard still works without Web Audio.
  }

  const reverse=v.mode==='reverse', loop=path==='/loop-length-calculator/',samples=path==='/samples-to-ms/'
  useEffect(()=>{
    if(loop && window.location.hash==='#four-bar-example'){
      set({...defaults,mode:'reverse',meter:'4',bars:'4',seconds:'7.5294'})
    }
  },[loop])
  const fields:Numeric[]=loop?['bars',reverse?'seconds':'bpm']:samples?[reverse?'ms':'frames']:path==='/bpm-to-ms/'?['bpm']:['source','target','duration']
  const invalid=fields.some(k=>error(k,v[k]))
  const rows=invalid||delay?[]:results(path,v)
  const inputs:[string,string][]=fields.map(k=>[labels[k],v[k]])
  if(loop)inputs.push(['Time signature',v.meter==='2'?'6/8':v.meter+'/4'])
  if(samples)inputs.push(['Sample rate',v.rate+' Hz'])
  const title=delay?'Delay & LFO times':loop?'Loop length & tempo':samples?'Samples & milliseconds':'Tempo change'
  const update=(key:Key,value:string)=>set(prev=>({...prev,[key]:value}))
  function choose(key:Key,label:string,options:string[][]){return <label className="ss-field-control">{label}<select value={v[key]} onChange={e=>update(key,e.target.value)}>{options.map(([value,text])=><option value={value} key={value}>{text}</option>)}</select></label>}
  return <div className="musicCalc ss-switcher" data-clarity-mask="true">
    <div className="ss-flow">
      {(loop||samples)&&choose('mode','Calculate',[['forward',loop?'Loop length':'Frames to milliseconds'],['reverse',loop?'Tempo from length':'Milliseconds to frames']])}
      {loop&&choose('meter','Time signature',[['4','4/4 · 4 quarter notes'],['3','3/4 · 3 quarter notes'],['2','6/8 · 2 dotted quarters']])}
      {samples&&choose('rate','Sample rate',[44100,48000,88200,96000,192000].map(h=>[String(h),h+' Hz']))}
      {fields.map(k=>{const message=error(k,v[k]);return <div key={k}><label className="ss-field-control">{k==='bpm'&&!loop?'Quarter-note BPM':labels[k]}<input type="text" autoComplete="off" inputMode={k==='frames'||k==='bars'?'numeric':'decimal'} value={v[k]} onChange={e=>update(k,e.target.value)} aria-invalid={!!message} aria-describedby={message?k+'-error':undefined}/></label>{message&&<p id={k+'-error'} role="alert">{message}</p>}</div>})}
      {delay&&<div className="calc-echo-panel">
        <button type="button" className="tap-action calc-echo-toggle" aria-pressed={hearEcho} onClick={toggleEcho}>
          <span className="calc-echo-led" aria-hidden="true"/>
          Hear Echo: {hearEcho ? 'On' : 'Off'}
        </button>
        <p className="calc-echo-hint">{hearEcho ? 'Click any delay cell to copy & audition 4 echoes.' : 'Silent copy mode.'}</p>
        {echoLabel && <div className="calc-echo-live" role="status"><span>Echoing {echoLabel}</span><button type="button" className="calc-echo-stop" onClick={stopEcho}>Stop</button></div>}
      </div>}
      <button className="ss-secondary" type="button" onClick={()=>{if(delay)stopEcho();set(defaults)}}>Reset defaults</button>
      <PrintButton disabled={invalid}/>
    </div>
    <div aria-live="polite" aria-atomic="true" className="musicResult">{invalid? 'Check the highlighted fields to see your result.':delay?<Delay bpm={+v.bpm} activeCellKey={activeCellKey} onAudition={playEcho}/>:<Result rows={rows}/>}</div>
    <StudioSheet title={title} fields={invalid?[]:[...inputs,...rows]}>
      {invalid?<p>Check your inputs before printing.</p>:delay&&<Delay bpm={+v.bpm}/>}
    </StudioSheet>
  </div>
}
