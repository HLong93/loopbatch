'use client'

import { useMemo, useState } from 'react'
import {
  DJ_PRESETS,
  buildCratePreview,
  buildMappingCsvPreview,
  type DjSoftwareId,
  type TagNamingStyle,
  type TagTierPreview,
} from '@/lib/offline-batch-tagger'
import s from './OfflineBatchBpmPage.module.css'

const STYLE_OPTIONS: readonly { id: TagNamingStyle; label: string; token: string }[] = [
  { id: 'prefix', label: 'BPM first', token: '128BPM_Track.wav' },
  { id: 'suffix', label: 'BPM suffix', token: 'Track_128BPM.wav' },
  { id: 'bracket', label: 'Bracketed', token: '[128] Track.wav' },
]

export default function DjCrateTagWorkbench() {
  const [presetId, setPresetId] = useState<DjSoftwareId>('rekordbox')
  const [style, setStyle] = useState<TagNamingStyle>('prefix')
  const [tier, setTier] = useState<TagTierPreview>('pro')
  const [copiedCsv, setCopiedCsv] = useState(false)

  const activePreset = useMemo(
    () => DJ_PRESETS.find((p) => p.id === presetId) ?? DJ_PRESETS[0],
    [presetId],
  )
  const rows = useMemo(() => buildCratePreview(style), [style])
  const csvPreview = useMemo(() => buildMappingCsvPreview(rows), [rows])

  function handlePresetChange(nextId: DjSoftwareId) {
    setPresetId(nextId)
    const found = DJ_PRESETS.find((p) => p.id === nextId)
    if (found) setStyle(found.recommendedStyle)
  }

  async function handleCopyCsv() {
    try {
      await navigator.clipboard.writeText(csvPreview)
      setCopiedCsv(true)
      window.setTimeout(() => setCopiedCsv(false), 1800)
    } catch {
      setCopiedCsv(false)
    }
  }

  return (
    <div className={s.workbench} data-testid="dj-crate-workbench">
      <div className={s.workbenchTop}>
        <div>
          <span className={s.consoleTag}>DJ CRATE TAG SIMULATOR // BYTE-IDENTICAL COPIES</span>
          <h2 id="dj-tagging-presets-title">Preview Rekordbox, Serato &amp; Traktor filename tags before exporting</h2>
          <p className={s.workbenchLead}>
            Pick your DJ platform to compare Free 3-loop BPM-only filenames against LoopBatch Pro ($4.99 once) with Camelot key codes and a spreadsheet-ready <code>mapping.csv</code> manifest.
          </p>
        </div>

        <div className={s.tierToggle} role="group" aria-label="Preview Free or Pro tag output">
          <button
            type="button"
            className={`${s.tierBtn} ${tier === 'free' ? s.tierBtnActive : ''}`}
            aria-pressed={tier === 'free'}
            onClick={() => setTier('free')}
          >
            Free · 3 loops (BPM)
          </button>
          <button
            type="button"
            className={`${s.tierBtn} ${tier === 'pro' ? s.tierBtnActivePro : ''}`}
            aria-pressed={tier === 'pro'}
            onClick={() => setTier('pro')}
          >
            Pro · $4.99 once (50 + Key + CSV)
          </button>
        </div>
      </div>

      <div className={s.controlBar}>
        <div className={s.presetTabs} role="tablist" aria-label="DJ software naming presets">
          {DJ_PRESETS.map((preset) => {
            const selected = preset.id === presetId
            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`${s.presetTab} ${selected ? s.presetTabActive : ''}`}
                onClick={() => handlePresetChange(preset.id)}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        <div className={s.stylePills} role="group" aria-label="Filename pattern">
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`${s.stylePill} ${style === opt.id ? s.stylePillActive : ''}`}
              aria-pressed={style === opt.id}
              onClick={() => setStyle(opt.id)}
            >
              <span>{opt.label}</span>
              <code>{opt.token}</code>
            </button>
          ))}
        </div>
      </div>

      <div className={s.presetCallout}>
        <p>
          <strong>{activePreset.label}:</strong> {activePreset.crateFocus}
        </p>
        <p className={s.presetSubnote}>
          <strong>ID3 vs. filename:</strong> {activePreset.id3Note}
        </p>
      </div>

      <div className={s.previewTableWrap}>
        <table className={s.previewTable}>
          <thead>
            <tr>
              <th scope="col">Source file</th>
              <th scope="col">Detected</th>
              <th scope="col">{tier === 'pro' ? 'Pro ZIP filename ($4.99 once)' : 'Free ZIP filename ($0 · max 3)'}</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const lockedOnFree = tier === 'free' && !row.includedInFreeBatch
              return (
                <tr key={row.id} className={lockedOnFree ? s.rowMuted : ''}>
                  <td data-label="Source">
                    <code className={s.srcCode}>{row.originalFilename}</code>
                    <span className={s.rowHint}>
                      {row.bars} bars · {row.sizeMb.toFixed(1)} MB · {row.note}
                    </span>
                  </td>
                  <td data-label="Detected" className={s.metricCell}>
                    <span className={s.bpmBadge}>{row.bpm} BPM</span>
                    {tier === 'pro' ? (
                      <span className={s.keyBadge}>
                        {row.camelot} · {row.musicalKey}
                      </span>
                    ) : (
                      <span className={s.keyBadgeOff}>Key in Pro</span>
                    )}
                  </td>
                  <td data-label="Output">
                    <code className={s.outCode}>
                      {tier === 'pro' ? row.proFilename : row.freeFilename}
                    </code>
                  </td>
                  <td data-label="Status">
                    {lockedOnFree ? (
                      <span className={s.limitTag}>4th file → Pro (up to 50)</span>
                    ) : (
                      <span className={s.okTag}>Included in ZIP</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className={s.csvPanel}>
        <div className={s.csvHead}>
          <div>
            <strong className={s.csvTitle}>
              {tier === 'pro' ? 'Included in LoopBatch-Pro.zip: mapping.csv' : 'Unlock mapping.csv with LoopBatch Pro ($4.99 once)'}
            </strong>
            <span className={s.csvSub}>
              Spreadsheet-safe CSV (formula-injection escaped) pairing original names, exported names, BPM, Key, and Camelot code.
            </span>
          </div>
          <button type="button" className={s.copyBtn} onClick={handleCopyCsv}>
            {copiedCsv ? 'Copied CSV' : 'Copy CSV specimen'}
          </button>
        </div>
        <pre className={s.csvPre}>
          <code>{csvPreview}</code>
        </pre>
      </div>

      <p className={s.usbFootnote}>
        <strong>USB prep tip ({activePreset.shortLabel}):</strong> {activePreset.usbTip}
      </p>
    </div>
  )
}
