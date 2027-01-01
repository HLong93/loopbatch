// Pure diagnostic logic for Ableton Live Auto-Warp / Seg. BPM half-time,
// double-time, and transient/reverb-tail drift troubleshooting.
// Client-safe: zero Node/fs imports.

export type AbletonWarpStatus = 'half-time' | 'double-time' | 'drift' | 'locked' | 'invalid';

export type AbletonGenrePreset = {
  id: string;
  label: string;
  genre: string;
  segBpm: number;
  expectedRange: string;
  targetBpm: number;
  filename: string;
  note: string;
};

export type AbletonDiagnosis = {
  valid: boolean;
  status: AbletonWarpStatus;
  ratio: number;
  correctedBpm: number;
  abletonButton: '*2' | ':2' | 'Set 1.1.1 + Seg. BPM' | 'No change needed' | 'Enter valid BPMs';
  loopbatchAction: string;
  summary: string;
  previewFilename: string;
};

export const ABLETON_WARP_PRESETS: readonly AbletonGenrePreset[] = [
  {
    id: 'trap-70',
    label: 'Trap / Drill',
    genre: 'Trap / Drill',
    segBpm: 70,
    expectedRange: '130–150 BPM',
    targetBpm: 140,
    filename: 'trap_lead_70.wav',
    note: 'Live locked onto the half-time snare backbeat instead of the hi-hat pulse.',
  },
  {
    id: 'dnb-87',
    label: 'DnB / Jungle',
    genre: 'Drum & Bass / Jungle',
    segBpm: 87,
    expectedRange: '165–180 BPM',
    targetBpm: 174,
    filename: 'amen_break_87.wav',
    note: 'Fast breakbeats often trigger 0.5× Auto-Warp detection on import.',
  },
  {
    id: 'house-64',
    label: 'House / Techno',
    genre: 'House / Techno',
    segBpm: 64,
    expectedRange: '120–134 BPM',
    targetBpm: 128,
    filename: 'warehouse_kick_64.wav',
    note: 'Muted intros or off-beat basslines can cause Live to read every other bar.',
  },
  {
    id: 'boombap-180',
    label: 'Boom Bap / Lo-Fi',
    genre: 'Boom Bap / Lo-Fi',
    segBpm: 180,
    expectedRange: '80–100 BPM',
    targetBpm: 90,
    filename: 'dusty_kit_180.wav',
    note: 'Swung 16th hi-hats and dusty percussive transients triggered 2× tempo.',
  },
  {
    id: 'tail-drift',
    label: 'Reverb Tail Drift',
    genre: 'Ambient / Synth Loop',
    segBpm: 122.4,
    expectedRange: '118–130 BPM',
    targetBpm: 124,
    filename: 'synth_pad_tail.wav',
    note: 'Trailing reverb decay or leading silence shifted Auto-Warp bar boundaries.',
  },
];

