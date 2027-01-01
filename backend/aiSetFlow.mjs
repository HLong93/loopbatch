// Worker API endpoint for LoopBatch's AI Producer DJ Set-Flow & Mix-Prep Diagnostic.
// Strict zero-PII & zero-audio contract: analyzes ONLY BPM, Camelot key, energy, and short track labels.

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
  }

  const allowedTop = new Set(['tracks', 'energyCurve', 'dawTarget']);
  for (const key of Object.keys(body)) {
    if (!allowedTop.has(key)) {
      const val = body[key];
      if (typeof val === 'string' && val.length > 512) {
        return { error: 'audio_payload_forbidden', message: 'Unexpected large field rejected.' };
      }
      if (typeof val === 'string') {
        const unsafe = checkUnsafeString(val);
        if (unsafe) return { error: unsafe === 'audio_payload_forbidden' ? unsafe : 'pii_or_path_rejected', reason: unsafe };
      }
    }
  }

  const energyCurve = body.energyCurve === undefined ? 'warmup' : String(body.energyCurve).trim().toLowerCase();
  if (!ENERGY_CURVES.has(energyCurve)) {
    return { error: 'invalid_energy_curve', message: 'energyCurve must be warmup, peak, journey, or cooldown.' };
  }

  const dawTarget = body.dawTarget === undefined ? 'rekordbox' : String(body.dawTarget).trim().toLowerCase();
  if (!DAW_TARGETS.has(dawTarget)) {
    return { error: 'invalid_daw_target', message: 'dawTarget must be ableton, rekordbox, serato, or flstudio.' };
  }

  if (!Array.isArray(body.tracks) || body.tracks.length < MIN_TRACKS || body.tracks.length > MAX_TRACKS) {
    return { error: 'invalid_track_count', message: `Provide between ${MIN_TRACKS} and ${MAX_TRACKS} tracks.` };
  }

  const tracks = [];
  const seenIds = new Set();

  for (let i = 0; i < body.tracks.length; i++) {
    const raw = body.tracks[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { error: 'invalid_track', message: `Track ${i + 1} must be an object.` };
    }
    for (const k of Object.keys(raw)) {
      if (FORBIDDEN_AUDIO_KEYS.has(k.toLowerCase())) {
        return { error: 'audio_payload_forbidden', message: 'Audio data is forbidden on track objects.' };
      }
      if (typeof raw[k] === 'string' && raw[k].length > 256) {
        return { error: 'audio_payload_forbidden', message: 'Track text field exceeds safe metadata size.' };
      }
    }

    for (const field of ['id', 'label', 'camelot', 'keyName']) {
      if (raw[field] !== undefined && raw[field] !== null) {
        const unsafe = checkUnsafeString(String(raw[field]));
        if (unsafe) {
          return {
            error: unsafe === 'audio_payload_forbidden' ? unsafe : 'pii_or_path_rejected',
            reason: unsafe,
            message: unsafe === 'email_detected'
              ? 'Email addresses are not allowed in track metadata.'
              : unsafe === 'file_path_detected'
                ? 'Full device file paths are not allowed. Send short track labels only.'
                : 'Audio blobs and data URIs are forbidden.',
          };
        }
      }
    }

    const id = cleanText(raw.id || `t${i + 1}`, 48).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!id || seenIds.has(id)) {
      return { error: 'invalid_track_id', message: `Duplicate or invalid track id at index ${i}.` };
    }
    seenIds.add(id);

    const label = cleanText(raw.label, 120);
    if (!label) {
      return { error: 'invalid_track_label', message: `Track ${i + 1} needs a short title or filename label.` };
    }

    const bpm = Number(raw.bpm);
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      return { error: 'invalid_bpm', message: `Track "${label}" BPM must be between 30 and 300.` };
    }

    const camelot = cleanText(raw.camelot, 4).toUpperCase();
    const meta = CAMELOT_META[camelot];
    if (!meta) {
      return { error: 'invalid_camelot', message: `Track "${label}" has invalid Camelot key "${camelot}".` };
    }

    const keyName = raw.keyName ? cleanText(raw.keyName, 40) : meta.keyName;
    let durationSec;
    if (raw.durationSec !== undefined && raw.durationSec !== null && raw.durationSec !== '') {
      const dur = Number(raw.durationSec);
      if (!Number.isFinite(dur) || dur < 5 || dur > 3600) {
        return { error: 'invalid_duration', message: `Track "${label}" durationSec must be between 5 and 3600.` };
      }
      durationSec = Math.round(dur);
    }

    let energy = 3;
    if (raw.energy !== undefined && raw.energy !== null && raw.energy !== '') {
      const e = Math.round(Number(raw.energy));
      if (!Number.isFinite(e)) {
        return { error: 'invalid_energy', message: `Track "${label}" energy must be 1–5.` };
      }
      energy = Math.min(5, Math.max(1, e));
    }

    tracks.push({
      id,
      label,
      bpm: roundTo(bpm, 2),
      camelot,
      keyName,
      shortKey: meta.shortKey,
      ...(durationSec !== undefined ? { durationSec } : {}),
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
    parts.push(`${fromTrack.camelot} → ${toTrack.camelot} relative pivot: filter outgoing mids slightly and swap bassline on the drop to shift major/minor mood seamlessly.`);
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

function buildFilenameAudit(orderedTracks, outlierMap) {
  const bpmTokenRe = /(?:^|[_\-\s(\[])\d{2,3}(?:\.\d+)?\s*bpm(?:$|[_\-\s)\].])/i;
  const camelotTokenRe = /(?:^|[_\-\s(\[])(?:1[0-2]|[1-9])[AB](?:$|[_\-\s)\].])/i;

  const items = orderedTracks.map((track) => {
    const outlier = outlierMap.get(track.id);
    const effectiveBpm = outlier ? outlier.suggestedBpm : track.bpm;
    const hasBpm = bpmTokenRe.test(track.label);
    const hasKey = camelotTokenRe.test(track.label);
    const cleanTitle = track.label
      .replace(/\.(wav|mp3|m4a|aiff|flac)$/i, '')
      .replace(/(?:^|[_\-\s])(?:\d{2,3}(?:\.\d+)?\s*bpm|(?:1[0-2]|[1-9])[AB])(?=$|[_\-\s])/gi, ' ')
      .replace(/[^a-zA-Z0-9\s_-]/g, ' ')
      .replace(/[\s_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Track';
    const suggestedFilename = `${effectiveBpm}BPM_${track.camelot}_${cleanTitle}.wav`;

    let status = 'pass';
    let issue = 'Matches BPM_Key_Title studio naming standard.';
    if (outlier) {
      status = 'fix-bpm';
      issue = `Outlier BPM (${track.bpm} → ${effectiveBpm} BPM) will mis-sort in CDJ/DAW browsers.`;
    } else if (!hasBpm || !hasKey) {
      status = 'rename';
      issue = !hasBpm && !hasKey
        ? 'Missing both BPM and Camelot key tags in title.'
        : !hasBpm
          ? 'Missing explicit BPM tag for fast crate sorting.'
          : 'Missing Camelot key code for harmonic wheel lookup.';
    }

    return {
      trackId: track.id,
      currentLabel: track.label,
      suggestedFilename,
      status,
      issue,
    };
  });

  const needsRenameCount = items.filter((i) => i.status !== 'pass').length;
  return {
    standard: 'BPM_Key_Title',
    compliantCount: items.length - needsRenameCount,
    needsRenameCount,
    items,
  };
}

function buildDawChecklist(dawTarget, orderedTracks, outliers, transitions, filenameAudit) {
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
          detail: filenameAudit.needsRenameCount > 0
            ? `${filenameAudit.needsRenameCount} of ${orderedTracks.length} tracks lack full BPM_Key_Title tags — rename in LoopBatch before saving your Live Pack.`
            : 'All track labels follow BPM_Key_Title conventions for instant Live Browser search.',
          priority: filenameAudit.needsRenameCount > 0 ? 'medium' : 'normal',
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
          detail: filenameAudit.needsRenameCount > 0
            ? `${filenameAudit.needsRenameCount} tracks should use BPM_Key_Title naming and Alphanumeric Key display (8A/9A) for quick CDJ browse.`
            : 'Track titles already align with BPM_Key_Title USB sorting.',
          priority: filenameAudit.needsRenameCount > 0 ? 'medium' : 'normal',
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
          detail: filenameAudit.needsRenameCount > 0
            ? `${filenameAudit.needsRenameCount} tracks are missing BPM or Camelot prefixes — batch rename in LoopBatch before importing into your Serato crate.`
            : 'Crate labels are clean and ready for Serato Key/BPM column sorting.',
          priority: filenameAudit.needsRenameCount > 0 ? 'medium' : 'normal',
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
          detail: filenameAudit.needsRenameCount > 0
            ? `${filenameAudit.needsRenameCount} stems lack explicit BPM & Camelot tags — rename with LoopBatch so your FL Browser stays searchable.`
            : 'Stem filenames match BPM_Key_Title studio naming conventions.',
          priority: filenameAudit.needsRenameCount > 0 ? 'medium' : 'normal',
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

  const filenameAudit = buildFilenameAudit(ordered, outlierMap);
  const dawPrep = buildDawChecklist(dawTarget, ordered, outliers, transitions, filenameAudit);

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
    privacyNotice: 'Zero audio uploaded — analyzed BPM, Camelot key, and short track labels only.',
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
      ...(t.durationSec !== undefined ? { durationSec: t.durationSec } : {}),
      hasTempoOutlier: t.hasTempoOutlier,
    })),
    transitions,
    dawChecklist: dawPrep.items,
    filenameAudit,
  };
}

