// Worker API endpoint for LoopBatch's AI Producer DJ Set-Flow & Mix-Prep Diagnostic.
// Track identity is the input array position. Never accept client labels, IDs or filenames.

export const MAX_PAYLOAD_BYTES = 20 * 1024;
export const MIN_TRACKS = 2;
export const MAX_TRACKS = 30;
export const ENERGY_CURVES = new Set(['warmup', 'peak', 'journey', 'cooldown']);
export const DAW_TARGETS = new Set(['ableton', 'rekordbox', 'serato', 'flstudio']);

const CAMELOT_META = {
  '1A': { num: 1, letter: 'A', keyName: 'G# minor', shortKey: 'G#m' },
  '2A': { num: 2, letter: 'A', keyName: 'Eb minor', shortKey: 'Ebm' },
  '3A': { num: 3, letter: 'A', keyName: 'Bb minor', shortKey: 'Bbm' },
  '4A': { num: 4, letter: 'A', keyName: 'F minor', shortKey: 'Fm' },
  '5A': { num: 5, letter: 'A', keyName: 'C minor', shortKey: 'Cm' },
  '6A': { num: 6, letter: 'A', keyName: 'G minor', shortKey: 'Gm' },
  '7A': { num: 7, letter: 'A', keyName: 'D minor', shortKey: 'Dm' },
  '8A': { num: 8, letter: 'A', keyName: 'A minor', shortKey: 'Am' },
  '9A': { num: 9, letter: 'A', keyName: 'E minor', shortKey: 'Em' },
  '10A': { num: 10, letter: 'A', keyName: 'B minor', shortKey: 'Bm' },
  '11A': { num: 11, letter: 'A', keyName: 'F# minor', shortKey: 'F#m' },
  '12A': { num: 12, letter: 'A', keyName: 'C# minor', shortKey: 'C#m' },
  '1B': { num: 1, letter: 'B', keyName: 'B major', shortKey: 'B' },
  '2B': { num: 2, letter: 'B', keyName: 'F# major', shortKey: 'F#' },
  '3B': { num: 3, letter: 'B', keyName: 'Db major', shortKey: 'Db' },
  '4B': { num: 4, letter: 'B', keyName: 'Ab major', shortKey: 'Ab' },
  '5B': { num: 5, letter: 'B', keyName: 'Eb major', shortKey: 'Eb' },
  '6B': { num: 6, letter: 'B', keyName: 'Bb major', shortKey: 'Bb' },
  '7B': { num: 7, letter: 'B', keyName: 'F major', shortKey: 'F' },
  '8B': { num: 8, letter: 'B', keyName: 'C major', shortKey: 'C' },
  '9B': { num: 9, letter: 'B', keyName: 'G major', shortKey: 'G' },
  '10B': { num: 10, letter: 'B', keyName: 'D major', shortKey: 'D' },
  '11B': { num: 11, letter: 'B', keyName: 'A major', shortKey: 'A' },
  '12B': { num: 12, letter: 'B', keyName: 'E major', shortKey: 'E' },
};

const FORBIDDEN_AUDIO_KEYS = new Set([
  'audio', 'audiobase64', 'audioblob', 'audiobuffer', 'file', 'files',
  'blob', 'buffer', 'pcm', 'wav', 'mp3', 'm4a', 'samples', 'waveform', 'dataurl', 'bytes',
]);

