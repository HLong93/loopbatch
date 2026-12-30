'use client'
import {useEffect,useRef,useState} from 'react'
import {
  calculateTempoChange,
  editorFieldOptions,
  stretchModeOptions,
  tempoChangeDefaults,
  validateTempoChangeField,
  type TempoChangeField,
  type TempoChangeInput,
  type TempoEditorField,
  type TempoStretchMode,
} from '@/lib/tempo-change'
import {PrintButton, StudioSheet} from './StudioSheet'

const defaults = {bars:'4',meter:'4',bpm:'120',seconds:'8',rate:'48000',frames:'480',ms:'1',mode:'forward'}
type Key = keyof typeof defaults
const labels = {bars:'Bars',bpm:'Tempo (BPM)',seconds:'Exact length (seconds)',frames:'Frames per channel',ms:'Milliseconds'}
type Numeric = keyof typeof labels

const tempoLabels: Record<TempoChangeField, string> = {
  source: 'Original BPM',
  target: 'Target BPM',
  duration: 'Clip length (seconds)',
}

function error(key:Numeric,raw:string){
  const integer = key==='bars'||key==='frames'
  const min = key==='frames'||key==='ms'?0:integer?1:0.001
  const max = key==='frames'?10000000000:key==='ms'?100000000:key==='bars'?100000:key==='seconds'?86400:1000
  const v=Number(raw)
  if(!(integer?/^\d+$/:/^(?:\d+(?:\.\d*)?|\.\d+)$/).test(raw.trim()) || !Number.isFinite(v)||v<min||v>max)
    return `Enter a ${integer?'whole ':''}number from ${min} to ${max}.`
}
function fmt(n:number,digits=2){
  if(n!==0 && Math.abs(n)<10**-digits) return Number(n.toPrecision(5)).toString()
  return String(Number(n.toFixed(digits)))
}
const signed=(n:number,digits=2)=>(n>0?'+':'')+fmt(n,digits)

function CopyValue({value, secondary = false}:{value:string; secondary?:boolean}){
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
  return <span className="calc-copy-wrap"><button type="button" className={`calc-copy-btn${secondary?' calc-copy-secondary':''}${copied?' calc-copied':''}`}
    aria-label={`${copied?'Copied':'Copy'} ${value}`} onClick={copy}>
    <strong>{value}</strong>
    {copied&&<span className="calc-copied-badge" aria-hidden="true">Copied</span>}
  </button>{status&&!copied&&<small role="alert">{status}</small>}</span>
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
  if(!reverse)return [['Duration',fmt(+v.frames*1000/+v.rate,8)+' ms']]
  const exact=+v.ms * +v.rate/1000
  const nearest=Math.round(exact)
  const delta=nearest-exact
  return [['Exact frames',fmt(exact,10)],['Nearest whole frame',String(nearest)],['Rounding error',signed(delta,8)+' frames'],['Timing error',signed(delta*1000/+v.rate,8)+' ms']]
}

