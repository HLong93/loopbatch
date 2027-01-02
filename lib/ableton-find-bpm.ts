export type TimeSignatureOption = {
  id: '4/4' | '3/4' | '6/8';
  label: string;
  beatsPerBar: number;
  note: string;
};

export type AbletonClipPreset = {
  id: string;
  label: string;
  tag: string;
  bars: number;
  timeSignature: TimeSignatureOption['id'];
  totalSeconds: number;
  tailSeconds: number;
  filename: string;
  keyLabel: string;
  camelotCode: string;
  recommendedWarpMode: 'Beats' | 'Complex' | 'Complex Pro';
  whyNote: string;
};

export type AbletonScenarioId = 'clean-loop' | 'full-track' | 'tail-or-intro' | 'sample-folder';

export type AbletonScenarioMethod = {
  id: AbletonScenarioId;
  label: string;
  clipProfile: string;
  recommendedMethod: string;
  timePerPack: string;
  shortcutHint: string;
  steps: readonly string[];
  watchOut: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
};

export type ClipBpmCalculationInput = {
  bars: number;
  beatsPerBar: number;
  totalSeconds: number;
  tailSeconds?: number;
  filename?: string;
  keyLabel?: string;
  camelotCode?: string;
};

export type ClipBpmCalculationResult = {
  valid: boolean;
  error?: string;
  beats: number;
  musicalSeconds: number;
  rawBpm: number;
  trimmedBpm: number;
  tailErrorBpm: number;
  halfBpm: number;
  doubleBpm: number;
  msPerBeat: number;
  secondsPerBar: number;
  recommendedWarpMode: 'Beats' | 'Complex' | 'Complex Pro';
  freeFilename: string;
  proFilename: string;
};

export const TIME_SIGNATURES: readonly TimeSignatureOption[] = [
  { id: '4/4', label: '4/4 (Common)', beatsPerBar: 4, note: '4 quarter-note beats per bar' },
  { id: '3/4', label: '3/4 (Waltz)', beatsPerBar: 3, note: '3 quarter-note beats per bar' },
  { id: '6/8', label: '6/8 (Compound)', beatsPerBar: 6, note: '6 eighth-note pulses per bar' },
] as const;

export const ABLETON_CLIP_PRESETS: readonly AbletonClipPreset[] = [
  {
    id: 'house-4bar',
    label: 'House Drum Loop',
    tag: '4 bars · 124 BPM',
    bars: 4,
    timeSignature: '4/4',
    totalSeconds: 7.7419,
    tailSeconds: 0,
    filename: 'ableton_top_loop.wav',
    keyLabel: 'Am',
    camelotCode: '8A',
    recommendedWarpMode: 'Beats',
    whyNote: 'Tight 4-bar transient loop — Beats mode (Preserve Transients) keeps kicks and hats crisp.',
  },
  {
    id: 'trap-8bar',
    label: 'Trap Half-Time',
    tag: '8 bars · 140 BPM',
    bars: 8,
    timeSignature: '4/4',
    totalSeconds: 13.7143,
    tailSeconds: 0,
    filename: '808_melody_stem.wav',
    keyLabel: 'Fm',
    camelotCode: '4A',
    recommendedWarpMode: 'Complex',
    whyNote: '13.7143s reads as 70 BPM over 4 bars or 140 BPM over 8 bars — check snare placement on beat 3.',
  },
  {
    id: 'reverb-tail',
    label: 'Synth + Reverb Tail',
    tag: '4 bars + 0.5s tail',
    bars: 4,
    timeSignature: '4/4',
    totalSeconds: 8.2419,
    tailSeconds: 0.5,
    filename: 'analog_chord_pad.wav',
    keyLabel: 'Cm',
    camelotCode: '5A',
    recommendedWarpMode: 'Complex Pro',
    whyNote: 'Leaving a 0.5s reverb decay in the selection drags a 124 BPM clip down to 116.5 BPM (-7.5 BPM error).',
  },
  {
    id: 'waltz-34',
    label: '3/4 Acoustic Loop',
    tag: '4 bars · 3/4 · 120 BPM',
    bars: 4,
    timeSignature: '3/4',
    totalSeconds: 6.0,
    tailSeconds: 0,
    filename: 'guitar_waltz_chop.wav',
    keyLabel: 'G',
    camelotCode: '9B',
    recommendedWarpMode: 'Complex Pro',
    whyNote: '4 bars in 3/4 equals 12 beats total; treating it as 4/4 would miscalculate 160 BPM.',
  },
] as const;

