'use client'
import { useRef, useState } from 'react'
import { emitPricingMicroscope } from '@/lib/pricing-microscope'

const fullSampleFiles = [
  'Break_120BPM_8A_Am.wav',
  'Keys_07_92BPM_4A_Fm.wav',
  'Bass_14_124BPM_11A_F#m.wav',
  'Perc_03_128BPM_6A_Gm.wav',
  'VoxChop_09_105BPM_9A_Em.wav',
  'Pad_11_88BPM_1A_Abm.wav',
  'mapping.csv',
]

const fullSampleCsv = `Original,Exported,BPM,Key,Camelot
Break.wav,Break_120BPM_8A_Am.wav,120,Am,8A
Keys_07.wav,Keys_07_92BPM_4A_Fm.wav,92,Fm,4A
Bass_14.wav,Bass_14_124BPM_11A_F#m.wav,124,F#m,11A
Perc_03.wav,Perc_03_128BPM_6A_Gm.wav,128,Gm,6A
VoxChop_09.wav,VoxChop_09_105BPM_9A_Em.wav,105,Em,9A
Pad_11.wav,Pad_11_88BPM_1A_Abm.wav,88,Abm,1A`

export default function PricingSamplePreview() {
  const [open, setOpen] = useState(false)
  const reportedRef = useRef(false)

  const handleToggle = () => {
    const next = !open
    setOpen(next)
    if (next && !reportedRef.current) {
      reportedRef.current = true
      emitPricingMicroscope(
        'sample_open',
        { sku: 'pro', surface: 'pricing_sample', source: 'pricing_pro' },
        { path: '/pricing/' },
      )
    }
  }

  return (
    <div className="bp-sample-wrap">
      <button
        type="button"
        className="bp-sample-toggle"
        aria-expanded={open}
        aria-controls="bp-full-sample-preview"
        onClick={handleToggle}
      >
        {open ? 'Hide full sample preview' : 'Preview full 6-loop sample ZIP & CSV'}
      </button>
      {open && (
        <div id="bp-full-sample-preview" className="bp-sample-drawer">
          <p className="bp-sample-caption">Sample <code>LoopBatch-Pro.zip</code> layout (up to 50 loops in real exports)</p>
          <ul className="bp-sample-tree" aria-label="Sample Pro ZIP file list">
            {fullSampleFiles.map((file) => (
              <li key={file}><code>{file}</code></li>
            ))}
          </ul>
          <pre className="bp-sample-csv" aria-label="Sample mapping.csv excerpt"><code>{fullSampleCsv}</code></pre>
        </div>
      )}
    </div>
  )
}
