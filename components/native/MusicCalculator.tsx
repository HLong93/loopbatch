'use client'
import {useEffect,useRef,useState} from 'react'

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
function CopyValue({value,hz}:{value:string,hz?:string}){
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
  const label=hz?`${value} ms · ${hz} Hz LFO`:value
  return <><button type="button" className={copied?'calc-copy-btn calc-copied':'calc-copy-btn'}
    title={hz?`${hz} Hz LFO · Click to copy ${value} ms`:undefined}
    aria-label={`${copied?'Copied':'Copy'} ${label}`} onClick={copy}>
    <strong>{value}</strong>
    {hz&&<small className="calc-cell-hz">{hz} Hz</small>}
    {copied&&<span className="calc-copied-badge" aria-hidden="true">Copied</span>}
  </button>{status&&!copied&&<small role="alert">{status}</small>}</>
}
function Delay({bpm}:{bpm:number}){
  const quarter=60000/bpm
  return <div className="ss-scroll"><table><caption>Delay time (ms)</caption><thead><tr>{['Note','Straight','Dotted','Triplet'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{[1,2,4,8,16,32].map(d=>{const straight=4*quarter/d;return <tr key={d}><th scope="row">{d===1?'Whole':`1/${d}`}</th>{[straight,straight*1.5,straight*2/3].map((n,i)=>{
      const hz=n>0?(1000/n).toFixed(2):'0.00'
      return <td className="calc-copy-cell" key={i}><CopyValue value={fmt(n)} hz={hz}/></td>
    })}</tr>})}</tbody></table></div>
}
function Result({rows}:{rows:string[][]}){
  return <dl className="ss-flow">{rows.map(([key,value])=><div className="ss-repel" key={key}><dt>{key}</dt><dd><CopyValue value={value}/></dd></div>)}</dl>
}
function results(path:string,v:typeof defaults){
  const reverse=v.mode==='reverse'
  if(path==='/bpm-to-ms/')return <Delay bpm={+v.bpm}/>
  if(path==='/loop-length-calculator/'){
    const beats=+v.bars * +v.meter
    return <Result rows={[[reverse?'Tempo':'Loop length',reverse?fmt(60*beats/+v.seconds,6)+' BPM':fmt(60*beats/+v.bpm,6)+' s'],['Total beats',String(beats)],['Beat unit',v.meter==='2'?'Dotted quarter':'Quarter note']]}/>
  }
  if(path==='/tempo-change-calculator/'){
    const ratio=+v.target/+v.source
    return <Result rows={[[ 'Playback rate',fmt(ratio,6)+'x'],['Speed change',signed((ratio-1)*100)+'%'],['Target duration',fmt(+v.duration/ratio,6)+' s'],['Share of original length',fmt(100/ratio)+'%'],['Pitch (varispeed only)',signed(12*Math.log2(ratio))+' st']]}/>
  }
  if(!reverse)return <Result rows={[[ 'Duration',fmt(+v.frames*1000/+v.rate,8)+' ms']]}/>
  const exact=+v.ms * +v.rate/1000
  const nearest=Math.round(exact)
  const delta=nearest-exact
  return <Result rows={[[ 'Exact frames',fmt(exact,10)],['Nearest whole frame',String(nearest)],['Rounding error',signed(delta,8)+' frames'],['Timing error',signed(delta*1000/+v.rate,8)+' ms']]}/>
}
export default function MusicCalculator({path}:{path:string}){
  const [v,set]=useState(defaults)
  const reverse=v.mode==='reverse', loop=path==='/loop-length-calculator/',samples=path==='/samples-to-ms/'
  useEffect(()=>{
    if(loop && window.location.hash==='#four-bar-example'){
      set({...defaults,mode:'reverse',meter:'4',bars:'4',seconds:'7.5294'})
    }
  },[loop])
  const fields:Numeric[]=loop?['bars',reverse?'seconds':'bpm']:samples?[reverse?'ms':'frames']:path==='/bpm-to-ms/'?['bpm']:['source','target','duration']
  const update=(key:Key,value:string)=>set(prev=>({...prev,[key]:value}))
  function choose(key:Key,label:string,options:string[][]){return <label className="ss-field-control">{label}<select value={v[key]} onChange={e=>update(key,e.target.value)}>{options.map(([value,text])=><option value={value} key={value}>{text}</option>)}</select></label>}
  return <div className="musicCalc ss-switcher" data-clarity-mask="true">
    <div className="ss-flow">
      {(loop||samples)&&choose('mode','Calculate',[['forward',loop?'Loop length':'Frames to milliseconds'],['reverse',loop?'Tempo from length':'Milliseconds to frames']])}
      {loop&&choose('meter','Time signature',[['4','4/4 · 4 quarter notes'],['3','3/4 · 3 quarter notes'],['2','6/8 · 2 dotted quarters']])}
      {samples&&choose('rate','Sample rate',[44100,48000,88200,96000,192000].map(h=>[String(h),h+' Hz']))}
      {fields.map(k=>{const message=error(k,v[k]);return <div key={k}><label className="ss-field-control">{k==='bpm'&&!loop?'Quarter-note BPM':labels[k]}<input type="text" autoComplete="off" inputMode={k==='frames'||k==='bars'?'numeric':'decimal'} value={v[k]} onChange={e=>update(k,e.target.value)} aria-invalid={!!message} aria-describedby={message?k+'-error':undefined}/></label>{message&&<p id={k+'-error'} role="alert">{message}</p>}</div>})}
      <button className="ss-secondary" type="button" onClick={()=>set(defaults)}>Reset defaults</button>
    </div>
    <div aria-live="polite" aria-atomic="true" className="musicResult">{fields.some(k=>error(k,v[k]))? 'Check the highlighted fields to see your result.':results(path,v)}</div>
  </div>
}
