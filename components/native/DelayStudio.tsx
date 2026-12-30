'use client'

import { useEffect, useRef, useState } from 'react'
import { defaults, delayStudio, divisions, feels, type Studio } from '@/lib/delay-studio'
import { useDelayEcho } from './useDelayEcho'
import s from './DelayStudio.module.css'

const presets = [['90', 'Hip-hop'], ['120', 'Pop'], ['128', 'House'], ['140', 'Dubstep'], ['174', 'Drum & bass']]
const toolLink = 'https://audiobpmcalculator.com/bpm-to-ms/'
type CopyArea = 'delay' | 'reverb' | 'link'
type Feedback = { area: CopyArea, message: string, manual?: string }
type Copy = (value: string, unit: string, area: CopyArea) => void

function CopyStatus({ feedback, area }: { feedback: Feedback | null, area: CopyArea }) {
  const manual = useRef<HTMLInputElement>(null)
  const current = feedback?.area === area ? feedback : null
  useEffect(() => {
    if (current?.manual) {
      manual.current?.focus()
      manual.current?.select()
    }
  }, [current])
  return <div className={s.feedback}>
    <span role="status" aria-atomic="true" data-success={current && !current.manual ? '' : undefined}>{current?.message}</span>
    {current?.manual && <input ref={manual} aria-label="Value to copy manually" readOnly value={current.manual} />}
  </div>
}

function Reverb({ studio, input, change, copy, feedback }: {
  studio: Studio, input: typeof defaults, change: (patch: Partial<typeof defaults>) => void,
  copy: Copy, feedback: Feedback | null,
}) {
  const { reverb, cells, suggestions, preRange } = studio
  function picker(key: 'pre' | 'total', label: string) {
    return <label>{label}
      <select value={input[key]} onChange={event => change({ [key]: event.target.value })}
        aria-invalid={key === 'pre' && !reverb.decay} aria-describedby={key === 'pre' && !reverb.decay ? 'pre-error' : undefined}>
        {key === 'pre' && <option value="off">Off</option>}
        {cells.map(cell => <option key={cell.id} value={cell.id}>{cell.label}</option>)}
      </select>
    </label>
  }
  return <section id="reverb" className={s.reverb} aria-labelledby="reverb-title">
    <h2 id="reverb-title">Reverb timing</h2>
    <div className={s.pair}>{picker('pre', 'Pre-delay')}{picker('total', 'Total length')}</div>
    <div className={s.equation} aria-live="polite" aria-atomic="true">
      <small>Total length − pre-delay = decay</small>
      {reverb.total} ms − {reverb.pre} ms ≈ <b>{reverb.decay ? `${reverb.decay} ms` : '—'}</b>
    </div>
    {reverb.decay ? <meter aria-label="Pre-delay as a fraction of total reverb time" max={1} value={reverb.fraction} />
      : <div id="pre-error" className={s.error} role="alert">Choose a shorter pre-delay.</div>}
    <div className={s.pair}>
      <button onClick={() => copy(reverb.pre, 'ms', 'reverb')}>Copy pre-delay</button>
      <button disabled={!reverb.decay} onClick={() => reverb.decay && copy(reverb.decay, 'ms', 'reverb')}>Copy decay</button>
    </div>
    <CopyStatus feedback={feedback} area="reverb" />
    <table className={s.suggestions}>
      <caption>Starting points · click a time to copy</caption>
      <thead><tr><th scope="col">Sound</th><th scope="col">Pre (ms)</th><th scope="col">Decay (ms)</th></tr></thead>
      <tbody>{suggestions.map(row => <tr key={row.name}>
        <th scope="row">{row.name}</th>
        {(['pre', 'decay'] as const).map(key => <td key={key}><button aria-label={`Copy ${row.name} ${key === 'pre' ? 'pre-delay' : 'decay'} ${row[key]} ms`}
          onClick={() => copy(row[key]!, 'ms', 'reverb')}>{row[key]}</button></td>)}
      </tr>)}</tbody>
    </table>
    <p>{preRange ? `For this total length, try ${preRange} of pre-delay first.` : 'No suggested range fits this tempo and total length. Try pre-delay off.'} Adjust by ear.</p>
  </section>
}