const TRACK_FIELDS = new Set(['bpm', 'camelot', 'energy']);
const CONTACT_OR_FILE_RE = /(?:\d[\s().-]*){9,15}|\.(?:wav|aiff?|flac|mp3|m4a|ogg|aac)\b|https?:\/\//i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const WINDOWS_PATH_RE = /(?:^|[\s"'`])[a-zA-Z]:\\[^\s]+/;
const UNC_PATH_RE = /(?:^|[\s"'`])\\\\[^\s\\]+\\[^\s]+/;
const UNIX_PATH_RE = /(?:^|[\s"'`])\/(?:Users|home|Volumes|var|tmp|mnt|opt|etc|private|System|Applications|Documents|Desktop|Downloads)\/[^\s]+/i;
const AUDIO_DATA_URI_RE = /data:\s*(?:audio|application\/octet-stream)|;\s*base64\s*,/i;

const rateBuckets = new Map();
const RATE_LIMIT_MAX = 24;
const RATE_LIMIT_WINDOW_MS = 60_000;

export function _resetAiSetFlowRateLimit() {
  rateBuckets.clear();
}

function isRateLimited(ip, now = Date.now()) {
  const key = ip || 'local';
  const recent = (rateBuckets.get(key) || []).filter((ts) => ts > now - RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(key, recent);
    return true;
  }
  recent.push(now);
  if (rateBuckets.size > 4000) {
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
  }
  rateBuckets.set(key, recent);
  return false;
}

function apiJson(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...extraHeaders,
    },
  });
}

function roundTo(n, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function medianOf(values) {
  if (!values.length) return 124;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function checkUnsafeString(str) {
  if (typeof str !== 'string') return null;
  if (AUDIO_DATA_URI_RE.test(str)) return 'audio_payload_forbidden';
  if (EMAIL_RE.test(str)) return 'email_detected';
  if (WINDOWS_PATH_RE.test(str) || UNC_PATH_RE.test(str) || UNIX_PATH_RE.test(str)) {
    return 'file_path_detected';
  }
  if (CONTACT_OR_FILE_RE.test(str)) return 'contact_or_filename_detected';
  return null;
}

function cleanText(str, maxLen) {
  return String(str ?? '')
    .replace(/[\x00-\x1f\x7f-\x9f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'invalid_input', message: 'Expected a JSON object.' };
  }

  for (const key of Object.keys(body)) {
    if (FORBIDDEN_AUDIO_KEYS.has(key.toLowerCase())) {
      return { error: 'audio_payload_forbidden', message: 'Audio bytes or files must never be uploaded to this endpoint.' };
    }
    if (!['tracks', 'energyCurve', 'dawTarget'].includes(key)) return { error: 'unexpected_field' };
  }

  const { energyCurve = 'warmup', dawTarget = 'rekordbox' } = body;
  if (!ENERGY_CURVES.has(energyCurve)) {
    return { error: 'invalid_energy_curve', message: 'energyCurve must be warmup, peak, journey, or cooldown.' };
  }

  if (!DAW_TARGETS.has(dawTarget)) {
    return { error: 'invalid_daw_target', message: 'dawTarget must be ableton, rekordbox, serato, or flstudio.' };
  }

  if (!Array.isArray(body.tracks) || body.tracks.length < MIN_TRACKS || body.tracks.length > MAX_TRACKS) {
    return { error: 'invalid_track_count', message: `Provide between ${MIN_TRACKS} and ${MAX_TRACKS} tracks.` };
  }

  const tracks = [];

  for (let i = 0; i < body.tracks.length; i++) {
    const raw = body.tracks[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { error: 'invalid_track', message: `Track ${i + 1} must be an object.` };
    }
    for (const k of Object.keys(raw)) {
      if (FORBIDDEN_AUDIO_KEYS.has(k.toLowerCase())) {
        return { error: 'audio_payload_forbidden', message: 'Audio data is forbidden on track objects.' };
      }
      const reason = checkUnsafeString(raw[k]);
      if (reason) return { error: reason === 'audio_payload_forbidden' ? reason : 'pii_or_path_rejected', reason };
    }
    if (Object.keys(raw).some((key) => !TRACK_FIELDS.has(key))) return { error: 'unexpected_track_field' };

    const label = `Track ${i + 1}`;
    const { bpm, camelot, energy = 3 } = raw;
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      return { error: 'invalid_bpm', message: `${label} BPM must be between 30 and 300.` };
    }
    if (typeof camelot !== 'string' || !Object.hasOwn(CAMELOT_META, camelot)) {
      return { error: 'invalid_camelot', message: `${label} has an invalid Camelot key.` };
    }
    if (!Number.isInteger(energy) || energy < 1 || energy > 5) {
      return { error: 'invalid_energy', message: `${label} energy must be 1–5.` };
    }
    const meta = CAMELOT_META[camelot];
    tracks.push({
      id: `t${i + 1}`,
      label,
      bpm: roundTo(bpm, 2),
      camelot,
      keyName: meta.keyName,
      shortKey: meta.shortKey,
      energy,
    });
  }

  return { ok: true, data: { tracks, energyCurve, dawTarget } };
}

export function scoreCamelotTransition(fromCode, toCode) {
  const a = CAMELOT_META[fromCode];
  const b = CAMELOT_META[toCode];
  if (!a || !b) {
    return {
      label: 'BPM Bridge',
      tier: 'bridge',
      score: 40,
      wheelSteps: 6,
      harmonicNote: 'Unmapped key pair — mix across a percussion-only intro/outro.',
    };
  }
  const diff = (b.num - a.num + 12) % 12;
  const dist = Math.min(diff, 12 - diff);

  if (a.num === b.num && a.letter === b.letter) {
    return {
      label: 'Exact Lock',
      tier: 'exact',
      score: 100,
      wheelSteps: 0,
      harmonicNote: 'Identical tonal center — supports long melodic overlays and vocal phrasing.',
    };
  }
  if (a.num === b.num && a.letter !== b.letter) {
    return {
      label: 'Relative Shift',
      tier: 'relative',
      score: 90,
      wheelSteps: 0,
      harmonicNote: 'Relative major/minor pivot — shifts emotional lift while keeping shared notes.',
    };
  }
  if (a.letter === b.letter && dist === 1) {
    const up = diff === 1;
    return {
      label: up ? 'Harmonic +1' : 'Harmonic -1',
      tier: 'neighbor',
      score: 94,
      wheelSteps: up ? 1 : -1,
      harmonicNote: up
        ? 'Clockwise +1 fifth step — organic energy lift with 6 of 7 scale tones shared.'
        : 'Counter-clockwise -1 step — deepens warmth and eases tension without clashes.',
    };
  }
  if (a.letter === b.letter && (diff === 2 || diff === 7)) {
    return {
      label: diff === 2 ? 'Energy Lift +2' : 'Energy Lift +7',
      tier: 'boost',
      score: 82,
      wheelSteps: diff,
      harmonicNote: diff === 2
        ? 'Whole-step +2 energy boost — crisp jump best launched on a breakdown or 16-bar phrase.'
        : 'Dominant +7 power jump — energetic contrast suited to a clean low-end swap.',
    };
  }
  if (a.letter !== b.letter && dist === 1) {
    return {
      label: 'Diagonal Blend',
      tier: 'diagonal',
      score: 76,
      wheelSteps: diff === 1 ? 1 : -1,
      harmonicNote: 'Diagonal modal shift — keep mids carved slightly during the 16-bar handoff.',
    };
  }
  return {
    label: 'BPM Bridge',
    tier: 'bridge',
    score: Math.max(36, 68 - dist * 6),
    wheelSteps: diff <= 6 ? diff : diff - 12,
    harmonicNote: 'Non-adjacent Camelot jump — transition over drums, FX tail, or echo-out loop.',
  };
}

export function detectTempoOutliers(tracks) {
  if (tracks.length < 2) {
    return { anchorBpm: tracks[0]?.bpm || 124, outliers: [] };
  }

  // Cluster raw tempos within +-14% so 50/50 split half-time crates (e.g. 70 vs 140 BPM)
  // choose a stable primary grid instead of collapsing to a false arithmetic midpoint (~106 BPM).
  let bestCluster = [];
  let bestAnchorScore = -1;

  for (const seed of tracks) {
    const members = tracks.filter((t) => Math.abs(t.bpm - seed.bpm) / seed.bpm <= 0.14);
    const clusterMedian = medianOf(members.map((m) => m.bpm));
    const inPrimaryGrid = clusterMedian >= 105 && clusterMedian <= 165 ? 0.5 : 0;
    const score = members.length + inPrimaryGrid + (clusterMedian >= 80 && clusterMedian <= 175 ? 0.1 : 0);
    if (score > bestAnchorScore) {
      bestAnchorScore = score;
      bestCluster = members;
    }
  }

  const anchorBpm = roundTo(medianOf(bestCluster.map((t) => t.bpm)), 2);
  const outliers = [];

  for (const track of tracks) {
    const ratio = track.bpm / anchorBpm;
    if (ratio >= 0.42 && ratio <= 0.58) {
      const doubled = roundTo(track.bpm * 2, 2);
      const errPct = Math.abs(doubled - anchorBpm) / anchorBpm;
      if (errPct <= 0.16 && doubled <= 240) {
        const confidence = errPct <= 0.06 ? 'high' : 'medium';
        outliers.push({
          trackId: track.id,
          label: track.label,
          detectedBpm: track.bpm,
          suggestedBpm: doubled,
          multiplier: 2,
          direction: 'double',
          ratio: roundTo(ratio, 2),
          anchorBpm,
          confidence,
          reason: `Reads at ${roundTo(ratio, 2)}× of the ${anchorBpm} BPM crate median — doubling to ${doubled} BPM locks phrasing to the main grid.`,
        });
      }
    } else if (ratio >= 1.72 && ratio <= 2.32) {
      const halved = roundTo(track.bpm / 2, 2);
      const errPct = Math.abs(halved - anchorBpm) / anchorBpm;
      if (errPct <= 0.16 && halved >= 55) {
        const confidence = errPct <= 0.06 ? 'high' : 'medium';
        outliers.push({
          trackId: track.id,
          label: track.label,
          detectedBpm: track.bpm,
          suggestedBpm: halved,
          multiplier: 0.5,
          direction: 'halve',
          ratio: roundTo(ratio, 2),
          anchorBpm,
          confidence,
          reason: `Reads at ${roundTo(ratio, 2)}× of the ${anchorBpm} BPM crate median — halving to ${halved} BPM aligns snare and bar count.`,
        });
      }
    }
  }

  return { anchorBpm, outliers };
}

function targetCurveValue(energyCurve, progress) {
  if (energyCurve === 'warmup') return progress;
  if (energyCurve === 'cooldown') return 1 - progress;
  if (energyCurve === 'peak') {
    return progress < 0.35 ? 0.45 + (progress / 0.35) * 0.55 : 1 - (progress - 0.35) * 0.12;
  }
  // journey: gradual climb to peak around 65%, then smooth landing
  if (progress <= 0.65) return 0.15 + (progress / 0.65) * 0.85;
  return 1 - ((progress - 0.65) / 0.35) * 0.52;
}

function computeTrackIntensity(track, minBpm, maxBpm) {
  const bpmNorm = maxBpm > minBpm ? (track.effectiveBpm - minBpm) / (maxBpm - minBpm) : 0.5;
  const energyNorm = ((track.energy ?? 3) - 1) / 4;
  return 0.55 * energyNorm + 0.45 * bpmNorm;
}

function edgeCost(a, b, energyCurve) {
  const cam = scoreCamelotTransition(a.camelot, b.camelot);
  const harmonicPenalty = (100 - cam.score) * 1.15;
  const pitchPct = ((b.effectiveBpm - a.effectiveBpm) / a.effectiveBpm) * 100;
  const absPitch = Math.abs(pitchPct);
  let bpmPenalty = absPitch * 3.8;
  if (absPitch > 4) bpmPenalty += (absPitch - 4) * 6;

  // Directional momentum preference
  let directionPenalty = 0;
  if (energyCurve === 'warmup' && pitchPct < -1.5) directionPenalty = Math.abs(pitchPct) * 3.2;
  if (energyCurve === 'cooldown' && pitchPct > 1.5) directionPenalty = pitchPct * 3.2;

  return harmonicPenalty + bpmPenalty + directionPenalty;
}

function slotCost(track, slotIndex, total, energyCurve, minBpm, maxBpm) {
  const progress = total > 1 ? slotIndex / (total - 1) : 0;
  const target = targetCurveValue(energyCurve, progress);
  const intensity = computeTrackIntensity(track, minBpm, maxBpm);
  return Math.abs(intensity - target) * 36;
}

function solveOrder(enrichedTracks, energyCurve) {
  const n = enrichedTracks.length;
  if (n <= 1) return enrichedTracks;

  const bpms = enrichedTracks.map((t) => t.effectiveBpm);
  const minBpm = Math.min(...bpms);
  const maxBpm = Math.max(...bpms);

  // Exact Held-Karp DP for crates up to 10 tracks (global optimum in <1ms)
  if (n <= 10) {
    const states = 1 << n;
    const dp = new Float64Array(states * n).fill(Infinity);
    const parent = new Int8Array(states * n).fill(-1);

    for (let i = 0; i < n; i++) {
      const mask = 1 << i;
      dp[mask * n + i] = slotCost(enrichedTracks[i], 0, n, energyCurve, minBpm, maxBpm);
    }

    const popcount = (x) => {
      let c = 0;
      let v = x;
      while (v) {
        v &= v - 1;
        c++;
      }
      return c;
    };

    for (let mask = 1; mask < states; mask++) {
      const step = popcount(mask);
      if (step >= n) continue;
      for (let last = 0; last < n; last++) {
        if (!(mask & (1 << last))) continue;
        const base = dp[mask * n + last];
        if (!Number.isFinite(base)) continue;
        for (let next = 0; next < n; next++) {
          if (mask & (1 << next)) continue;
          const nextMask = mask | (1 << next);
          const candidate = base
            + edgeCost(enrichedTracks[last], enrichedTracks[next], energyCurve)
            + slotCost(enrichedTracks[next], step, n, energyCurve, minBpm, maxBpm);
          const idx = nextMask * n + next;
          if (candidate < dp[idx]) {
            dp[idx] = candidate;
            parent[idx] = last;
          }
        }
      }
    }

    const full = states - 1;
    let bestLast = 0;
    let bestCost = Infinity;
    for (let i = 0; i < n; i++) {
      if (dp[full * n + i] < bestCost) {
        bestCost = dp[full * n + i];
        bestLast = i;
      }
    }

    const order = new Array(n);
    let mask = full;
    let cur = bestLast;
    for (let pos = n - 1; pos >= 0; pos--) {
      order[pos] = enrichedTracks[cur];
      const prev = parent[mask * n + cur];
      mask ^= 1 << cur;
      cur = prev;
    }
    return order;
  }

  // Multi-start greedy + 2-opt swap refinement for 11..30 tracks
  const pathScore = (seq) => {
    let total = 0;
    for (let i = 0; i < seq.length; i++) {
      total += slotCost(seq[i], i, seq.length, energyCurve, minBpm, maxBpm);
      if (i > 0) total += edgeCost(seq[i - 1], seq[i], energyCurve);
    }
    return total;
  };

  let bestSeq = null;
  let bestScore = Infinity;

  for (let start = 0; start < n; start++) {
    const used = new Uint8Array(n);
    const seq = [enrichedTracks[start]];
    used[start] = 1;
    for (let step = 1; step < n; step++) {
      const prev = seq[seq.length - 1];
      let bestIdx = -1;
      let bestLocal = Infinity;
      for (let cand = 0; cand < n; cand++) {
        if (used[cand]) continue;
        const c = edgeCost(prev, enrichedTracks[cand], energyCurve)
          + slotCost(enrichedTracks[cand], step, n, energyCurve, minBpm, maxBpm);
        if (c < bestLocal) {
          bestLocal = c;
          bestIdx = cand;
        }
      }
      used[bestIdx] = 1;
      seq.push(enrichedTracks[bestIdx]);
    }
    const sc = pathScore(seq);
    if (sc < bestScore) {
      bestScore = sc;
      bestSeq = seq;
    }
  }

  // Pairwise adjacent & 2-opt swap polish
  let improved = true;
  let rounds = 0;
  while (improved && rounds < 4) {
    improved = false;
    rounds++;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const swapped = [...bestSeq];
        [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
        const sc = pathScore(swapped);
        if (sc + 0.01 < bestScore) {
          bestScore = sc;
          bestSeq = swapped;
          improved = true;
        }
      }
    }
  }

  return bestSeq;
}

function chooseBlendWindow(cam, absPitch) {
  if (cam.tier === 'exact' && absPitch <= 2) return '32-bar EQ bass-swap';
  if ((cam.tier === 'neighbor' || cam.tier === 'relative') && absPitch <= 3) return '16-bar melodic blend';
  if (cam.tier === 'boost') return '16-bar intro/outro lift';
  if (cam.tier === 'diagonal' && absPitch <= 3.5) return '16-bar intro/outro';
  if (absPitch > 4) return '8-bar breakdown tempo bridge';
  return '8-bar percussive cut / echo-out';
}

function buildTransitionTip(fromTrack, toTrack, cam, pitchShiftPct, keyLockWarning, blendWindow, outlierMap) {
  const parts = [];
  const dir = pitchShiftPct > 0 ? `+${pitchShiftPct}%` : `${pitchShiftPct}%`;
  const fromOutlier = outlierMap.get(fromTrack.id);
  const toOutlier = outlierMap.get(toTrack.id);

  if (fromOutlier || toOutlier) {
    const flagged = toOutlier || fromOutlier;
    parts.push(`Fix ${flagged.direction === 'double' ? 'half-time' : 'double-time'} grid tag on "${flagged.label}" (${flagged.detectedBpm} → ${flagged.suggestedBpm} BPM) first.`);
  }

  if (cam.tier === 'exact') {
    parts.push(`Locked in ${fromTrack.camelot} (${fromTrack.keyName}): ride a ${blendWindow}, swap lows on bar 17, and let chords overlap cleanly.`);
  } else if (cam.tier === 'neighbor') {
    parts.push(`${fromTrack.camelot} → ${toTrack.camelot} (${cam.label}): bring incoming highs in over a ${blendWindow} with pitch at ${dir}, then drop outgoing bass on phrase bar 9.`);
  } else if (cam.tier === 'relative') {
    parts.push(`${fromTrack.camelot} → ${toTrack.camelot} relative pivot: filter outgoing mids slightly and swap bassline on the drop to shift major/minor mood cleanly without key clash.`);
  } else if (cam.tier === 'boost') {
    parts.push(`${fromTrack.camelot} → ${toTrack.camelot} (${cam.label}): cue incoming drop directly after the breakdown for an intentional peak lift.`);
  } else {
    parts.push(`${fromTrack.camelot} → ${toTrack.camelot} non-adjacent jump: strip melody by looping 4 bars of percussion or rolling a 1/2-beat echo-out before cueing.`);
  }

  if (keyLockWarning) {
    parts.push(`Key-Lock required: ${dir} tempo shift exceeds ±4% — engage Master Tempo / Warp Complex Pro to prevent pitch drift.`);
  }
  return parts.join(' ');
}

function buildDawChecklist(dawTarget, orderedTracks, outliers, transitions) {
  const keyLockCount = transitions.filter((t) => t.keyLockWarning).length;
  const maxAbsPitch = transitions.reduce((m, t) => Math.max(m, Math.abs(t.pitchShiftPct)), 0);
  const startTrack = orderedTracks[0];
  const endTrack = orderedTracks[orderedTracks.length - 1];

  const targetMeta = {
    ableton: {
      name: 'Ableton Live',
      items: [
        {
          id: 'ableton-warp',
          title: 'Set Warp Mode by stem role',
          detail: keyLockCount > 0
            ? `Switch ${keyLockCount} high-shift transition(s) (up to ${roundTo(maxAbsPitch, 1)}%) to Complex Pro so vocals and chords stay formant-clean.`
            : 'Use Complex Pro on tonal stems and Beats (1/16 transient preserve) on percussion loops to avoid flamming.',
          priority: keyLockCount > 0 ? 'high' : 'normal',
        },
        {
          id: 'ableton-grid',
          title: outliers.length > 0 ? `Correct ${outliers.length} half/double-time Seg. BPM marker(s)` : 'Verify 1.1.1 warp anchor across crate',
          detail: outliers.length > 0
            ? `Click :2 or *2 inside Clip View for ${outliers.map((o) => `${o.label} (${o.detectedBpm} → ${o.suggestedBpm})`).join(', ')} before arming Session scenes.`
            : `All ${orderedTracks.length} clips sit inside the same octave (${startTrack.effectiveBpm}–${endTrack.effectiveBpm} BPM); verify bar 1 downbeat transient before launch.`,
          priority: outliers.length > 0 ? 'high' : 'normal',
        },
        {
          id: 'ableton-tempo',
          title: 'Automate Master Tempo lane smoothly',
          detail: `Ramp Master BPM gradually from ${startTrack.effectiveBpm} BPM to ${endTrack.effectiveBpm} BPM across breakdowns so clips glide without audible jumps.`,
          priority: 'normal',
        },
        {
          id: 'ableton-naming',
          title: 'Standardize browser filenames (BPM_Key_Title)',
          detail: `Run the local filename audit on your ${orderedTracks.length} tracks and batch-rename with LoopBatch before saving your Live Pack.`,
          priority: 'medium',
        },
      ],
    },
    rekordbox: {
      name: 'Pioneer Rekordbox',
      items: [
        {
          id: 'rb-grid',
          title: outliers.length > 0 ? `Halve/Double ${outliers.length} beatgrid tag(s) in Export Mode` : 'Lock 1.1 red downbeat markers',
          detail: outliers.length > 0
            ? `Select ${outliers.map((o) => `${o.label} (${o.detectedBpm} → ${o.suggestedBpm})`).join(', ')} and click Grid Edit ×2 / ÷2 so Quantize & Sync fire on the real bar.`
            : 'Spot-check phrase bar 1.1 and lock beatgrids before exporting your USB playlist to CDJ-3000 / XDJ decks.',
          priority: outliers.length > 0 ? 'high' : 'normal',
        },
        {
          id: 'rb-master-tempo',
          title: 'Configure Master Tempo (Key Lock) & Tempo Range',
          detail: keyLockCount > 0
            ? `${keyLockCount} transition(s) exceed ±4% pitch delta (peak ${roundTo(maxAbsPitch, 1)}%) — keep Master Tempo ON and set pitch range to ±10%.`
            : `All pitch deltas stay within ±${roundTo(maxAbsPitch, 1)}% — ±6% pitch fader range gives surgical jog resolution.`,
          priority: keyLockCount > 0 ? 'high' : 'normal',
        },
        {
          id: 'rb-cues',
          title: 'Drop Memory Cues at 16-bar mix-in & outro phrases',
          detail: `Set Memory Cue A at the first 16-bar drum intro and Cue B 16 bars before vocal/lead drop across all ${orderedTracks.length} tracks.`,
          priority: 'normal',
        },
        {
          id: 'rb-naming',
          title: 'Audit USB filename & Camelot display',
          detail: `Check all ${orderedTracks.length} tracks locally for BPM_Key_Title naming and enable Alphanumeric Key display (8A/9A) for fast CDJ browse.`,
          priority: 'medium',
        },
      ],
    },
    serato: {
      name: 'Serato DJ Pro',
      items: [
        {
          id: 'serato-grid',
          title: outliers.length > 0 ? `Re-analyze ${outliers.length} half/double-time track(s)` : 'Verify Beatgrid downbeats & slip',
          detail: outliers.length > 0
            ? `Open Edit Grid and apply Alt+Down / Alt+Up (×2 / ÷2) on ${outliers.map((o) => `${o.label} (${o.detectedBpm} → ${o.suggestedBpm})`).join(', ')} so loops snap cleanly.`
            : 'Confirm red downbeat markers stay tight through mid-track tempo drifts before saving crate order.',
          priority: outliers.length > 0 ? 'high' : 'normal',
        },
        {
          id: 'serato-pnt',
          title: 'Enable Pitch ’n Time DJ Key Lock',
          detail: keyLockCount > 0
            ? `${keyLockCount} transition(s) cross the ±4% pitch threshold — keep Key Lock / Pitch ’n Time active to protect harmonic compatibility.`
            : 'Keep Key Lock enabled for melodic blends; transitions stay comfortably inside ±4% pitch shift.',
          priority: keyLockCount > 0 ? 'high' : 'normal',
        },
        {
          id: 'serato-flip',
          title: 'Prep Serato Flip / Cue Points 1–4 for clean transitions',
          detail: 'Assign Cue 1 (Intro 16 bars), Cue 2 (Vocal/Hook), Cue 3 (Mix-out loop), and save an 8-bar Flip edit on any BPM Bridge track.',
          priority: 'normal',
        },
        {
          id: 'serato-naming',
          title: 'Keep crate filenames BPM_Key_Title consistent',
          detail: `Review local filename tags across ${orderedTracks.length} tracks and batch-rename with LoopBatch before importing into your Serato crate.`,
          priority: 'medium',
        },
      ],
    },
    flstudio: {
      name: 'FL Studio',
      items: [
        {
          id: 'fl-stretch',
          title: 'Switch Audio Clips to Stretch / Stretch Pro mode',
          detail: keyLockCount > 0
            ? `Use Stretch Pro on ${keyLockCount} wider-tempo transition(s) (up to ${roundTo(maxAbsPitch, 1)}%) so pitch remains locked during tempo automation.`
            : 'Enable Macros → Switch all audio clips to Realtime Stretching before sequencing tempo ramps in the Playlist.',
          priority: keyLockCount > 0 ? 'high' : 'normal',
        },
        {
          id: 'fl-tempo-fit',
          title: outliers.length > 0 ? `Fix ${outliers.length} half/double-time Fit-to-Tempo tag(s)` : 'Confirm embedded Tempo metadata in Edison',
          detail: outliers.length > 0
            ? `Right-click Time knob → Fit to tempo on ${outliers.map((o) => `${o.label} (${o.detectedBpm} → ${o.suggestedBpm})`).join(', ')} to match the project grid.`
            : 'Check Channel Sampler embedded BPM so Playlist clips lock cleanly to bar lines.',
          priority: outliers.length > 0 ? 'high' : 'normal',
        },
        {
          id: 'fl-automation',
          title: 'Draw Playlist Tempo Automation between phrases',
          detail: `Create an Automation Clip on Master Tempo stepping smoothly from ${startTrack.effectiveBpm} to ${endTrack.effectiveBpm} BPM across bar boundaries.`,
          priority: 'normal',
        },
        {
          id: 'fl-naming',
          title: 'Rename stems to BPM_Key_Title before export',
          detail: `Run the local filename audit on your ${orderedTracks.length} stems and rename with LoopBatch so your FL Browser stays searchable.`,
          priority: 'medium',
        },
      ],
    },
  };

  return targetMeta[dawTarget] || targetMeta.rekordbox;
}

export function buildDeterministicSetFlow(input) {
  const { tracks, energyCurve, dawTarget } = input;
  const { anchorBpm, outliers } = detectTempoOutliers(tracks);
  const outlierMap = new Map(outliers.map((o) => [o.trackId, o]));

  const enriched = tracks.map((t) => {
    const out = outlierMap.get(t.id);
    return {
      ...t,
      effectiveBpm: out ? out.suggestedBpm : t.bpm,
      hasTempoOutlier: Boolean(out),
    };
  });

  const ordered = solveOrder(enriched, energyCurve);

  const transitions = [];
  for (let i = 0; i < ordered.length - 1; i++) {
    const from = ordered[i];
    const to = ordered[i + 1];
    const cam = scoreCamelotTransition(from.camelot, to.camelot);
    const pitchShiftPct = roundTo(((to.effectiveBpm - from.effectiveBpm) / from.effectiveBpm) * 100, 2);
    const absPitch = Math.abs(pitchShiftPct);
    const keyLockWarning = absPitch > 4;
    const blendWindow = chooseBlendWindow(cam, absPitch);
    const producerTip = buildTransitionTip(from, to, cam, pitchShiftPct, keyLockWarning, blendWindow, outlierMap);

    transitions.push({
      index: i + 1,
      fromId: from.id,
      toId: to.id,
      fromLabel: from.label,
      toLabel: to.label,
      fromBpm: from.bpm,
      toBpm: to.bpm,
      fromEffectiveBpm: from.effectiveBpm,
      toEffectiveBpm: to.effectiveBpm,
      fromCamelot: from.camelot,
      toCamelot: to.camelot,
      compatibilityLabel: cam.label,
      compatibilityTier: cam.tier,
      compatibilityScore: cam.score,
      pitchShiftPct,
      keyLockWarning,
      blendWindow,
      producerTip,
      needsTempoFix: Boolean(outlierMap.get(from.id) || outlierMap.get(to.id)),
    });
  }

  const avgHarmonic = transitions.length
    ? transitions.reduce((sum, t) => sum + t.compatibilityScore, 0) / transitions.length
    : 100;
  const avgAbsPitch = transitions.length
    ? transitions.reduce((sum, t) => sum + Math.abs(t.pitchShiftPct), 0) / transitions.length
    : 0;
  const keyLockCount = transitions.filter((t) => t.keyLockWarning).length;
  const flowScore = Math.max(
    25,
    Math.min(
      100,
      Math.round(avgHarmonic - avgAbsPitch * 2.1 - outliers.length * 5 - keyLockCount * 4),
    ),
  );

  const dawPrep = buildDawChecklist(dawTarget, ordered, outliers, transitions);

  const effectiveBpms = ordered.map((t) => t.effectiveBpm);
  const minBpm = Math.min(...effectiveBpms);
  const maxBpm = Math.max(...effectiveBpms);
  const harmonicLocks = transitions.filter((t) => t.compatibilityScore >= 82).length;

  const curveLabels = {
    warmup: 'Warmup build',
    peak: 'Peak-hour drive',
    journey: 'Full-arc journey',
    cooldown: 'Late-night cooldown',
  };

  const summary = outliers.length > 0
    ? `${curveLabels[energyCurve]} sequenced across ${minBpm}–${maxBpm} BPM with ${harmonicLocks}/${transitions.length} harmonic-safe blends — resolve ${outliers.length} half/double-time BPM outlier${outliers.length === 1 ? '' : 's'} first so beatgrids lock cleanly.`
    : `${curveLabels[energyCurve]} sequenced across ${minBpm}–${maxBpm} BPM with ${harmonicLocks}/${transitions.length} harmonic-safe transitions and zero half/double-time grid conflicts.`;

  return {
    ok: true,
    mode: 'deterministic',
    privacyNotice: 'Only ordered BPM, Camelot key, energy level, energy curve and DAW target are sent. Audio, titles and filenames stay on your device.',
    energyCurve,
    dawTarget,
    dawName: dawPrep.name,
    metrics: {
      flowScore,
      anchorBpm,
      minBpm,
      maxBpm,
      trackCount: ordered.length,
      harmonicLockCount: harmonicLocks,
      transitionCount: transitions.length,
      outlierCount: outliers.length,
      keyLockWarningCount: keyLockCount,
    },
    summary,
    outliers,
    orderedTracks: ordered.map((t, idx) => ({
      position: idx + 1,
      id: t.id,
      label: t.label,
      bpm: t.bpm,
      effectiveBpm: t.effectiveBpm,
      camelot: t.camelot,
      keyName: t.keyName,
      shortKey: t.shortKey,
      energy: t.energy,
      hasTempoOutlier: t.hasTempoOutlier,
    })),
    transitions,
    dawChecklist: dawPrep.items,
  };
}

export const BANNED_AI_WORDS_RE = /\b(?:seamless|seamlessly|delve|elevate|unleash|revolutionize|game-changer|tapestry|vibrant|embark|synergy|streamline|effortless|unlock\s+the\s+power)\b/i;

export const MAX_LLM_TRANSITION_TIPS = 12;

export const PRIMARY_ATTEMPT_TIMEOUT_MS = 20_000;
export const FALLBACK_ATTEMPT_TIMEOUT_MS = 14_000;
export const TOTAL_LLM_BUDGET_MS = PRIMARY_ATTEMPT_TIMEOUT_MS + FALLBACK_ATTEMPT_TIMEOUT_MS; // 34_000
export const MIN_FALLBACK_TIMEOUT_MS = 2_500;
export const WORKERS_AI_LLAMA_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const WORKERS_AI_MISTRAL_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const WORKERS_AI_SHORT_ALIASES = {
  'llama-3.3-70b-instruct-fp8-fast': WORKERS_AI_LLAMA_MODEL,
  'mistral-small-3.1-24b-instruct': WORKERS_AI_MISTRAL_MODEL,
};
const DISABLED_FALLBACK_VALUES = new Set(['none', 'off', 'false', 'disabled']);

export const AI_SET_FLOW_SYSTEM_PROMPT = [
  'You are a veteran touring club DJ and mastering prep engineer writing concise, booth-ready cue notes for LoopBatch.',
  '',
  'DOMAIN PRECISION RULES:',
  '- Anchor EVERY note to the exact BPM, effectiveBpm, Camelot wheel code, pitchShiftPct, keyLockWarning, energy level (1-5), and requested dawTarget (rekordbox, ableton, serato, flstudio) in the user JSON.',
  '- Give real booth mechanics—never fluff: specify exact bar counts (8/16/32-bar phrase), EQ action (HPF sweep at 180Hz, low-end swap on bar 17, 1/2-beat echo-out), and exact DAW/deck control names (Rekordbox Master Tempo + ±10% range, Ableton Warp Complex Pro + :2/*2 Seg BPM, Serato Pitch \'n Time + Alt+Up/Down, FL Studio Stretch Pro + Fit to Tempo).',
  '- Prioritize flagged problems first: if outliers exist, call out the exact half/double-time fix before transition cues; if pitchShiftPct exceeds ±4%, specify tempo-ramp breakdown strategy.',
  '- Conciseness: keep summary <= 210 chars, each producerTip <= 190 chars, average sentence <= 18 words.',
  '',
  'HARD COMPLIANCE & ANTI-CLICHE RULES:',
  '- Zero audio / zero PII: use ONLY the anonymous track IDs (t1, t2...) provided. Never invent track titles, artist names, filenames, file paths, emails, phone numbers, or URLs.',
  '- BANNED AI WORDS (output rejected if present): seamless, seamlessly, delve, elevate, unleash, revolutionize, game-changer, tapestry, vibrant, embark, synergy, streamline, effortless, unlock the power.',
  '',
  'OUTPUT CONTRACT:',
  'Return ONE valid minified JSON object with no markdown fences:',
  '{"summary":"<=210 chars crisp crate diagnosis citing exact BPM span, harmonic lock count, and top risk","transitionTips":[{"index":1,"blendWindow":"<=36 chars e.g. 16-bar EQ bass-swap","producerTip":"<=190 chars exact EQ/filter/phrase/key-lock cue referencing anonymous track IDs and Camelot move"}],"dawProTip":{"title":"<=60 chars specific to dawTarget","detail":"<=175 chars concrete DAW workflow shortcut or export trap to avoid"}}',
  'Only include transitionTips for up to 12 highest-impact transitions (all outliers, key-lock warnings, non-adjacent bridges, and energy pivots first).',
].join('\n');

export function computeLlmMaxTokens(transitionCount) {
  return Math.min(2200, 450 + Math.max(0, Number(transitionCount) || 0) * 95);
}

export function selectPriorityTransitions(baseline, limit = MAX_LLM_TRANSITION_TIPS) {
  const transitions = baseline?.transitions || [];
  if (transitions.length <= limit) return transitions;

  const energyById = new Map(
    (baseline?.orderedTracks || []).map((t) => [t.id, Number(t.energy) || 3]),
  );

  return transitions
    .map((tr) => {
      let priority = 0;
      if (tr.needsTempoFix) priority += 100;
      if (tr.keyLockWarning) priority += 80;
      if (tr.compatibilityTier === 'bridge') priority += 60;
      else if (tr.compatibilityTier === 'diagonal') priority += 40;
      else if (tr.compatibilityTier === 'boost') priority += 25;

      const fromEnergy = energyById.get(tr.fromId) ?? 3;
      const toEnergy = energyById.get(tr.toId) ?? 3;
      const energyDelta = Math.abs(toEnergy - fromEnergy);
      if (energyDelta >= 2) priority += 20;
      else if (energyDelta >= 1) priority += 8;

      priority += Math.abs(Number(tr.pitchShiftPct) || 0) * 2;
      if (tr.index === 1 || tr.index === transitions.length) priority += 5;

      return { tr, priority };
    })
    .sort((a, b) => (b.priority - a.priority) || (a.tr.index - b.tr.index))
    .slice(0, limit)
    .sort((a, b) => a.tr.index - b.tr.index)
    .map((entry) => entry.tr);
}

function containsBannedAiWord(str) {
  return typeof str === 'string' && BANNED_AI_WORDS_RE.test(str);
}

function isAllowedSameOrigin(request, expectedOrigin) {
  const reqOrigin = request.headers.get('origin');
  if (reqOrigin !== null && reqOrigin.trim() !== '') {
    return reqOrigin === expectedOrigin;
  }
  const referer = request.headers.get('referer');
  if (!referer) return false;
  try {
    return new URL(referer).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function firstNonEmpty(...vals) {
  for (const val of vals) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) return trimmed;
    }
  }
  return '';
}