export const ABLETON_SCENARIO_METHODS: readonly AbletonScenarioMethod[] = [
  {
    id: 'clean-loop',
    label: 'Clean 4–8 bar drum or synth loop',
    clipProfile: 'Steady pulse, starts cleanly on beat 1, no long fade-out tail.',
    recommendedMethod: 'Ableton Clip View Seg. BPM + :2 / *2 verification',
    timePerPack: '~20 sec per clip',
    shortcutHint: 'Double-click clip → Clip View → Warp ON → check Seg. BPM & *2 / :2',
    steps: [
      'Double-click the audio clip to open Clip View and inspect the Seg. BPM field inside the Audio box.',
      'Audition against Live’s metronome; click *2 if Live halved a trap/DnB groove, or :2 if Live doubled busy hi-hats.',
      'Keep Warp Mode on Beats (Preserve Transients) for percussion or Complex for harmonic loops.',
    ],
    watchOut: 'Seg. BPM shows Live’s guess of the source segment, not always your Set tempo — always audition against the click.',
    primaryHref: '/',
    primaryLabel: 'Verify 1 clip free in Audio BPM Calculator',
    secondaryHref: '/guides/ableton-auto-detect-bpm/',
    secondaryLabel: 'Troubleshoot Auto-Warp 0.5× / 2×',
  },
  {
    id: 'full-track',
    label: 'Full song, acapella, or DJ edit',
    clipProfile: 'Long audio file (>30s), quiet intro, beatless breakdown, or vocal pickup.',
    recommendedMethod: 'Set 1.1.1 Here + Warp From Here (Straight) or Tap Tempo check',
    timePerPack: '~1–2 min per track',
    shortcutHint: 'Turn off Auto-Warp Long Samples → right-click beat 1 → Set 1.1.1 Here',
    steps: [
      'Turn off Auto-Warp Long Samples in Settings → Record/Warp/Launch so Live does not scatter drifting markers across intros.',
      'Zoom to the first real downbeat kick, right-click its transient marker, and select Set 1.1.1 Here.',
      'Right-click again and choose Warp From Here (Straight), or tap along in LoopBatch Tap Tempo to confirm the groove before locking Seg. BPM.',
    ],
    watchOut: 'Unwarped live recordings or vinyl rips can drift mid-song; check bar 33 and bar 65, not just bar 1.',
    primaryHref: '/tap-tempo/',
    primaryLabel: 'Check tempo with Tap Tempo',
    secondaryHref: '/bpm-key-detector/',
    secondaryLabel: 'Check BPM + Camelot Key free',
  },
  {
    id: 'tail-or-intro',
    label: 'Clip with leading silence or reverb tail',
    clipProfile: 'Bounce exported with FX tail, pickup notes, or ambient pad swell.',
    recommendedMethod: 'Warp OFF + Unwarped Bar Duration Formula (Mode A above)',
    timePerPack: '~45 sec per clip',
    shortcutHint: 'Duplicate clip → Warp OFF → highlight 4 exact bars → read status bar seconds',
    steps: [
      'Duplicate the clip and switch Warp OFF in Clip View so Live plays back at original unstretched speed.',
      'In Arrangement View, highlight strictly from the first downbeat to the downbeat of bar 5 (4 bars) — exclude any pickup or reverb tail.',
      'Read the selection duration in seconds from Live’s bottom status bar and enter it into the Clip Length → BPM calculator above.',
    ],
    watchOut: 'Even 0.5 seconds of reverb tail on a 4-bar 124 BPM loop shifts the math to 116.5 BPM.',
    primaryHref: '/guides/ableton-original-clip-bpm/',
    primaryLabel: 'Read full Warp-OFF bar timing guide',
    secondaryHref: '/loop-length-calculator/',
    secondaryLabel: 'Open Bars to Seconds Calculator',
  },
  {
    id: 'sample-folder',
    label: 'Folder of 10–50 untagged Ableton clips',
    clipProfile: 'Fresh bounce folder, Splice/hardware exports, or collaborator stems missing BPM tags.',
    recommendedMethod: 'LoopBatch Local Browser Batch Rename (Zero Upload)',
    timePerPack: '~15 sec for up to 50 loops',
    shortcutHint: 'Drop WAV/MP3/M4A folder → ½× / 2× check → download collision-safe ZIP + mapping.csv',
    steps: [
      'Open LoopBatch Batch Rename and drop your WAV, MP3, or M4A clips — everything decodes strictly inside your browser with zero uploads.',
      'Audition flagged clips against the click, apply one-click ½× or 2× fixes (or run AI DJ Set-Flow Fix 2× across crates), and verify every BPM.',
      'Export 3 loops free as a collision-safe ZIP, or unlock Pro ($4.99 once, no subscription) for 50-loop / 64 MB batches with Key, Camelot codes, and mapping.csv before dragging into Ableton.',
    ],
    watchOut: 'Editing Seg. BPM one clip at a time inside Ableton does not rename the underlying WAV files on disk — tagging files first keeps every future Live Set clean.',
    primaryHref: '/batch/',
    primaryLabel: 'Batch-tag 3 loops free (no upload)',
    secondaryHref: '/batch/#pro',
    secondaryLabel: 'Unlock 50-Loop Pro ($4.99 once)',
  },
] as const;