function roundBpm(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatBpmToken(bpm: number): string {
  const rounded = roundBpm(bpm);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/**
 * Formats a collision-safe LoopBatch suffix filename preview.
 * Strips an existing trailing tempo stub like `_70BPM`, `_87`, or `-140bpm`
 * before appending `_{correctedBpm}BPM.{ext}`.
 */
export function buildLoopbatchPreviewFilename(rawFilename: string | undefined, correctedBpm: number): string {
  const fallback = 'sample_loop.wav';
  const trimmed = (rawFilename ?? '').trim() || fallback;
  const dotIdx = trimmed.lastIndexOf('.');
  const hasExt = dotIdx > 0 && dotIdx < trimmed.length - 1;
  const rawStem = hasExt ? trimmed.slice(0, dotIdx) : trimmed;
  const rawExt = hasExt ? trimmed.slice(dotIdx).toLowerCase() : '.wav';
  const ext = /^\.(wav|mp3|m4a|aif|aiff|flac)$/.test(rawExt) ? rawExt : '.wav';

  const sanitized = rawStem
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

  const withoutOldTempo = sanitized
    .replace(/[_-]\d{2,3}(?:\.\d{1,2})?(?:bpm)?$/i, '')
    .replace(/\[\d{2,3}(?:\.\d{1,2})?\]$/i, '')
    .replace(/[_-]+$/g, '');

  const cleanStem = withoutOldTempo || sanitized || 'sample_loop';
  return `${cleanStem}_${formatBpmToken(correctedBpm)}BPM${ext}`;
}

function isValidBpm(value: number): boolean {
  return Number.isFinite(value) && value >= 20 && value <= 300;
}

/**
 * Diagnoses an Ableton Live Clip View `Seg. BPM` reading against the groove's
 * expected BPM and returns both the Clip View fix and LoopBatch action.
 */
export function diagnoseAbletonSegBpm(
  segBpm: number,
  targetBpm: number,
  filename?: string,
): AbletonDiagnosis {
  if (!isValidBpm(segBpm) || !isValidBpm(targetBpm)) {
    return {
      valid: false,
      status: 'invalid',
      ratio: 0,
      correctedBpm: 0,
      abletonButton: 'Enter valid BPMs',
      loopbatchAction: 'Enter Seg. BPM and expected groove BPM between 20 and 300.',
      summary: 'Enter values between 20 and 300 BPM to diagnose whether Ableton Warp guessed half-time, double-time, or drifted.',
      previewFilename: buildLoopbatchPreviewFilename(filename, 120),
    };
  }

  const ratio = roundBpm(targetBpm / segBpm);

  if (Math.abs(segBpm * 2 - targetBpm) / targetBpm <= 0.06) {
    const correctedBpm = roundBpm(segBpm * 2);
    return {
      valid: true,
      status: 'half-time',
      ratio,
      correctedBpm,
      abletonButton: '*2',
      loopbatchAction: 'Click 2× in Batch or Fix 2× in AI Set-Flow',
      summary: `Ableton detected half-time (${formatBpmToken(segBpm)} BPM ≈ 0.5× of ${formatBpmToken(targetBpm)} BPM). Double Seg. BPM to ${formatBpmToken(correctedBpm)} BPM to align the grid.`,
      previewFilename: buildLoopbatchPreviewFilename(filename, correctedBpm),
    };
  }

  if (Math.abs(segBpm / 2 - targetBpm) / targetBpm <= 0.06) {
    const correctedBpm = roundBpm(segBpm / 2);
    return {
      valid: true,
      status: 'double-time',
      ratio,
      correctedBpm,
      abletonButton: ':2',
      loopbatchAction: 'Click ½× in Batch or Fix ½× in AI Set-Flow',
      summary: `Ableton detected double-time (${formatBpmToken(segBpm)} BPM ≈ 2× of ${formatBpmToken(targetBpm)} BPM). Halve Seg. BPM to ${formatBpmToken(correctedBpm)} BPM to restore the true pulse.`,
      previewFilename: buildLoopbatchPreviewFilename(filename, correctedBpm),
    };
  }

  if (Math.abs(segBpm - targetBpm) / targetBpm <= 0.005) {
    const correctedBpm = roundBpm(segBpm);
    return {
      valid: true,
      status: 'locked',
      ratio,
      correctedBpm,
      abletonButton: 'No change needed',
      loopbatchAction: 'Confirm BPM & export ZIP',
      summary: `Seg. BPM (${formatBpmToken(segBpm)} BPM) matches your expected ${formatBpmToken(targetBpm)} BPM groove within 0.5%. Confirm 1.1.1 sits on the first kick and lock the tag.`,
      previewFilename: buildLoopbatchPreviewFilename(filename, correctedBpm),
    };
  }

  const correctedBpm = roundBpm(targetBpm);
  return {
    valid: true,
    status: 'drift',
    ratio,
    correctedBpm,
    abletonButton: 'Set 1.1.1 + Seg. BPM',
    loopbatchAction: 'Verify bar boundary & edit BPM in Batch',
    summary: `Seg. BPM (${formatBpmToken(segBpm)} BPM) is off by ${formatBpmToken(Math.abs(segBpm - targetBpm))} BPM rather than an exact 0.5×/2× multiple. Check for leading silence, a pickup before 1.1.1, or a reverb tail.`,
    previewFilename: buildLoopbatchPreviewFilename(filename, correctedBpm),
  };
}
