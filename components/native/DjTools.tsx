'use client'

import {useMemo, useState} from 'react'
import {keys} from '@/lib/key'
import {transition} from '@/lib/mix-tools'
import {advice, maxNames, previewNames, severity, warnings, type NamingStyle} from '@/lib/pack-audit'
import './mix-tools.css'

const wheel = [...keys].sort((a,b) => Number(b.m) - Number(a.m) || parseInt(a.camelot) - parseInt(b.camelot))
const energyTips = {
  Lift: 'Bring B back up to its original tempo after the handoff.',
  'Ease down': 'Let B settle into its slower groove after A fades.',
  Hold: 'Keep the tempo steady. Use the arrangement to change the intensity.',
}

function percent(n: number) {
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
}

export function TransitionPlanner() {
  const [a,setA] = useState({bpm:'120',key:'8A'})
  const [b,setB] = useState({bpm:'126',key:'9A'})
  const plan = transition(Number(a.bpm),a.key,Number(b.bpm),b.key)
  return <div className="tool-workbench mix-sheet">
    <div className="mix-options loop-fields">
      {([['Track A',a,setA],['Track B',b,setB]] as const).map(([name,track,update]) =>
        <div className="dj-deck" key={name}>
          <label>{name} · BPM<input type="number" min="1" max="400" step="any" value={track.bpm}
            onChange={e => update({...track,bpm:e.target.value})}/></label>
          <label>{name} · Camelot<select value={track.key} onChange={e => update({...track,key:e.target.value})}>
            {wheel.map(k => <option key={k.camelot} value={k.camelot}>{k.camelot} · {k.key}</option>)}
          </select></label>
        </div>
      )}
    </div>
    <button type="button" onClick={() => {setA(b);setB(a)}}>Swap tracks</button>
    <output aria-live="polite">{plan ? <>
      <strong>Pitch B to match A: {percent(plan.pitchB)} · {a.bpm} BPM</strong>
      <span>Or adjust A to B instead: {percent(plan.pitchA)} · {b.bpm} BPM</span>
      <span>{a.key} → {b.key} · {plan.match}. {plan.match === 'Check by ear' ? 'Try a drum break to avoid overlapping melodies.' : 'Try a longer blend with key lock on.'}</span>
      <span>{plan.energy} · {energyTips[plan.energy]}</span>
      {Math.abs(plan.pitchB) > 8 && <span>Beyond a ±8% fader. Check the beat grid and pitch range before mixing.</span>}
    </> : 'Enter a BPM from 1 to 400 for both tracks.'}</output>
    <a href="/batch/">Check the BPM of your audio files in Batch →</a>
  </div>
}

const styles = {Live:'Ableton Live',FL:'FL Studio',Rekordbox:'Rekordbox'}
const examples = 'Bass_124BPM_8A.wav\nPad_90BPM_Cm.mp3\nKick_02.wav'
const messages = {...advice,...warnings}
const labels = {pass:'Pass',warn:'Review',error:'Fix'}

export function NamingValidator() {
  const [style,setStyle] = useState<NamingStyle>('Live')
  const [text,setText] = useState('')
  const result = useMemo(() => previewNames(text,style),[text,style])
  return <div className="tool-workbench mix-sheet" data-clarity-mask="true">
    <div className="mix-options pulse-options" role="group" aria-label="Filename preview style">
      {(Object.keys(styles) as NamingStyle[]).map(id => <button key={id} type="button" aria-pressed={id === style}
        onClick={() => setStyle(id)}>{styles[id]}</button>)}
    </div>
    <label>Filenames · one per line, up to {maxNames}
      <textarea rows={4} value={text} placeholder={examples} onChange={e => setText(e.target.value)}
        spellCheck={false} autoComplete="off" autoCapitalize="off" aria-invalid={!result}/>
    </label>
    <button type="button" onClick={() => setText(text ? '' : examples)}>{text ? 'Clear list' : 'Try example names'}</button>
    <output>{!result ? 'Split your list into batches of up to 500 names and 300,000 characters.' : result.rows.length
      ? `${styles[style]} · ${result.counts.pass} passed · ${result.counts.warn} to review · ${result.counts.error} to fix`
      : 'Paste names only. No files are opened, uploaded or renamed.'}</output>
    <a href="/batch/">Check actual audio BPM in Batch →</a>
    {result && result.rows.length > 0 && <ol className="dj-previews">{result.rows.map(row =>
      <li key={row.row}>
        <strong>{row.row} · {labels[severity(row)]}</strong> <bdi>{row.original}</bdi>
        {row.suggested && <div>→ <bdi>{row.suggested}</bdi></div>}
        {row.issues.map(code => <div key={code}>{code === 'missing_key' ? 'Add a key after BPM for pitched samples.' : messages[code]}</div>)}
      </li>
    )}</ol>}
  </div>
}