function resolveLlmConfig(env) {
  const apiKey = String(env?.AI_API_KEY || env?.OPENAI_API_KEY || env?.DEEPSEEK_API_KEY || '').trim();
  if (!apiKey) return null;
  const usingDeepseekDefault = !env?.AI_API_KEY && !env?.OPENAI_API_KEY && Boolean(env?.DEEPSEEK_API_KEY);
  const rawBase = String(env?.AI_BASE_URL || (usingDeepseekDefault ? 'https://api.deepseek.com/v1' : 'https://api.openai.com/v1')).trim();
  const baseUrl = rawBase.replace(/\/+$/, '');
  const model = String(env?.AI_MODEL || (baseUrl.includes('deepseek') ? 'deepseek-chat' : 'gpt-4o-mini')).trim();
  return { apiKey, baseUrl, model };
}

function validateAndMergeLlmOutput(parsed, baseline) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const summary = typeof parsed.summary === 'string' ? cleanText(parsed.summary, 320) : '';
  if (!summary || checkUnsafeString(summary)) return null;

  // Validate transition tips array (optional partial override by transition index)
  const tipByIndex = new Map();
  if (Array.isArray(parsed.transitionTips)) {
    for (const item of parsed.transitionTips) {
      if (!item || typeof item !== 'object') return null;
      const idx = Number(item.index);
      const tip = cleanText(item.producerTip, 260);
      const blendWindow = item.blendWindow ? cleanText(item.blendWindow, 48) : '';
      if (!Number.isInteger(idx) || idx < 1 || idx > baseline.transitions.length || !tip) return null;
      if (checkUnsafeString(tip) || (blendWindow && checkUnsafeString(blendWindow))) return null;
      tipByIndex.set(idx, { producerTip: tip, blendWindow });
    }
  }

  // Validate optional extra DAW tip
  let extraChecklistItem = null;
  if (parsed.dawProTip && typeof parsed.dawProTip === 'object') {
    const title = cleanText(parsed.dawProTip.title, 80);
    const detail = cleanText(parsed.dawProTip.detail, 220);
    if (title && detail && !checkUnsafeString(title) && !checkUnsafeString(detail)) {
      extraChecklistItem = {
        id: 'ai-producer-tip',
        title,
        detail,
        priority: 'medium',
      };
    }
  }

  const mergedTransitions = baseline.transitions.map((tr) => {
    const override = tipByIndex.get(tr.index);
    if (!override) return tr;
    return {
      ...tr,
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

async function enhanceWithLlm(baseline, config, fetchImpl) {
  const promptPayload = {
    energyCurve: baseline.energyCurve,
    dawTarget: baseline.dawTarget,
    metrics: baseline.metrics,
    outliers: baseline.outliers.map((o) => ({
      label: o.label,
      detectedBpm: o.detectedBpm,
      suggestedBpm: o.suggestedBpm,
      direction: o.direction,
    })),
    orderedTracks: baseline.orderedTracks.map((t) => ({
      position: t.position,
      label: t.label,
      bpm: t.bpm,
      effectiveBpm: t.effectiveBpm,
      camelot: t.camelot,
      energy: t.energy,
    })),
    transitions: baseline.transitions.map((tr) => ({
      index: tr.index,
      from: `${tr.fromLabel} (${tr.fromEffectiveBpm} BPM, ${tr.fromCamelot})`,
      to: `${tr.toLabel} (${tr.toEffectiveBpm} BPM, ${tr.toCamelot})`,
      compatibility: tr.compatibilityLabel,
      pitchShiftPct: tr.pitchShiftPct,
      keyLockWarning: tr.keyLockWarning,
      blendWindow: tr.blendWindow,
    })),
  };

  const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.35,
      max_tokens: 900,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: [
            'You are a touring club DJ and mastering engineer writing concise booth cue notes.',
            'Return strict JSON with keys:',
            '- "summary": string (max 240 chars, actionable producer overview referencing exact BPM range and harmonic flow)',
            '- "transitionTips": array of { "index": number, "blendWindow": string (max 40 chars), "producerTip": string (max 200 chars, specific EQ/filter/key-lock cue) }',
            '- "dawProTip": { "title": string (max 64 chars), "detail": string (max 180 chars) } tailored to the requested dawTarget.',
            'Never include emails, URLs, file paths, or markdown fences.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify(promptPayload),
        },
      ],
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) return null;
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) return null;

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  return validateAndMergeLlmOutput(parsed, baseline);
}

export async function handleAiSetFlow(request, env = {}, fetchImpl = fetch) {
  const incoming = new URL(request.url);

  if (request.method !== 'POST') {
    return apiJson({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }

  const reqOrigin = request.headers.get('origin');
  if (reqOrigin && reqOrigin !== incoming.origin) {
    return apiJson({ error: 'invalid_origin' }, 403);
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