function isCloudflareWorkersAiUrl(url) {
  const lower = String(url || '').toLowerCase();
  return lower.includes('gateway.ai.cloudflare.com')
    || (lower.includes('api.cloudflare.com') && lower.includes('/ai/'));
}

function normalizeModelName(rawModel, baseUrl) {
  const trimmed = String(rawModel || '').trim();
  if (!trimmed) return '';
  if (isCloudflareWorkersAiUrl(baseUrl)) {
    const alias = WORKERS_AI_SHORT_ALIASES[trimmed.toLowerCase()];
    if (alias) return alias;
  }
  return trimmed;
}

function inferWorkersAiFallbackModel(primaryModel, baseUrl) {
  if (!isCloudflareWorkersAiUrl(baseUrl)) return undefined;
  const lower = String(primaryModel || '').toLowerCase();
  if (lower.includes('llama-3.3-70b-instruct-fp8-fast')) return WORKERS_AI_MISTRAL_MODEL;
  if (lower.includes('mistral-small-3.1-24b-instruct')) return WORKERS_AI_LLAMA_MODEL;
  return undefined;
}

function coerceLlmString(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') {
    return value.join(' ');
  }
  return null;
}

function sanitizeAndValidateLlmField(value, maxLen, { required = true } = {}) {
  if (!required && (value === undefined || value === null || value === '')) return '';
  const raw = coerceLlmString(value);
  if (raw === null) return null;
  if (checkUnsafeString(raw) || containsBannedAiWord(raw)) return null;
  const cleaned = cleanText(raw, maxLen);
  if (required && !cleaned) return null;
  if (cleaned && (checkUnsafeString(cleaned) || containsBannedAiWord(cleaned))) return null;
  return cleaned;
}

