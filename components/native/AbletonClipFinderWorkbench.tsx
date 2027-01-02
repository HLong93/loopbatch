'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ABLETON_CLIP_PRESETS,
  ABLETON_SCENARIO_METHODS,
  TIME_SIGNATURES,
  calculateAbletonClipBpm,
  formatBpmNumber,
  type AbletonClipPreset,
  type AbletonScenarioId,
  type TimeSignatureOption,
} from '@/lib/ableton-find-bpm';
import styles from './AbletonFindBpmClipPage.module.css';

type WorkbenchTab = 'calculator' | 'router';

export default function AbletonClipFinderWorkbench() {
  const defaultPreset = ABLETON_CLIP_PRESETS[0];
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('calculator');
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [barsInput, setBarsInput] = useState<string>(String(defaultPreset.bars));
  const [timeSigId, setTimeSigId] = useState<TimeSignatureOption['id']>(defaultPreset.timeSignature);
  const [secondsInput, setSecondsInput] = useState<string>(String(defaultPreset.totalSeconds));
  const [tailInput, setTailInput] = useState<string>(String(defaultPreset.tailSeconds));
  const [filename, setFilename] = useState<string>(defaultPreset.filename);
  const [selectedScenarioId, setSelectedScenarioId] = useState<AbletonScenarioId>('clean-loop');
  const [copiedTarget, setCopiedTarget] = useState<'none' | 'bpm' | 'free' | 'pro'>('none');
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const tabCalcId = useId();
  const tabRouterId = useId();
  const panelCalcId = useId();
  const panelRouterId = useId();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activePreset = ABLETON_CLIP_PRESETS.find((p) => p.id === activePresetId);
  const timeSig = TIME_SIGNATURES.find((t) => t.id === timeSigId) ?? TIME_SIGNATURES[0];
  const activeScenario =
    ABLETON_SCENARIO_METHODS.find((s) => s.id === selectedScenarioId) ?? ABLETON_SCENARIO_METHODS[0];

  const calc = useMemo(
    () =>
      calculateAbletonClipBpm({
        bars: Number(barsInput),
        beatsPerBar: timeSig.beatsPerBar,
        totalSeconds: Number(secondsInput),
        tailSeconds: Number(tailInput || 0),
        filename,
        keyLabel: activePreset?.keyLabel ?? 'Am',
        camelotCode: activePreset?.camelotCode ?? '8A',
      }),
    [barsInput, timeSig.beatsPerBar, secondsInput, tailInput, filename, activePreset],
  );

  function applyPreset(preset: AbletonClipPreset) {
    setActivePresetId(preset.id);
    setBarsInput(String(preset.bars));
    setTimeSigId(preset.timeSignature);
    setSecondsInput(String(preset.totalSeconds));
    setTailInput(String(preset.tailSeconds));
    setFilename(preset.filename);
    setCopyError(null);
  }

  async function copyText(target: 'bpm' | 'free' | 'pro', value: string) {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(value);
      setCopiedTarget(target);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTarget('none');
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      setCopyError('Clipboard blocked — select and copy the value directly.');
    }
  }

  return (
    <div className={styles.workbench} data-ableton-clip-workbench="true">
      <div className={styles.workbenchTop}>
        <div className={styles.workbenchTitleGroup}>
          <span className={styles.kicker}>ABLETON CLIP BENCH // 100% LOCAL · ZERO UPLOAD</span>
          <p className={styles.workbenchSub}>
            Compute an unwarped clip’s exact BPM from Ableton’s status bar duration, see reverb-tail drift in real time, or pick the fastest workflow for your clip type.
          </p>
        </div>

        <div className={styles.modeSwitch} role="tablist" aria-label="Ableton BPM workbench mode">
          <button
            id={tabCalcId}
            type="button"
            role="tab"
            aria-selected={activeTab === 'calculator'}
            aria-controls={panelCalcId}
            className={`${styles.modeTab} ${activeTab === 'calculator' ? styles.modeTabActive : ''}`}
            onClick={() => setActiveTab('calculator')}
          >
            Clip Length → BPM
          </button>
          <button
            id={tabRouterId}
            type="button"
            role="tab"
            aria-selected={activeTab === 'router'}
            aria-controls={panelRouterId}
            className={`${styles.modeTab} ${activeTab === 'router' ? styles.modeTabActive : ''}`}
            onClick={() => setActiveTab('router')}
          >
            4-Scenario Method Router
          </button>
        </div>
      </div>

      {activeTab === 'calculator' && (
        <div
          id={panelCalcId}
          role="tabpanel"
          aria-labelledby={tabCalcId}
          className={styles.panelStack}
        >
          <div className={styles.presetGrid} role="group" aria-label="Ableton clip duration presets">
            {ABLETON_CLIP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={styles.presetCard}
                aria-pressed={activePresetId === preset.id}
                onClick={() => applyPreset(preset)}
              >
                <strong>{preset.label}</strong>
                <span>{preset.tag}</span>
              </button>
            ))}
          </div>

          <div className={styles.benchGrid}>
            <div className={styles.controlsPane}>
              <div className={styles.fieldPair}>
                <label className={styles.field}>
                  <span>Complete bars</span>
                  <input
                    type="number"
                    min={0.5}
                    max={128}
                    step="0.5"
                    inputMode="decimal"
                    value={barsInput}
                    onChange={(e) => {
                      setActivePresetId('custom');
                      setBarsInput(e.target.value);
                    }}
                  />
                  <span className={styles.quickChips}>
                    {[2, 4, 8, 16].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={styles.chipBtn}
                        onClick={() => {
                          setActivePresetId('custom');
                          setBarsInput(String(n));
                        }}
                      >
                        {n} bars
                      </button>
                    ))}
                  </span>
                </label>

                <label className={styles.field}>
                  <span>Time signature</span>
                  <select
                    value={timeSigId}
                    onChange={(e) => {
                      setActivePresetId('custom');
                      setTimeSigId(e.target.value as TimeSignatureOption['id']);
                    }}
                  >
                    {TIME_SIGNATURES.map((sig) => (
                      <option key={sig.id} value={sig.id}>
                        {sig.label}
                      </option>
                    ))}
                  </select>
                  <small className={styles.fieldHint}>{timeSig.note}</small>
                </label>
              </div>

              <div className={styles.fieldPair}>
                <label className={styles.field}>
                  <span>Clip duration (seconds)</span>
                  <input
                    type="number"
                    min={0.2}
                    max={3600}
                    step="0.0001"
                    inputMode="decimal"
                    value={secondsInput}
                    onChange={(e) => {
                      setActivePresetId('custom');
                      setSecondsInput(e.target.value);
                    }}
                  />
                  <small className={styles.fieldHint}>
                    Read from Ableton’s bottom status bar with Warp OFF
                  </small>
                </label>

                <label className={styles.field}>
                  <span>Reverb tail / silence trim (s)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step="0.05"
                    inputMode="decimal"
                    value={tailInput}
                    onChange={(e) => {
                      setActivePresetId('custom');
                      setTailInput(e.target.value);
                    }}
                  />
                  <span className={styles.quickChips}>
                    {[0, 0.25, 0.5, 1].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={styles.chipBtn}
                        onClick={() => {
                          setActivePresetId('custom');
                          setTailInput(String(sec));
                        }}
                      >
                        {sec === 0 ? 'Clean cut' : `${sec}s tail`}
                      </button>
                    ))}
                  </span>
                </label>
              </div>

              <label className={styles.field}>
                <span>Clip filename preview</span>
                <input
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={filename}
                  placeholder="ableton_top_loop.wav"
                  onChange={(e) => setFilename(e.target.value)}
                />
                <small className={styles.fieldHint}>
                  Preview only — your audio never leaves your computer
                </small>
              </label>

              {activePreset?.whyNote && (
                <p className={styles.presetFootnote}>
                  <strong>Preset note:</strong> {activePreset.whyNote}
                </p>
              )}
            </div>

            <div className={styles.readoutPane} role="status" aria-live="polite">
              {!calc.valid ? (
                <div className={styles.errorBox} role="alert">
                  <strong>Check your clip values</strong>
                  <p>{calc.error}</p>
                </div>
              ) : (
                <>
                  <div className={styles.oledBox}>
                    <div className={styles.oledHead}>
                      <span className={styles.oledLabel}>EXACT CLIP TEMPO</span>
                      <span className={styles.warpPill}>Warp: {calc.recommendedWarpMode}</span>
                    </div>
                    <div className={styles.oledPrimaryRow}>
                      <strong className={styles.oledDigits}>{formatBpmNumber(calc.trimmedBpm)}</strong>
                      <span className={styles.oledUnit}>BPM</span>
                      <button
                        type="button"
                        className={styles.copyInlineBtn}
                        onClick={() => copyText('bpm', `${formatBpmNumber(calc.trimmedBpm)} BPM`)}
                      >
                        {copiedTarget === 'bpm' ? 'Copied' : 'Copy BPM'}
                      </button>
                    </div>
                    <p className={styles.oledFormula}>
                      ({calc.beats} beats × 60) ÷ {calc.musicalSeconds}s = {formatBpmNumber(calc.trimmedBpm)} BPM ·{' '}
                      {calc.msPerBeat} ms/beat · {calc.secondsPerBar}s/bar
                    </p>
                  </div>

                  {Number(tailInput) > 0 && (
                    <div className={styles.tailAlert}>
                      <span className={styles.tailAlertTag}>TAIL DRIFT CAUGHT</span>
                      <p>
                        Including the {tailInput}s reverb tail would read{' '}
                        <strong>{formatBpmNumber(calc.rawBpm)} BPM</strong> ({calc.tailErrorBpm > 0 ? '+' : ''}
                        {calc.tailErrorBpm} BPM error). Trim at the bar downbeat before setting Seg. BPM.
                      </p>
                    </div>
                  )}

                  <div className={styles.candidateStrip}>
                    <div className={styles.candidateCell}>
                      <span>Half-Time (:2)</span>
                      <strong>{formatBpmNumber(calc.halfBpm)} BPM</strong>
                    </div>
                    <div className={`${styles.candidateCell} ${styles.candidatePrimary}`}>
                      <span>Confirmed Seg. BPM</span>
                      <strong>{formatBpmNumber(calc.trimmedBpm)} BPM</strong>
                    </div>
                    <div className={styles.candidateCell}>
                      <span>Double-Time (*2)</span>
                      <strong>{formatBpmNumber(calc.doubleBpm)} BPM</strong>
                    </div>
                  </div>

                  <div className={styles.filenameStack}>
                    <div className={styles.filenameRow}>
                      <div>
                        <span className={styles.tierLabel}>FREE ZIP FILENAME (BPM ONLY)</span>
                        <code className={styles.filenameCode}>{calc.freeFilename}</code>
                      </div>
                      <button
                        type="button"
                        className={styles.copyMiniBtn}
                        onClick={() => copyText('free', calc.freeFilename)}
                      >
                        {copiedTarget === 'free' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div className={`${styles.filenameRow} ${styles.filenameRowPro}`}>
                      <div>
                        <span className={styles.tierLabelPro}>
                          PRO ($4.99 ONCE) · BPM + CAMELOT + KEY + MAPPING.CSV
                        </span>
                        <code className={styles.filenameCode}>{calc.proFilename}</code>
                      </div>
                      <button
                        type="button"
                        className={styles.copyMiniBtn}
                        onClick={() => copyText('pro', calc.proFilename)}
                      >
                        {copiedTarget === 'pro' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>

                  {copyError && (
                    <p className={styles.copyWarning} role="alert">
                      {copyError}
                    </p>
                  )}

                  <div className={styles.readoutActions}>
                    <a className="ss-primary" href="/">
                      Analyze actual audio file free →
                    </a>
                    <a className={styles.secondaryAction} href="/batch/">
                      Batch-rename 3 loops free →
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'router' && (
        <div
          id={panelRouterId}
          role="tabpanel"
          aria-labelledby={tabRouterId}
          className={styles.routerGrid}
        >
          <div className={styles.scenarioList} role="group" aria-label="Select your Ableton clip scenario">
            {ABLETON_SCENARIO_METHODS.map((scenario, idx) => (
              <button
                key={scenario.id}
                type="button"
                className={`${styles.scenarioBtn} ${selectedScenarioId === scenario.id ? styles.scenarioBtnActive : ''}`}
                aria-pressed={selectedScenarioId === scenario.id}
                onClick={() => setSelectedScenarioId(scenario.id)}
              >
                <span className={styles.scenarioIndex}>0{idx + 1}</span>
                <span className={styles.scenarioCopy}>
                  <strong>{scenario.label}</strong>
                  <small>{scenario.timePerPack}</small>
                </span>
              </button>
            ))}
          </div>

          <article className={styles.scenarioDetail} aria-live="polite">
            <div className={styles.scenarioDetailHead}>
              <span className={styles.oledLabel}>RECOMMENDED WORKFLOW</span>
              <span className={styles.warpPill}>{activeScenario.timePerPack}</span>
            </div>
            <h3>{activeScenario.recommendedMethod}</h3>
            <p className={styles.scenarioProfile}>{activeScenario.clipProfile}</p>
            <div className={styles.shortcutStrip}>
              <span>Path</span>
              <code>{activeScenario.shortcutHint}</code>
            </div>
            <ol className={styles.scenarioSteps}>
              {activeScenario.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className={styles.scenarioWatchOut}>
              <strong>Watch out:</strong> {activeScenario.watchOut}
            </p>
            <div className={styles.readoutActions}>
              <a className="ss-primary" href={activeScenario.primaryHref}>
                {activeScenario.primaryLabel} →
              </a>
              <a className={styles.secondaryAction} href={activeScenario.secondaryHref}>
                {activeScenario.secondaryLabel}
              </a>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
