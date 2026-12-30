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
function CopyValue({value}:{value:string}){
  const [status,setStatus]=useState('')
  const timer=useRef(0), version=useRef(0)
  useEffect(()=>{
    setStatus('')
    return ()=>{version.current++;clearTimeout(timer.current)}
  },[value])
  async function copy(){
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
  return <><button type="button" className={`calc-copy-btn${copied?' calc-copied':''}`}
    aria-label={`${copied?'Copied':'Copy'} ${value}`} onClick={copy}>
    <strong>{value}</strong>
    {copied&&<span className="calc-copied-badge" aria-hidden="true">Copied</span>}
  </button>{status&&!copied&&<small role="alert">{status}</small>}</>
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
  const reverse=v.mode==='reverse', loop=path==='/loop-length-calculator/',samples=path==='/samples-to-ms/'
  useEffect(()=>{
    if(loop && window.location.hash==='#four-bar-example'){
      set({...defaults,mode:'reverse',meter:'4',bars:'4',seconds:'7.5294'})
    }
  },[loop])
  const fields:Numeric[]=loop?['bars',reverse?'seconds':'bpm']:samples?[reverse?'ms':'frames']:['source','target','duration']
  const invalid=fields.some(k=>error(k,v[k]))
  const rows=invalid?[]:results(path,v)
  const inputs:[string,string][]=fields.map(k=>[labels[k],v[k]])
  if(loop)inputs.push(['Time signature',v.meter==='2'?'6/8':v.meter+'/4'])
  if(samples)inputs.push(['Sample rate',v.rate+' Hz'])
  const title=loop?'Loop length & tempo':samples?'Samples & milliseconds':'Tempo change'
  const update=(key:Key,value:string)=>set(prev=>({...prev,[key]:value}))
  function choose(key:Key,label:string,options:string[][]){return <label className="ss-field-control">{label}<select value={v[key]} onChange={e=>update(key,e.target.value)}>{options.map(([value,text])=><option value={value} key={value}>{text}</option>)}</select></label>}
  return <div className="musicCalc ss-switcher" data-clarity-mask="true">
    <div className="ss-flow">
      {(loop||samples)&&choose('mode','Calculate',[['forward',loop?'Loop length':'Frames to milliseconds'],['reverse',loop?'Tempo from length':'Milliseconds to frames']])}
      {loop&&choose('meter','Time signature',[['4','4/4 · 4 quarter notes'],['3','3/4 · 3 quarter notes'],['2','6/8 · 2 dotted quarters']])}
      {samples&&choose('rate','Sample rate',[44100,48000,88200,96000,192000].map(h=>[String(h),h+' Hz']))}
      {fields.map(k=>{const message=error(k,v[k]);return <div key={k}><label className="ss-field-control">{labels[k]}<input type="text" autoComplete="off" inputMode={k==='frames'||k==='bars'?'numeric':'decimal'} value={v[k]} onChange={e=>update(k,e.target.value)} aria-invalid={!!message} aria-describedby={message?k+'-error':undefined}/></label>{message&&<p id={k+'-error'} role="alert">{message}</p>}</div>})}
      <button className="ss-secondary" type="button" onClick={()=>set(defaults)}>Reset defaults</button>
      <PrintButton disabled={invalid}/>
    </div>
    <div aria-live="polite" aria-atomic="true" className="musicResult">{invalid? 'Check the highlighted fields to see your result.':<Result rows={rows}/>}</div>
    <StudioSheet title={title} fields={invalid?[]:[...inputs,...rows]}>
      {invalid&&<p>Check your inputs before printing.</p>}
    </StudioSheet>
  </div>
}