export function roundBpm(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatBpmNumber(value: number): string {
  const rounded = roundBpm(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
}

export function sanitizeClipStem(filename: string): { stem: string; ext: string } {
  const raw = (filename || '').trim();
  const match = raw.match(/^(.*?)(\.[a-z0-9]{2,5})$/i);
  const rawStem = match ? match[1] : raw;
  const ext = match ? match[2].toLowerCase() : '.wav';
  const strippedTempo = rawStem
    .replace(/(?:[_\-\s]+|\s*[\[(])(?:\d{2,3}(?:\.\d+)?)\s*(?:bpm)?[\])]?$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const stem = strippedTempo || 'ableton_clip';
  return { stem, ext };
}

export function buildClipFilenamePreview(
  filename: string,
  bpm: number,
  options?: { camelotCode?: string; keyLabel?: string },
): string {
  const { stem, ext } = sanitizeClipStem(filename);
  const bpmToken = formatBpmNumber(bpm);
  if (options?.camelotCode && options?.keyLabel) {
    const cleanKey = options.keyLabel.replace(/\s+/g, '');
    return `${stem}_${bpmToken}BPM_${options.camelotCode}_${cleanKey}${ext}`;
  }
  return `${stem}_${bpmToken}BPM${ext}`;
}

export function calculateAbletonClipBpm(input: ClipBpmCalculationInput): ClipBpmCalculationResult {
  const bars = Number(input.bars);
  const beatsPerBar = Number(input.beatsPerBar);
  const totalSeconds = Number(input.totalSeconds);
  const tailSeconds = Number(input.tailSeconds ?? 0);
  const filename = input.filename || 'ableton_top_loop.wav';
  const keyLabel = (input.keyLabel || 'Am').trim() || 'Am';
  const camelotCode = (input.camelotCode || '8A').trim() || '8A';

  const invalidResult = (error: string): ClipBpmCalculationResult => ({
    valid: false,
    error,
    beats: 0,
    musicalSeconds: 0,
    rawBpm: 0,
    trimmedBpm: 0,
    tailErrorBpm: 0,
    halfBpm: 0,
    doubleBpm: 0,
    msPerBeat: 0,
    secondsPerBar: 0,
    recommendedWarpMode: 'Beats',
    freeFilename: 'ableton_clip_120BPM.wav',
    proFilename: 'ableton_clip_120BPM_8A_Am.wav',
  });

  if (!Number.isFinite(bars) || bars < 0.5 || bars > 128) {
    return invalidResult('Enter between 0.5 and 128 bars.');
  }
  if (!Number.isFinite(beatsPerBar) || beatsPerBar < 1 || beatsPerBar > 12) {
    return invalidResult('Choose a valid time signature.');
  }
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0.2 || totalSeconds > 3600) {
    return invalidResult('Enter a clip duration between 0.2 and 3600 seconds.');
  }
  if (!Number.isFinite(tailSeconds) || tailSeconds < 0 || tailSeconds >= totalSeconds - 0.1) {
    return invalidResult('Reverb tail / silence trim must be smaller than the total clip duration.');
  }

  const beats = bars * beatsPerBar;
  const musicalSeconds = totalSeconds - tailSeconds;
  const rawBpm = roundBpm((beats * 60) / totalSeconds);
  const trimmedBpm = roundBpm((beats * 60) / musicalSeconds);
  const tailErrorBpm = roundBpm(rawBpm - trimmedBpm);

  if (trimmedBpm < 20 || trimmedBpm > 350) {
    return invalidResult('Calculated BPM falls outside 20–350 BPM. Check your bar count or clip duration.');
  }

  const halfBpm = roundBpm(trimmedBpm / 2);
  const doubleBpm = roundBpm(trimmedBpm * 2);
  const msPerBeat = Math.round((60000 / trimmedBpm) * 10) / 10;
  const secondsPerBar = Math.round((musicalSeconds / bars) * 1000) / 1000;

  let recommendedWarpMode: 'Beats' | 'Complex' | 'Complex Pro' = 'Beats';
  if (tailSeconds > 0 || beatsPerBar === 3) {
    recommendedWarpMode = 'Complex Pro';
  } else if (trimmedBpm <= 95 || trimmedBpm >= 138) {
    recommendedWarpMode = 'Complex';
  }

  return {
    valid: true,
    beats,
    musicalSeconds: Math.round(musicalSeconds * 10000) / 10000,
    rawBpm,
    trimmedBpm,
    tailErrorBpm,
    halfBpm,
    doubleBpm,
    msPerBeat,
    secondsPerBar,
    recommendedWarpMode,
    freeFilename: buildClipFilenamePreview(filename, trimmedBpm),
    proFilename: buildClipFilenamePreview(filename, trimmedBpm, { camelotCode, keyLabel }),
  };
}
