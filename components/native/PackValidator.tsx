'use client'

import { useMemo, useRef, useState } from 'react'
import { advice, audit, auditCsv, maxInputLength, maxNames, severity, warnings, type AuditRow } from '../../lib/pack-audit'
import { count } from '../../lib/free-events'
import './pack-validator.css'

const example = ['Velvet_96BPM_8A_Am.wav', 'Pad 120bpm Dbmaj.WAV', 'Pad_120BPM_C#maj.wav', 'Kick_03.wav', 'Bass_118BPM.wav'].join('\n')
const tooMany = `Check up to ${maxNames} names at once. Split this pack into smaller lists.`
const messages = { ...advice, ...warnings }
const labels = { pass: 'Pass', warn: 'Review', error: 'Fix' }
const pageSize = 40

function download(rows: AuditRow[]) {
  const url = URL.createObjectURL(new Blob([auditCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = 'loopbatch-rename-preview.csv'
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

function check(text: string, requireKey: boolean) {
  if (text.length > maxInputLength) return { error: 'This list is too long. Paste fewer than 300,000 characters at once.' }
  try {
    return { result: audit(text.split(/\r\n?|\n/), requireKey) }
  } catch (error) {
    return { error: error instanceof RangeError ? tooMany : 'Could not check this list. Reset and try again.' }
  }
}

export default function PackValidator() {
  const editor = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [requireKey, setRequireKey] = useState(true)
  const [over, setOver] = useState(false)
  const [importError, setImportError] = useState('')
  const [exportError, setExportError] = useState(false)
  const [filter, setFilter] = useState('all')
  const [limit, setLimit] = useState(pageSize)
  const { result, error } = useMemo(() => check(text, requireKey), [text, requireKey])
  const rows = result?.rows ?? []
  const counts = result?.counts
  const usable = rows.length - (counts?.error ?? 0)
  const intent = usable > 3 ? 'pack_size' : rows.some(row => row.suggested && (row.key || row.group)) ? 'pack_tags' : 'free_batch'
  const visible = rows.filter(row => filter === 'all' || filter === severity(row) || (filter === 'collision' && row.group !== null))

  function show(group: string) {
    setFilter(group)
    setLimit(pageSize)
  }
  function replace(value: string, message = '') {
    setText(value)
    setImportError(message)
    setExportError(false)
    show('all')
  }
  function readNames(files: FileList) {
    if (!files.length) return
    if (files.length > maxNames) return replace('', tooMany)
    const names = Array.from(files, file => file.name)
    if (names.some(name => /[\r\n]/.test(name) || !name.trim())) {
      return replace('', 'Remove blank names and filenames with line breaks, then select the pack again.')
    }
    replace(names.join('\n'))
  }
  function edit(line: number) {
    const input = editor.current!
    const lines = input.value.split('\n')
    const start = lines.slice(0, line - 1).reduce((offset, value) => offset + value.length + 1, 0)
    input.focus()
    input.setSelectionRange(start, start + lines[line - 1].length)
    input.scrollIntoView({ block: 'center' })
  }

  return <div className="pack-audit batch-shell" data-clarity-mask="true"
    onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      setOver(true)
    }}
    onDragLeave={event => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(false) }}
    onDrop={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      setOver(false)
      readNames(event.dataTransfer.files)
    }}>
    <div className="pack-inputs">
      <div className="pack-editor">
        <div className="pack-bar">
          <label htmlFor="pack-names">Paste filenames</label>
          <button type="button" onClick={() => {
            if (text || importError) { replace(''); setRequireKey(true) }
            else replace(example)
            editor.current?.focus()
          }}>{text || importError ? 'Reset' : 'Try example'}</button>
        </div>
        <textarea ref={editor} id="pack-names" rows={5} spellCheck={false} autoComplete="off" autoCapitalize="off"
          aria-describedby="pack-hint" aria-invalid={Boolean(error)} placeholder={'Velvet_96BPM_8A_Am.wav\nKick_03_120BPM.wav'}
          value={text} onChange={event => replace(event.target.value)} />
        <span id="pack-hint">One per line · Up to {maxNames} names</span>
      </div>
      <div className={'pack-drop ss-drop' + (over ? ' is-over' : '')}>
        <svg width="44" height="36" viewBox="0 0 44 36" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 18v4m6-9v14m6-20v26m6-22v18m6-25v28m6-19v14m6-9v4" />
        </svg>
        <strong>{over ? 'Drop to check names' : 'Or drop files here'}</strong>
        <input hidden type="file" multiple ref={picker} aria-label="Select local files" onChange={event => {
          if (event.target.files) readNames(event.target.files)
          event.target.value = ''
        }} />
        <button type="button" className={rows.length > 0 ? 'ss-secondary' : 'ss-primary'} onClick={() => picker.current?.click()}>{text ? 'Replace with files' : 'Choose files'}</button>
        <span>WAV, MP3, M4A · No upload</span>
      </div>
    </div>
    <div className="pack-bar pack-options">
      <label><input type="checkbox" checked={requireKey} onChange={event => { setRequireKey(event.target.checked); show('all') }} /> Flag missing keys</label>
      <a href="#naming-rules">Naming rules</a>
    </div>
    {(error || importError) && <p role="alert">{error || importError}</p>}
    <div role="status" className="pack-status">
      {counts && rows.length > 0 && <div className="pack-status-strip">
        <span className="pack-stat">{rows.length} checked</span>
        <span className="pack-stat is-error">{counts.error} {counts.error === 1 ? 'error' : 'errors'}</span>
        <span className="pack-stat is-warn">{counts.warn} to review</span>
        <span className="pack-stat is-pass">{counts.pass} passed</span>
        <span className="pack-stat is-muted">{counts.collisionGroups} collision {counts.collisionGroups === 1 ? 'group' : 'groups'}</span>
      </div>}
    </div>
    {counts && rows.length > 0 && <>
      <div className="pack-bar">
        <h2>Rename preview</h2>
        <select aria-label="Filter results" value={filter} onChange={event => show(event.target.value)}>
          <option value="all">All names ({rows.length})</option>
          <option value="error">Errors ({counts.error})</option>
          <option value="warn">Review ({counts.warn})</option>
          <option value="collision">Collisions ({rows.filter(row => row.group !== null).length})</option>
          <option value="pass">Passed ({counts.pass})</option>
        </select>
      </div>
      <div className="pack-results">
        {!visible.length && <p>No names match this filter.</p>}
        {visible.slice(0, limit).map(row => <details key={row.row} className="pack-row" data-state={severity(row)}>
          <summary>
            <span className={'pack-state pack-' + severity(row)}>{row.row} · {labels[severity(row)]}</span>
            <bdi>{row.original}</bdi>
            <span className="pack-target">→ <bdi>{row.suggested ?? 'Fix before renaming'}</bdi></span>
          </summary>
          <div className="pack-info">
            {row.bpm !== null && <strong>{[`${row.bpm} BPM`, row.key, row.camelot, row.openKey].filter(Boolean).join(' · ')}</strong>}
            {row.group !== null && <strong>Collision group #{row.group}</strong>}
            {row.issues.map(code => <p key={code}>{messages[code]}</p>)}
            <div className="pack-actions">
              <button type="button" onClick={() => edit(row.row)}>Edit line {row.row}</button>
              <button type="button" onClick={() => {
                replace(text.split(/\r\n?|\n/).filter((_, index) => index !== row.row - 1).join('\n'))
                editor.current?.focus()
              }}>Remove line {row.row}</button>
            </div>
          </div>
        </details>)}
        {visible.length > limit && <button type="button" onClick={() => setLimit(limit + pageSize)}>Show more names</button>}
      </div>
      <div className="pack-bar pack-export">
        <span>The CSV includes all original names. Keep it private.</span>
        <button type="button" className="ss-primary" data-shipsite-export="csv" onClick={() => {
          try { download(rows); setExportError(false) } catch { setExportError(true) }
        }}>Download audit CSV</button>
      </div>
      {exportError && <p role="alert">Could not download the CSV. Allow downloads or copy your preview above.</p>}
      {usable > 0 && <div className="pack-next">
        <h3>{intent === 'pack_size' ? 'Measure the tempo of a whole pack' : intent === 'pack_tags' ? 'Want key tags in your ZIP?' : 'Check up to 3 loops for free'}</h3>
        {usable > 50 && <p>Split this pack into batches of 50 or fewer before continuing.</p>}
        <p>Choose your audio files again in Batch to measure tempo and download renamed copies. Nothing carries over from this list.</p>
        <p>Rename up to 3 loops for free with BPM-only names. Pro is $4.99 once for up to 50 loops per batch, optional key tags, a ZIP and a CSV manifest.</p>
        <a href="/batch/" className="pack-next-link" onClick={() => count('batch_open', 'sample_pack_validator', { reason: intent })}>Rename and export in Batch</a>
      </div>}
    </>}
  </div>
}
