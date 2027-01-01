'use client';

import { useMemo, useState } from 'react';
import {
  ABLETON_WARP_PRESETS,
  diagnoseAbletonSegBpm,
  type AbletonGenrePreset,
  type AbletonWarpStatus,
} from '@/lib/ableton-auto-bpm';
import styles from './AbletonAutoDetectBpmPage.module.css';

const STATUS_META: Record<AbletonWarpStatus, { label: string; className: string }> = {
  'half-time': { label: 'HALF-TIME TRAP (0.5×)', className: styles.badgeWarn },
  'double-time': { label: 'DOUBLE-TIME TRAP (2×)', className: styles.badgeBad },
  drift: { label: 'TRANSIENT / TAIL DRIFT', className: styles.badgeWarn },
  locked: { label: 'GRID LOCKED', className: styles.badgeOk },
  invalid: { label: 'CHECK INPUTS', className: styles.badgeMuted },
};

export default function AbletonWarpChecker() {
  const defaultPreset = ABLETON_WARP_PRESETS[0];
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [segInput, setSegInput] = useState<string>(String(defaultPreset.segBpm));
  const [targetInput, setTargetInput] = useState<string>(String(defaultPreset.targetBpm));
  const [filename, setFilename] = useState<string>(defaultPreset.filename);

  const activePreset: AbletonGenrePreset | undefined = ABLETON_WARP_PRESETS.find(
    (p) => p.id === activePresetId,
  );

  const segBpm = Number(segInput);
  const targetBpm = Number(targetInput);

  const diagnosis = useMemo(
    () => diagnoseAbletonSegBpm(segBpm, targetBpm, filename),
    [segBpm, targetBpm, filename],
  );

  const statusMeta = STATUS_META[diagnosis.status];

  function selectPreset(preset: AbletonGenrePreset) {
    setActivePresetId(preset.id);
    setSegInput(String(preset.segBpm));
    setTargetInput(String(preset.targetBpm));
    setFilename(preset.filename);
  }

  function applyQuickMultiplier(factor: 0.5 | 2) {
    if (!Number.isFinite(segBpm) || segBpm <= 0) return;
    const next = Math.round(segBpm * factor * 100) / 100;
    if (next >= 20 && next <= 300) {
      setActivePresetId('custom');
      setSegInput(String(next));
    }
  }

  return (
    <div className={styles.checkerCard}>
      <div className={styles.checkerHead}>
        <div>
          <span className={styles.kicker}>INTERACTIVE DIAGNOSTIC // OFFLINE</span>
          <p className={styles.checkerSub}>
            Pick a common Ableton Warp misread or enter your own Clip View <strong>Seg. BPM</strong> to get the exact fix and LoopBatch filename preview.
          </p>
        </div>
      </div>

      <div className={styles.presetGroup} role="group" aria-label="Ableton Warp misread presets">
        {ABLETON_WARP_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={styles.presetBtn}
            aria-pressed={activePresetId === preset.id}
            onClick={() => selectPreset(preset)}
          >
            <strong>{preset.label}</strong>
            <span>
              {preset.segBpm} → {preset.targetBpm} BPM
            </span>
          </button>
        ))}
      </div>

      <div className={styles.inputGrid}>
        <label className={styles.field}>
          <span>Ableton Seg. BPM</span>
          <input
            type="number"
            min={20}
            max={300}
            step="0.1"
            inputMode="decimal"
            value={segInput}
            onChange={(e) => {
              setActivePresetId('custom');
              setSegInput(e.target.value);
            }}
          />
          <span className={styles.chipRow}>
            <button
              type="button"
              className={styles.miniChip}
              onClick={() => applyQuickMultiplier(0.5)}
              aria-label="Preview half of Seg. BPM"
            >
              ÷2 preview
            </button>
            <button
              type="button"
              className={styles.miniChip}
              onClick={() => applyQuickMultiplier(2)}
              aria-label="Preview double of Seg. BPM"
            >
              ×2 preview
            </button>
          </span>
        </label>

        <label className={styles.field}>
          <span>Expected groove BPM</span>
          <input
            type="number"
            min={20}
            max={300}
            step="0.1"
            inputMode="decimal"
            value={targetInput}
            onChange={(e) => {
              setActivePresetId('custom');
              setTargetInput(e.target.value);
            }}
          />
          <small className={styles.fieldHint}>
            {activePreset ? `Typical range: ${activePreset.expectedRange}` : 'Count snare hits or tap the groove'}
          </small>
        </label>

        <label className={styles.field}>
          <span>Sample filename</span>
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={filename}
            placeholder="trap_lead_70.wav"
            onChange={(e) => setFilename(e.target.value)}
          />
          <small className={styles.fieldHint}>Preview only — audio never leaves your device</small>
        </label>
      </div>

      <div className={styles.resultPanel} role="status" aria-live="polite">
        <div className={styles.resultTop}>
          <span className={`${styles.badge} ${statusMeta.className}`}>{statusMeta.label}</span>
          <span className={styles.ratioTag}>
            {diagnosis.valid ? `Ratio: ${diagnosis.ratio.toFixed(2)}×` : 'Valid range: 20–300 BPM'}
          </span>
        </div>

        <p className={styles.resultSummary}>{diagnosis.summary}</p>
        {activePreset?.note && (
          <p className={styles.presetNote}>Why it happened: {activePreset.note}</p>
        )}

        <div className={styles.metricsGrid}>
          <div className={styles.metricBox}>
            <span className={styles.metricLabel}>Corrected BPM</span>
            <strong className={styles.metricValue}>
              {diagnosis.valid ? `${diagnosis.correctedBpm} BPM` : '—'}
            </strong>
          </div>
          <div className={styles.metricBox}>
            <span className={styles.metricLabel}>Ableton Clip View</span>
            <strong className={styles.metricValue}>{diagnosis.abletonButton}</strong>
          </div>
          <div className={styles.metricBox}>
            <span className={styles.metricLabel}>LoopBatch Action</span>
            <strong className={styles.metricAction}>{diagnosis.loopbatchAction}</strong>
          </div>
          <div className={styles.metricBox}>
            <span className={styles.metricLabel}>Renamed File Preview</span>
            <code className={styles.filePreview}>→ {diagnosis.previewFilename}</code>
          </div>
        </div>

        <div className={styles.ctaRow}>
          <a className="ss-primary" href="/batch/">
            Batch-detect &amp; fix in LoopBatch →
          </a>
          <a className="ss-secondary" href="/batch/#ai-set-flow">
            Run AI DJ Set-Flow Fix 2× →
          </a>
        </div>
      </div>
    </div>
  );
}