function parseTransitionIndex(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : NaN;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return NaN;
}

function extractTextFromContentParts(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = [];
    for (const part of content) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (isPlainObject(part)) {
        if (typeof part.text === 'string') parts.push(part.text);
        else if (typeof part.content === 'string') parts.push(part.content);
      }
    }
    return parts.length > 0 ? parts.join('\n') : null;
  }
  return null;
}

function parseJsonFromLlmText(rawText) {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch
    ? fenceMatch[1].trim()
    : trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed) && parsed.length === 1 && isPlainObject(parsed[0])) {
      return parsed[0];
    }
    return parsed;
  } catch {
    // Fall back to brace extraction when prose wraps JSON.
  }

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export function extractUpstreamLlmPayload(data) {
  if (!isPlainObject(data)) return null;
  const candidates = [
    data.choices?.[0]?.message?.content,
    data.result?.response,
    data.result?.choices?.[0]?.message?.content,
    data.response,
  ];
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null) continue;
    if (isPlainObject(candidate)) return candidate;
    if (Array.isArray(candidate) && candidate.length === 1 && isPlainObject(candidate[0])) {
      return candidate[0];
    }
    const text = extractTextFromContentParts(candidate);
    if (text && text.trim()) return parseJsonFromLlmText(text);
  }
  return null;
}