export default function DelayStudio() {
  const [input, setInput] = useState(defaults)
  const [example, setExample] = useState(true)
  const [echo, setEcho] = useState(true)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [offer, setOffer] = useState(false)
  const copyId = useRef(0)
  const audio = useDelayEcho()
  const studio = delayStudio(input)
  useEffect(() => {
    const cancel = () => { copyId.current++ }
    window.addEventListener('pagehide', cancel)
    return () => { cancel(); window.removeEventListener('pagehide', cancel) }
  }, [])

  function change(patch: Partial<typeof defaults>) {
    audio.stop()
    copyId.current++
    setFeedback(null)
    setOffer(false)
    setExample(false)
    setInput(prev => ({ ...prev, ...patch }))
  }
  async function copy(value: string, unit: string, area: CopyArea) {
    const id = ++copyId.current
    if (area !== 'link') setExample(false)
    setFeedback(null)
    try {
      await navigator.clipboard.writeText(value)
      if (id !== copyId.current) return
      setFeedback({ area, message: area === 'link' ? 'Tool link copied.' : `${value} ${unit} copied.` })
      if (area !== 'link') setOffer(true)
    } catch {
      if (id === copyId.current) setFeedback({ area, message: 'Select and copy manually.', manual: value })
    }
  }
  function pick(cell: Studio['selected'], take: boolean) {
    change({ selected: cell.id })
    if (take) {
      void copy(cell.msText, 'ms', 'delay')
      if (echo) void audio.play(cell.ms)
    }
  }
  const selected = studio?.selected
  return <div className={s.studio} data-clarity-mask="true">
    <fieldset>
      <legend className={s.sr}>Delay times and reverb settings</legend>
      <div className={s.layout}>
        <div className={s.matrix}>
          <div className={s.tempo}>
            <label>Tempo (BPM){example && <span>Example</span>}
              <input type="text" inputMode="decimal" autoComplete="off" value={input.bpm}
                onChange={event => change({ bpm: event.target.value })} aria-invalid={!studio} aria-describedby="bpm-help" />
            </label>
            <div className={s.presets} aria-label="Tempo presets" role="group">
              {presets.map(([bpm, genre]) => <button key={bpm} aria-pressed={Number(input.bpm) === +bpm && !!studio} onClick={() => change({ bpm })}>
                <b>{bpm}</b><small>{genre}</small>
              </button>)}
            </div>
            <div id="bpm-help" role="status" className={studio ? s.help : s.error}>{studio ? '20–300 BPM · up to 3 decimal places' : 'Enter 20–300 BPM with up to 3 decimal places.'}</div>
            <div className={s.actions}>
              {(['half', 'double'] as const).map(key => {
                const variant = studio?.[key]
                return <button key={key} disabled={!variant || !!variant.reason} onClick={() => variant && change({ bpm: variant.bpm })}>
                  {key === 'half' ? 'Half-time' : 'Double-time'}{variant && ` · ${variant.bpm}`}
                  {variant?.reason && <small>{variant.reason}</small>}
                </button>
              })}
              <button className={s.echoToggle} aria-pressed={echo} onClick={() => { audio.stop(); setEcho(!echo) }}><span className={s.led} aria-hidden="true" />Hear echo: {echo ? 'On' : 'Off'}</button>
              <button onClick={() => { change(defaults); setExample(true); setEcho(true) }}>Reset</button>
            </div>
          </div>
          {studio && <>
            <div className={s.hint}>Tap a cell to copy ms{echo ? ' and hear echoes (25–2,400 ms)' : ''}. Arrow keys select silently.</div>
            <div className={s.head} aria-hidden="true"><span>Note</span>{feels.map(feel => <span key={feel}>{feel}</span>)}</div>
            {divisions.map(den => <div key={den} className={s.row}>
              <b>1/{den}</b>
              {studio.cells.filter(cell => cell.den === den).map(cell => <label key={cell.id} className={s.cell}>
                <input type="radio" name="delay-note" value={cell.id} checked={cell.id === input.selected}
                  aria-label={`${cell.label}, ${cell.msText} ms, ${cell.hzText} Hz`}
                  onChange={event => { if (!(event.nativeEvent instanceof MouseEvent) || !event.nativeEvent.detail) pick(cell, false) }}
                  onClick={event => { if (event.detail > 0) pick(cell, true) }} />
                <span>{cell.feel}</span><strong>{cell.msText} <small>ms</small></strong><small>{cell.hzText} Hz</small>
              </label>)}
            </div>)}
          </>}
        </div>
        {studio && selected && <div className={s.side}>
          <section className={s.readout} aria-labelledby="delay-title">
            <h2 id="delay-title">{selected.label} delay</h2>
            <div className={s.oledPanel}>
              <div className={s.values} aria-live="polite" aria-atomic="true">
                <strong>{selected.msText} <small>ms</small></strong><span>{selected.hzText} Hz LFO</span>
              </div>
            </div>
            <div className={s.pair}>
              <button className={s.primary} onClick={() => copy(selected.msText, 'ms', 'delay')}>Copy ms</button>
              <button onClick={() => copy(selected.hzText, 'Hz', 'delay')}>Copy Hz</button>
            </div>
            <CopyStatus feedback={feedback} area="delay" />
            {echo && <button className={s.listen} data-playing={audio.playing ? 'true' : undefined} onClick={() => audio.playing ? audio.stop() : audio.play(selected.ms)}>
              <span className={s.led} aria-hidden="true" />{audio.playing ? 'Stop echoes' : 'Preview four echoes'}
            </button>}
            {audio.error && <div role="status" className={s.error}>{audio.error}</div>}
          </section>
          <Reverb studio={studio} input={input} change={change} copy={copy} feedback={feedback} />
        </div>}
      </div>
    </fieldset>
    {studio && <>
      <details className={s.share}>
        <summary>Share this calculator</summary>
        <p>{input.bpm} BPM · {studio.selected.label}: {studio.selected.msText} ms / {studio.selected.hzText} Hz. Pre-delay: {studio.reverb.pre} ms. {studio.reverb.decay && `Decay: ${studio.reverb.decay} ms.`}</p>
        <p>The link opens the default example, not your settings.</p>
        <button onClick={() => copy(toolLink, '', 'link')}>Copy tool link</button>
        <CopyStatus feedback={feedback} area="link" />
      </details>
      {offer && <section className={s.offer} aria-labelledby="organize-title">
        <div><h2 id="organize-title">Organize the loops behind this mix</h2>
          <p>Rename up to 3 loops by BPM for free. LoopBatch Pro ($4.99 once) adds key tags and a CSV manifest for batches of up to 50 loops.</p></div>
        <a href="/batch/">Open batch rename</a>
      </section>}
    </>}
  </div>
}
