import type { ReactNode } from 'react'
import './studio-print.css'

export function PrintButton({ disabled = false }: { disabled?: boolean }) {
  return <button type="button" className="ss-secondary" disabled={disabled} onClick={() => window.print()}>Print / Save PDF</button>
}

export function StudioSheet({ title, fields, children }: {
  title: string
  fields?: [string, string][]
  children?: ReactNode
}) {
  return <div className="studio-sheet" data-clarity-mask="true">
    <div className="sheet-brand"><strong>LoopBatch</strong><span>audiobpmcalculator.com</span></div>
    <div className="sheet-title">
      <h2>{title}</h2><span>Session ___________________ &nbsp; Date __________</span>
    </div>
    {!!fields?.length && <dl>{fields.map(([label, value]) => <div key={label}>
      <dt>{label}</dt><dd>{value}</dd>
    </div>)}</dl>}
    {children}
  </div>
}

type Track = {
  original: string
  filename: string
  bpm: number
  confirmed: boolean
  key?: string
  demo?: boolean
}

// Keep untrusted names on one logical line and isolate them from adjacent columns.
export function displayName(value: string) {
  const name = value.slice(1 + Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')))
  return name.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, '_')
}

// Receive only the display values from the active workspace, never a File or an audio buffer.
export function TrackSheet({ tracks, busy, omitted }: { tracks: Track[]; busy: boolean; omitted: number }) {
  const withKeys = tracks.some(track => track.key !== undefined)
  return <StudioSheet title="BPM tracklist">
    {busy ? <p>Processing this batch. Print again when it’s ready.</p> : !tracks.length ?
      <p>No measured tempos yet. Add a loop and check its BPM before printing.</p> : <>
        <p>{tracks.length} {tracks.length === 1 ? 'loop' : 'loops'} · {tracks.filter(t => t.confirmed).length} confirmed{omitted ? ` · ${omitted} skipped or without a valid BPM` : ''}<br />
          Half-time = BPM ÷ 2. Rows marked “Review” are not confirmed exports.</p>
        <table className="track-table" data-keys={withKeys || undefined} aria-label="Loop tempos and filename previews">
          <thead><tr>
            <th scope="col">#</th><th scope="col">Original / renamed copy</th>
            <th scope="col">BPM</th><th scope="col">Half-time</th>
            {withKeys && <th scope="col">Key / code</th>}<th scope="col">Status</th>
          </tr></thead>
          <tbody>{tracks.map((track, index) => <tr key={index}>
            <th scope="row">{index + 1}</th>
            <td><bdi>{displayName(track.original)}</bdi><br /><strong><bdi>{displayName(track.filename)}</bdi></strong></td>
            <td className="sheet-bpm">{track.bpm}</td><td>{track.bpm / 2}</td>
            {withKeys && <td>{track.key || 'Omitted'}</td>}
            <td>{track.confirmed ? 'Confirmed' : 'Review'}{track.demo && <div>Sample</div>}</td>
          </tr>)}</tbody>
        </table>
      </>}
  </StudioSheet>
}