export function resolveLlmConfig(env) {
  const apiKey = firstNonEmpty(env?.AI_API_KEY, env?.OPENAI_API_KEY, env?.DEEPSEEK_API_KEY);
  if (!apiKey) return null;
  const usingDeepseekDefault = !firstNonEmpty(env?.AI_API_KEY, env?.OPENAI_API_KEY)
    && Boolean(firstNonEmpty(env?.DEEPSEEK_API_KEY));
  const rawBase = firstNonEmpty(env?.AI_BASE_URL, env?.AI_API_BASE_URL)
    || (usingDeepseekDefault ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1');
  const baseUrl = rawBase.replace(/\/+$/, '');
  const endpointUrl = /\/chat\/completions$/i.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`;
  const rawModel = firstNonEmpty(env?.AI_MODEL)
    || (baseUrl.includes('deepseek')
      ? 'deepseek-chat'
      : isCloudflareWorkersAiUrl(baseUrl)
        ? WORKERS_AI_LLAMA_MODEL
        : 'gpt-4o-mini');
  const model = normalizeModelName(rawModel, baseUrl);

  const rawFallback = firstNonEmpty(env?.AI_FALLBACK_MODEL);
  let fallbackModel;
  if (rawFallback && DISABLED_FALLBACK_VALUES.has(rawFallback.toLowerCase())) {
    fallbackModel = undefined;
  } else if (rawFallback) {
    const norm = normalizeModelName(rawFallback, baseUrl);
    fallbackModel = norm && norm !== model ? norm : undefined;
  } else {
    const auto = inferWorkersAiFallbackModel(model, baseUrl);
    fallbackModel = auto && auto !== model ? auto : undefined;
  }

  return { apiKey, baseUrl, endpointUrl, model, fallbackModel };
}

export function validateAndMergeLlmOutput(parsed, baseline) {
  if (!isPlainObject(parsed)) return null;

  const summary = sanitizeAndValidateLlmField(parsed.summary, 240, { required: true });
  if (!summary) return null;

  // Validate transition tips array (up to MAX_LLM_TRANSITION_TIPS overrides by transition index)
  const tipByIndex = new Map();
  if (Array.isArray(parsed.transitionTips)) {
    for (const item of parsed.transitionTips.slice(0, MAX_LLM_TRANSITION_TIPS)) {
      if (!isPlainObject(item)) return null;
      const idx = parseTransitionIndex(item.index);
      const tip = sanitizeAndValidateLlmField(item.producerTip, 220, { required: true });
      const blendWindow = sanitizeAndValidateLlmField(item.blendWindow, 44, { required: false });
      if (!Number.isInteger(idx) || idx < 1 || idx > baseline.transitions.length) return null;
      if (tip === null || blendWindow === null) return null;
      tipByIndex.set(idx, { producerTip: tip, blendWindow });
    }
  }

  // Validate optional extra DAW tip
  let extraChecklistItem = null;
  if (parsed.dawProTip !== undefined && parsed.dawProTip !== null) {
    if (!isPlainObject(parsed.dawProTip)) return null;
    const title = sanitizeAndValidateLlmField(parsed.dawProTip.title, 72, { required: true });
    const detail = sanitizeAndValidateLlmField(parsed.dawProTip.detail, 200, { required: true });
    if (title === null || detail === null) return null;
    extraChecklistItem = {
      id: 'ai-producer-tip',
      title,
      detail,
      priority: 'medium',
    };
  }

  const mergedTransitions = baseline.transitions.map((tr) => {
    const override = tipByIndex.get(tr.index);
    if (!override) return tr;
    return {
      ...tr,
      aiEnhanced: true,
      producerTip: override.producerTip,
      blendWindow: override.blendWindow || tr.blendWindow,
    };
  });

  const mergedChecklist = extraChecklistItem
    ? [...baseline.dawChecklist, extraChecklistItem]
    : baseline.dawChecklist;

  return {
    ...baseline,
    mode: 'ai',
    summary,
    transitions: mergedTransitions,
    dawChecklist: mergedChecklist,
  };
}

async function requestLlmAttempt(baseline, config, model, userPrompt, maxTokens, timeoutMs, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(config.endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: AI_SET_FLOW_SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: userPrompt,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data = await response.json();
    const parsed = extractUpstreamLlmPayload(data);
    if (!parsed) return null;
    return validateAndMergeLlmOutput(parsed, baseline);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function enhanceWithLlm(baseline, config, fetchImpl) {
  const energyById = new Map(baseline.orderedTracks.map((t) => [t.id, t.energy]));
  const priorityTransitions = selectPriorityTransitions(baseline, MAX_LLM_TRANSITION_TIPS);

  const promptPayload = {
    energyCurve: baseline.energyCurve,
    dawTarget: baseline.dawTarget,
    metrics: baseline.metrics,
    outliers: baseline.outliers.map((o) => ({
      trackId: o.trackId,
      detectedBpm: o.detectedBpm,
      suggestedBpm: o.suggestedBpm,
      direction: o.direction,
    })),
    orderedTracks: baseline.orderedTracks.map((t) => ({
      position: t.position,
      id: t.id,
      bpm: t.bpm,
      effectiveBpm: t.effectiveBpm,
      camelot: t.camelot,
      energy: t.energy,
    })),
    totalTransitions: baseline.transitions.length,
    transitions: priorityTransitions.map((tr) => ({
      index: tr.index,
      from: tr.fromId,
      to: tr.toId,
      fromBpm: tr.fromEffectiveBpm,
      toBpm: tr.toEffectiveBpm,
      fromCamelot: tr.fromCamelot,
      toCamelot: tr.toCamelot,
      fromEnergy: energyById.get(tr.fromId) ?? 3,
      toEnergy: energyById.get(tr.toId) ?? 3,
      compatibility: tr.compatibilityLabel,
      pitchShiftPct: tr.pitchShiftPct,
      keyLockWarning: tr.keyLockWarning,
      needsTempoFix: tr.needsTempoFix,
      blendWindow: tr.blendWindow,
    })),
  };

  const userPrompt = `Generate booth cue notes JSON strictly for this anonymous crate telemetry (dawTarget=${baseline.dawTarget}, energyCurve=${baseline.energyCurve}):\n${JSON.stringify(promptPayload)}`;
  const maxTokens = computeLlmMaxTokens(baseline.transitions.length);
  const models = config.fallbackModel ? [config.model, config.fallbackModel] : [config.model];
  const totalBudgetMs = models.length > 1 ? TOTAL_LLM_BUDGET_MS : PRIMARY_ATTEMPT_TIMEOUT_MS;
  const deadline = Date.now() + totalBudgetMs;

  for (let idx = 0; idx < models.length; idx++) {
    const remainingMs = deadline - Date.now();
    if (idx > 0 && remainingMs < MIN_FALLBACK_TIMEOUT_MS) break;
    const attemptTimeoutMs = idx === 0
      ? Math.min(PRIMARY_ATTEMPT_TIMEOUT_MS, Math.max(1, remainingMs))
      : Math.min(FALLBACK_ATTEMPT_TIMEOUT_MS, remainingMs);
    if (attemptTimeoutMs <= 0) break;

    const enhanced = await requestLlmAttempt(
      baseline,
      config,
      models[idx],
      userPrompt,
      maxTokens,
      attemptTimeoutMs,
      fetchImpl,
    );
    if (enhanced) return enhanced;
  }

  return null;
}

export async function handleAiSetFlow(request, env = {}, fetchImpl = fetch) {
  const incoming = new URL(request.url);

  if (request.method !== 'POST') {
    return apiJson({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }

  if (!isAllowedSameOrigin(request, incoming.origin)) {
    return apiJson({ error: 'invalid_origin' }, 403);
  }

  const rawContentType = request.headers.get('content-type') || '';
  const mediaType = rawContentType.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    return apiJson({ error: 'unsupported_media_type', message: 'Content-Type must be application/json.' }, 415);
  }

  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (isRateLimited(ip)) {
    return apiJson({ error: 'rate_limited', message: 'Too many diagnostic requests. Try again in a minute.' }, 429, { 'Retry-After': '60' });
  }

  let raw;
  try {
    raw = await request.text();
  } catch {
    return apiJson({ error: 'invalid_input' }, 400);
  }

  const byteLength = new TextEncoder().encode(raw).length;
  if (byteLength > MAX_PAYLOAD_BYTES) {
    return apiJson({ error: 'payload_too_large', message: 'Metadata payload exceeds 20 KB limit.' }, 413);
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return apiJson({ error: 'invalid_input', message: 'Malformed JSON body.' }, 400);
  }

  const validated = validatePayload(body);
  if (!validated.ok) {
    return apiJson(validated, 400);
  }

  const baseline = buildDeterministicSetFlow(validated.data);
  const llmConfig = resolveLlmConfig(env);

  if (llmConfig) {
    try {
      const enhanced = await enhanceWithLlm(baseline, llmConfig, fetchImpl);
      if (enhanced) {
        return apiJson(enhanced, 200);
      }
    } catch {
      // Fall through cleanly to deterministic Camelot graph solver on LLM timeout/error.
    }
  }

  return apiJson(baseline, 200);
}