function TempoChangeCalculator(){
  const [input, setInput] = useState<TempoChangeInput>(tempoChangeDefaults)
  const fieldErrors: Record<TempoChangeField, string | undefined> = {
    source: validateTempoChangeField('source', input.source),
    target: validateTempoChangeField('target', input.target),
    duration: validateTempoChangeField('duration', input.duration),
  }
  const result = calculateTempoChange(input)
  const invalid = !result

  const updateField = (key: TempoChangeField, value: string) => setInput(prev => ({ ...prev, [key]: value }))
  const setEditorField = (editorField: TempoEditorField) => setInput(prev => ({ ...prev, editorField }))
  const setStretchMode = (stretchMode: TempoStretchMode) => setInput(prev => ({ ...prev, stretchMode }))

  const editorLabel = editorFieldOptions.find(opt => opt.value === input.editorField)?.label ?? 'Playback rate'
  const stretchLabel = stretchModeOptions.find(opt => opt.value === input.stretchMode)?.label ?? 'Pitch-preserving'

  const sheetFields: [string, string][] = result
    ? [
        [tempoLabels.source, input.source.trim()],
        [tempoLabels.target, input.target.trim()],
        [tempoLabels.duration, input.duration.trim()],
        ['Editor field', editorLabel],
        ['Stretch mode', stretchLabel],
        ...result.rows.map(row => [row.label, row.secondary ? `${row.value} (${row.secondary})` : row.value] as [string, string]),
      ]
    : []

  function renderField(key: TempoChangeField) {
    const message = fieldErrors[key]
    return <div className="tempoCalc-field" key={key}>
      <label className="ss-field-control">{tempoLabels[key]}
        <input
          type="text"
          autoComplete="off"
          inputMode="decimal"
          value={input[key]}
          onChange={e => updateField(key, e.target.value)}
          aria-invalid={!!message}
          aria-describedby={message ? `${key}-error` : undefined}
        />
      </label>
      {message && <p id={`${key}-error`} className="tempoCalc-error" role="alert">{message}</p>}
    </div>
  }

  return <div className="musicCalc tempoCalc" data-clarity-mask="true">
    <div className="tempoCalc-deck">
      <div className="tempoCalc-controls">
        <div className="tempoCalc-bpm-pair">
          {renderField('source')}
          {renderField('target')}
        </div>
        {renderField('duration')}

        <fieldset className="tempoCalc-group">
          <legend>Editor field to highlight</legend>
          <div className="tempo-seg" role="group" aria-label="Editor field">
            {editorFieldOptions.map(opt => (
              <button
                key={opt.value}
                type="button"
                className="tempo-seg-btn"
                aria-pressed={input.editorField === opt.value}
                onClick={() => setEditorField(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="tempoCalc-group">
          <legend>Stretch mode</legend>
          <div className="tempo-seg" role="group" aria-label="Stretch mode">
            {stretchModeOptions.map(opt => (
              <button
                key={opt.value}
                type="button"
                className="tempo-seg-btn"
                aria-pressed={input.stretchMode === opt.value}
                onClick={() => setStretchMode(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="tempoCalc-actions">
          <button className="ss-secondary" type="button" onClick={() => setInput(tempoChangeDefaults)}>Reset defaults</button>
          <PrintButton disabled={invalid} />
        </div>
      </div>

      <div aria-live="polite" aria-atomic="true" className="musicResult tempoCalc-oled">
        {result ? <>
          <div className="tempoCalc-oled-head">
            <span className="tempoCalc-oled-route">{input.source.trim()} → {input.target.trim()} BPM</span>
            <span className={`tempoCalc-mode-pill${input.stretchMode === 'varispeed' ? ' is-varispeed' : ''}`}>
              {stretchLabel}
            </span>
          </div>
          <dl className="tempoCalc-rows">
            {result.rows.map(row => (
              <div
                key={row.id}
                className="tempoCalc-row"
                data-row-id={row.id}
                data-highlighted={row.highlighted ? 'true' : undefined}
              >
                <dt>
                  <span className="tempoCalc-row-label">{row.label}</span>
                  {row.highlighted && <span className="tempoCalc-enter-badge">Enter in editor</span>}
                </dt>
                <dd className="tempoCalc-row-values">
                  <CopyValue value={row.value} />
                  {row.secondary && <CopyValue value={row.secondary} secondary />}
                </dd>
              </div>
            ))}
          </dl>
          <p className="tempoCalc-oled-foot">Click any readout to copy for your DAW or audio editor.</p>
        </> : (
          <div className="tempoCalc-invalid-state">
            <strong>No result</strong>
            <p>Enter positive values above 0 for original BPM, target BPM and clip length.</p>
          </div>
        )}
      </div>
    </div>

    <aside className="tempo-handoff" aria-label="Next studio steps">
      <div className="tempo-handoff-detect">
        <span>Don’t know the original BPM?</span>
        <a href="/bpm-key-detector/">Detect BPM &amp; key locally →</a>
      </div>
      <div className="tempo-handoff-card">
        <p className="tempo-handoff-copy">
          Renaming keeps your audio speed unchanged. Free up to 3 loops; Pro is $4.99 one-time for up to 50 loops per batch.
        </p>
        <div className="tempo-handoff-actions">
          <a href="/batch/" className="tempo-handoff-cta">Check and rename my loops</a>
          <a href="/pricing/" className="tempo-handoff-pricing">Compare Free vs Pro</a>
        </div>
      </div>
    </aside>

    <StudioSheet title="Tempo change" fields={sheetFields}>
      {invalid && <p>Check your inputs before printing.</p>}
    </StudioSheet>
  </div>
}

export default function MusicCalculator({path}:{path:string}){
  const [v,set]=useState(defaults)
  const reverse=v.mode==='reverse', loop=path==='/loop-length-calculator/',samples=path==='/samples-to-ms/'
  useEffect(()=>{
    if(loop && window.location.hash==='#four-bar-example'){
      set({...defaults,mode:'reverse',meter:'4',bars:'4',seconds:'7.5294'})
    }
  },[loop])

  if(path==='/tempo-change-calculator/') return <TempoChangeCalculator/>

  const fields:Numeric[]=loop?['bars',reverse?'seconds':'bpm']:samples?[reverse?'ms':'frames']:['bars','bpm']
  const invalid=fields.some(k=>error(k,v[k]))
  const rows=invalid?[]:results(path,v)
  const inputs:[string,string][]=fields.map(k=>[labels[k],v[k]])
  if(loop)inputs.push(['Time signature',v.meter==='2'?'6/8':v.meter+'/4'])
  if(samples)inputs.push(['Sample rate',v.rate+' Hz'])
  const title=loop?'Loop length & tempo':'Samples & milliseconds'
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
    <div className="musicResult-col">
      <div aria-live="polite" aria-atomic="true" className="musicResult">{invalid? 'Check the highlighted fields to see your result.':<Result rows={rows}/>}</div>
      {loop && <p className="calc-context-link">Need to change a loop’s tempo? <a href="/tempo-change-calculator/">Calculate playback rate, speed % and new duration →</a></p>}
    </div>
    <StudioSheet title={title} fields={invalid?[]:[...inputs,...rows]}>
      {invalid&&<p>Check your inputs before printing.</p>}
    </StudioSheet>
  </div>
}
