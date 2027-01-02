// Shared client-side Camelot harmonic-graph engine, outlier detector, presets,
// set-sheet exporters (CSV / Markdown), and /api/ai-set-flow client with local fallback.

export type EnergyCurve = 'warmup' | 'peak' | 'journey' | 'cooldown'
export type DawTarget = 'ableton' | 'rekordbox' | 'serato' | 'flstudio'
export type CompatibilityTier = 'exact' | 'neighbor' | 'relative' | 'boost' | 'diagonal' | 'bridge'

export interface CrateTrackInput {
  id: string
  label: string
  bpm: number
  camelot: string
  keyName?: string
  durationSec?: number
  energy?: number
}

export interface TempoOutlier {
  trackId: string
  label: string
  detectedBpm: number
  suggestedBpm: number
  multiplier: 2 | 0.5
  direction: 'double' | 'halve'
  ratio: number
  anchorBpm: number
  confidence: 'high' | 'medium'
  reason: string
}

export interface OrderedTrackResult {
  position: number
  id: string
  label: string
  bpm: number
  effectiveBpm: number
  camelot: string
  keyName: string
  shortKey: string
  energy: number
  durationSec?: number
  hasTempoOutlier: boolean
}

export interface TransitionCueCard {
  index: number
  fromId: string
  toId: string
  fromLabel: string
  toLabel: string
  fromBpm: number
  toBpm: number
  fromEffectiveBpm: number
  toEffectiveBpm: number
  fromCamelot: string
  toCamelot: string
  compatibilityLabel: string
  compatibilityTier: CompatibilityTier
  compatibilityScore: number
  pitchShiftPct: number
  keyLockWarning: boolean
  blendWindow: string
  producerTip: string
  aiEnhanced?: boolean
  needsTempoFix: boolean
}

export interface DawChecklistItem {
  id: string
  title: string
  detail: string
  priority: 'high' | 'medium' | 'normal'
}

export interface FilenameAuditItem {
  trackId: string
  currentLabel: string
  suggestedFilename: string
  status: 'pass' | 'rename' | 'fix-bpm'
  issue: string
}

export interface FilenameAuditResult {
  standard: 'BPM_Key_Title'
  compliantCount: number
  needsRenameCount: number
  items: FilenameAuditItem[]
}

export interface SetFlowMetrics {
  flowScore: number
  anchorBpm: number
  minBpm: number
  maxBpm: number
  trackCount: number
  harmonicLockCount: number
  transitionCount: number
  outlierCount: number
  keyLockWarningCount: number
}

export interface SetFlowResponse {
  ok: true
  mode: 'ai' | 'deterministic'
  privacyNotice: string
  energyCurve: EnergyCurve
  dawTarget: DawTarget
  dawName: string
  metrics: SetFlowMetrics
  summary: string
  outliers: TempoOutlier[]
  orderedTracks: OrderedTrackResult[]
  transitions: TransitionCueCard[]
  dawChecklist: DawChecklistItem[]
  filenameAudit: FilenameAuditResult
}

export interface CratePreset {
  id: string
  padNum: string
  title: string
  subtitle: string
  energyCurve: EnergyCurve
  dawTarget: DawTarget
  tracks: CrateTrackInput[]
}

export const CAMELOT_WHEEL: ReadonlyArray<{
  code: string
  num: number
  letter: 'A' | 'B'
  keyName: string
  shortKey: string
}> = [
  { code: '1A', num: 1, letter: 'A', keyName: 'G# minor', shortKey: 'G#m' },
  { code: '2A', num: 2, letter: 'A', keyName: 'Eb minor', shortKey: 'Ebm' },
  { code: '3A', num: 3, letter: 'A', keyName: 'Bb minor', shortKey: 'Bbm' },
  { code: '4A', num: 4, letter: 'A', keyName: 'F minor', shortKey: 'Fm' },
  { code: '5A', num: 5, letter: 'A', keyName: 'C minor', shortKey: 'Cm' },
  { code: '6A', num: 6, letter: 'A', keyName: 'G minor', shortKey: 'Gm' },
  { code: '7A', num: 7, letter: 'A', keyName: 'D minor', shortKey: 'Dm' },
  { code: '8A', num: 8, letter: 'A', keyName: 'A minor', shortKey: 'Am' },
  { code: '9A', num: 9, letter: 'A', keyName: 'E minor', shortKey: 'Em' },
  { code: '10A', num: 10, letter: 'A', keyName: 'B minor', shortKey: 'Bm' },
  { code: '11A', num: 11, letter: 'A', keyName: 'F# minor', shortKey: 'F#m' },
  { code: '12A', num: 12, letter: 'A', keyName: 'C# minor', shortKey: 'C#m' },
  { code: '1B', num: 1, letter: 'B', keyName: 'B major', shortKey: 'B' },
  { code: '2B', num: 2, letter: 'B', keyName: 'F# major', shortKey: 'F#' },
  { code: '3B', num: 3, letter: 'B', keyName: 'Db major', shortKey: 'Db' },
  { code: '4B', num: 4, letter: 'B', keyName: 'Ab major', shortKey: 'Ab' },
  { code: '5B', num: 5, letter: 'B', keyName: 'Eb major', shortKey: 'Eb' },
  { code: '6B', num: 6, letter: 'B', keyName: 'Bb major', shortKey: 'Bb' },
  { code: '7B', num: 7, letter: 'B', keyName: 'F major', shortKey: 'F' },
  { code: '8B', num: 8, letter: 'B', keyName: 'C major', shortKey: 'C' },
  { code: '9B', num: 9, letter: 'B', keyName: 'G major', shortKey: 'G' },
  { code: '10B', num: 10, letter: 'B', keyName: 'D major', shortKey: 'D' },
  { code: '11B', num: 11, letter: 'B', keyName: 'A major', shortKey: 'A' },
  { code: '12B', num: 12, letter: 'B', keyName: 'E major', shortKey: 'E' },
]

const CAMELOT_LOOKUP = new Map(CAMELOT_WHEEL.map((item) => [item.code, item]))

export const ENERGY_CURVE_OPTIONS: ReadonlyArray<{
  value: EnergyCurve
  label: string
  hint: string
}> = [
  { value: 'warmup', label: 'Warmup', hint: 'Steady climb' },
  { value: 'peak', label: 'Peak', hint: 'Sustained drive' },
  { value: 'journey', label: 'Journey', hint: 'Rise & land' },
  { value: 'cooldown', label: 'Cooldown', hint: 'Smooth release' },
]

export const DAW_TARGET_OPTIONS: ReadonlyArray<{
  value: DawTarget
  label: string
  short: string
}> = [
  { value: 'rekordbox', label: 'Rekordbox', short: 'Rekordbox Grid' },
  { value: 'ableton', label: 'Ableton Live', short: 'Ableton Warp' },
  { value: 'serato', label: 'Serato DJ', short: 'Serato Flip' },
  { value: 'flstudio', label: 'FL Studio', short: 'FL Tempo Sync' },
]

export const CRATE_PRESETS: ReadonlyArray<CratePreset> = [
  {
    id: 'deep-house-warmup',
    padNum: '01',
    title: 'Deep House Warmup 122–128',
    subtitle: '6 loops · 1 half-time tag caught',
    energyCurve: 'warmup',
    dawTarget: 'rekordbox',
    tracks: [
      { id: 'dh1', label: 'Velvet_Sub_Intro.wav', bpm: 122, camelot: '8A', energy: 2, durationSec: 348 },
      { id: 'dh2', label: '124BPM_8A_Rhodes_Drift.wav', bpm: 124, camelot: '8A', energy: 3, durationSec: 364 },
      { id: 'dh3', label: 'Midnight_Dub_Perc.wav', bpm: 63, camelot: '9A', energy: 3, durationSec: 312 },
      { id: 'dh4', label: 'Terrace_Chord_Lift.wav', bpm: 126, camelot: '9B', energy: 4, durationSec: 356 },
      { id: 'dh5', label: '127.5BPM_10B_Acid_Pulse.wav', bpm: 127.5, camelot: '10B', energy: 4, durationSec: 382 },
      { id: 'dh6', label: 'Afterhours_Warehouse_Vox.wav', bpm: 128, camelot: '11B', energy: 5, durationSec: 405 },
    ],
  },
  {
    id: 'halftime-trap-audit',
    padNum: '02',
    title: 'Half-Time Trap Audit 70/140 BPM',
    subtitle: '6 stems · 3 octave misreads',
    energyCurve: 'peak',
    dawTarget: 'serato',
    tracks: [
      { id: 'tr1', label: '140BPM_4A_808_Chrome.wav', bpm: 140, camelot: '4A', energy: 4, durationSec: 196 },
      { id: 'tr2', label: 'Subway_Hat_Roll.wav', bpm: 71, camelot: '4A', energy: 4, durationSec: 184 },
      { id: 'tr3', label: 'Night_Shift_Bell.wav', bpm: 142, camelot: '5A', energy: 5, durationSec: 210 },
      { id: 'tr4', label: 'Sirens_Brass_Chop.wav', bpm: 72.5, camelot: '5B', energy: 5, durationSec: 202 },
      { id: 'tr5', label: '144BPM_6A_Double_Snare.wav', bpm: 144, camelot: '6A', energy: 5, durationSec: 198 },
      { id: 'tr6', label: 'Smoke_Outro_Pad.wav', bpm: 70, camelot: '7A', energy: 3, durationSec: 176 },
    ],
  },
  {
    id: 'peak-techno-journey',
    padNum: '03',
    title: 'Peak Techno Journey 130–138',
    subtitle: '6 tracks · +2 lift & Key-Lock',
    energyCurve: 'journey',
    dawTarget: 'ableton',
    tracks: [
      { id: 'tk1', label: '130BPM_1A_Tunnel_Rumble.wav', bpm: 130, camelot: '1A', energy: 3, durationSec: 390 },
      { id: 'tk2', label: 'Steel_Modular_Lead.wav', bpm: 132, camelot: '2A', energy: 4, durationSec: 372 },
      { id: 'tk3', label: 'Strobe_Arp_Peak.wav', bpm: 138, camelot: '4A', energy: 5, durationSec: 412 },
      { id: 'tk4', label: '135.5BPM_2B_Hypnotic_Chord.wav', bpm: 135.5, camelot: '2B', energy: 5, durationSec: 398 },
      { id: 'tk5', label: 'Concrete_Break_Tool.wav', bpm: 134, camelot: '3A', energy: 4, durationSec: 360 },
      { id: 'tk6', label: '131BPM_1A_Dawn_Horizon.wav', bpm: 131, camelot: '1A', energy: 2, durationSec: 425 },
    ],
  },
]

export function sanitizeTrackLabel(raw: string): string {
  // Strip any accidental pasted OS path prefixes so only a safe basename remains.
  let cleaned = String(raw ?? '').trim()
  cleaned = cleaned.replace(/^.*[\\/]/, '')
  cleaned = cleaned.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned.slice(0, 120) || 'Untitled_Loop'
}

function roundTo(n: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(n * factor) / factor
}

function medianOf(values: number[]): number {
  if (!values.length) return 124
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function scoreCamelotTransition(fromCode: string, toCode: string): {
  label: string
  tier: CompatibilityTier
  score: number
  wheelSteps: number
  harmonicNote: string
} {
  const a = CAMELOT_LOOKUP.get(fromCode.toUpperCase())
  const b = CAMELOT_LOOKUP.get(toCode.toUpperCase())
  if (!a || !b) {
    return {
      label: 'BPM Bridge',
      tier: 'bridge',
      score: 40,
      wheelSteps: 6,
      harmonicNote: 'Unmapped key pair — mix across a percussion-only intro/outro.',
    }
  }
  const diff = (b.num - a.num + 12) % 12
  const dist = Math.min(diff, 12 - diff)

  if (a.num === b.num && a.letter === b.letter) {
    return {
      label: 'Exact Lock',
      tier: 'exact',
      score: 100,
      wheelSteps: 0,
      harmonicNote: 'Identical tonal center — supports long melodic overlays and vocal phrasing.',
    }
  }
  if (a.num === b.num && a.letter !== b.letter) {
    return {
      label: 'Relative Shift',
      tier: 'relative',
      score: 90,
      wheelSteps: 0,
      harmonicNote: 'Relative major/minor pivot — shifts emotional lift while keeping shared notes.',
    }
  }
  if (a.letter === b.letter && dist === 1) {
    const up = diff === 1
    return {
      label: up ? 'Harmonic +1' : 'Harmonic -1',
      tier: 'neighbor',
      score: 94,
      wheelSteps: up ? 1 : -1,
      harmonicNote: up
        ? 'Clockwise +1 fifth step — organic energy lift with 6 of 7 scale tones shared.'
        : 'Counter-clockwise -1 step — deepens warmth and eases tension without clashes.',
    }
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
    }
  }
  if (a.letter !== b.letter && dist === 1) {
    return {
      label: 'Diagonal Blend',
      tier: 'diagonal',
      score: 76,
      wheelSteps: diff === 1 ? 1 : -1,
      harmonicNote: 'Diagonal modal shift — keep mids carved slightly during the 16-bar handoff.',
    }
  }
  return {
    label: 'BPM Bridge',
    tier: 'bridge',
    score: Math.max(36, 68 - dist * 6),
    wheelSteps: diff <= 6 ? diff : diff - 12,
    harmonicNote: 'Non-adjacent Camelot jump — transition over drums, FX tail, or echo-out loop.',
  }
}

export function detectTempoOutliers(tracks: ReadonlyArray<CrateTrackInput>): {
  anchorBpm: number
  outliers: TempoOutlier[]
} {
  if (tracks.length < 2) {
    return { anchorBpm: tracks[0]?.bpm || 124, outliers: [] }
  }

  let bestCluster: CrateTrackInput[] = []
  let bestScore = -1

  for (const seed of tracks) {
    const members = tracks.filter((t) => Math.abs(t.bpm - seed.bpm) / seed.bpm <= 0.14)
    const clusterMedian = medianOf(members.map((m) => m.bpm))
    const inPrimaryGrid = clusterMedian >= 105 && clusterMedian <= 165 ? 0.5 : 0
    const score = members.length + inPrimaryGrid + (clusterMedian >= 80 && clusterMedian <= 175 ? 0.1 : 0)
    if (score > bestScore) {
      bestScore = score
      bestCluster = members
    }
  }

  const anchorBpm = roundTo(medianOf(bestCluster.map((t) => t.bpm)), 2)
  const outliers: TempoOutlier[] = []

  for (const track of tracks) {
    const ratio = track.bpm / anchorBpm
    if (ratio >= 0.42 && ratio <= 0.58) {
      const doubled = roundTo(track.bpm * 2, 2)
      const errPct = Math.abs(doubled - anchorBpm) / anchorBpm
      if (errPct <= 0.16 && doubled <= 240) {
        outliers.push({
          trackId: track.id,
          label: track.label,
          detectedBpm: track.bpm,
          suggestedBpm: doubled,
          multiplier: 2,
          direction: 'double',
          ratio: roundTo(ratio, 2),
          anchorBpm,
          confidence: errPct <= 0.06 ? 'high' : 'medium',
          reason: `Reads at ${roundTo(ratio, 2)}× of the ${anchorBpm} BPM crate median — doubling to ${doubled} BPM locks phrasing to the main grid.`,
        })
      }
    } else if (ratio >= 1.72 && ratio <= 2.32) {
      const halved = roundTo(track.bpm / 2, 2)
      const errPct = Math.abs(halved - anchorBpm) / anchorBpm
      if (errPct <= 0.16 && halved >= 55) {
        outliers.push({
          trackId: track.id,
          label: track.label,
          detectedBpm: track.bpm,
          suggestedBpm: halved,
          multiplier: 0.5,
          direction: 'halve',
          ratio: roundTo(ratio, 2),
          anchorBpm,
          confidence: errPct <= 0.06 ? 'high' : 'medium',
          reason: `Reads at ${roundTo(ratio, 2)}× of the ${anchorBpm} BPM crate median — halving to ${halved} BPM aligns snare and bar count.`,
        })
      }
    }
  }

  return { anchorBpm, outliers }
}

type EnrichedTrack = CrateTrackInput & {
  keyName: string
  shortKey: string
  energy: number
  effectiveBpm: number
  hasTempoOutlier: boolean
}

function targetCurveValue(energyCurve: EnergyCurve, progress: number): number {
  if (energyCurve === 'warmup') return progress
  if (energyCurve === 'cooldown') return 1 - progress
  if (energyCurve === 'peak') {
    return progress < 0.35 ? 0.45 + (progress / 0.35) * 0.55 : 1 - (progress - 0.35) * 0.12
  }
  if (progress <= 0.65) return 0.15 + (progress / 0.65) * 0.85
  return 1 - ((progress - 0.65) / 0.35) * 0.52
}

function computeTrackIntensity(track: EnrichedTrack, minBpm: number, maxBpm: number): number {
  const bpmNorm = maxBpm > minBpm ? (track.effectiveBpm - minBpm) / (maxBpm - minBpm) : 0.5
  const energyNorm = (track.energy - 1) / 4
  return 0.55 * energyNorm + 0.45 * bpmNorm
}

function edgeCost(a: EnrichedTrack, b: EnrichedTrack, energyCurve: EnergyCurve): number {
  const cam = scoreCamelotTransition(a.camelot, b.camelot)
  const harmonicPenalty = (100 - cam.score) * 1.15
  const pitchPct = ((b.effectiveBpm - a.effectiveBpm) / a.effectiveBpm) * 100
  const absPitch = Math.abs(pitchPct)
  let bpmPenalty = absPitch * 3.8
  if (absPitch > 4) bpmPenalty += (absPitch - 4) * 6

  let directionPenalty = 0
  if (energyCurve === 'warmup' && pitchPct < -1.5) directionPenalty = Math.abs(pitchPct) * 3.2
  if (energyCurve === 'cooldown' && pitchPct > 1.5) directionPenalty = pitchPct * 3.2

  return harmonicPenalty + bpmPenalty + directionPenalty
}

function slotCost(track: EnrichedTrack, slotIndex: number, total: number, energyCurve: EnergyCurve, minBpm: number, maxBpm: number): number {
  const progress = total > 1 ? slotIndex / (total - 1) : 0
  const target = targetCurveValue(energyCurve, progress)
  const intensity = computeTrackIntensity(track, minBpm, maxBpm)
  return Math.abs(intensity - target) * 36
}

function solveOrder(enrichedTracks: EnrichedTrack[], energyCurve: EnergyCurve): EnrichedTrack[] {
  const n = enrichedTracks.length
  if (n <= 1) return enrichedTracks

  const bpms = enrichedTracks.map((t) => t.effectiveBpm)
  const minBpm = Math.min(...bpms)
  const maxBpm = Math.max(...bpms)

  if (n <= 10) {
    const states = 1 << n
    const dp = new Float64Array(states * n).fill(Infinity)
    const parent = new Int8Array(states * n).fill(-1)

    for (let i = 0; i < n; i++) {
      const mask = 1 << i
      dp[mask * n + i] = slotCost(enrichedTracks[i], 0, n, energyCurve, minBpm, maxBpm)
    }

    const popcount = (x: number) => {
      let c = 0
      let v = x
      while (v) {
        v &= v - 1
        c++
      }
      return c
    }

    for (let mask = 1; mask < states; mask++) {
      const step = popcount(mask)
      if (step >= n) continue
      for (let last = 0; last < n; last++) {
        if (!(mask & (1 << last))) continue
        const base = dp[mask * n + last]
        if (!Number.isFinite(base)) continue
        for (let next = 0; next < n; next++) {
          if (mask & (1 << next)) continue
          const nextMask = mask | (1 << next)
          const candidate = base
            + edgeCost(enrichedTracks[last], enrichedTracks[next], energyCurve)
            + slotCost(enrichedTracks[next], step, n, energyCurve, minBpm, maxBpm)
          const idx = nextMask * n + next
          if (candidate < dp[idx]) {
            dp[idx] = candidate
            parent[idx] = last
          }
        }
      }
    }

    const full = states - 1
    let bestLast = 0
    let bestCost = Infinity
    for (let i = 0; i < n; i++) {
      if (dp[full * n + i] < bestCost) {
        bestCost = dp[full * n + i]
        bestLast = i
      }
    }

    const order: EnrichedTrack[] = new Array(n)
    let mask = full
    let cur = bestLast
    for (let pos = n - 1; pos >= 0; pos--) {
      order[pos] = enrichedTracks[cur]
      const prev = parent[mask * n + cur]
      mask ^= 1 << cur
      cur = prev
    }
    return order
  }

  const pathScore = (seq: EnrichedTrack[]) => {
    let total = 0
    for (let i = 0; i < seq.length; i++) {
      total += slotCost(seq[i], i, seq.length, energyCurve, minBpm, maxBpm)
      if (i > 0) total += edgeCost(seq[i - 1], seq[i], energyCurve)
    }
    return total
  }

  let bestSeq: EnrichedTrack[] = [...enrichedTracks]
  let bestScore = Infinity

  for (let start = 0; start < n; start++) {
    const used = new Uint8Array(n)
    const seq: EnrichedTrack[] = [enrichedTracks[start]]
    used[start] = 1
    for (let step = 1; step < n; step++) {
      const prev = seq[seq.length - 1]
      let bestIdx = -1
      let bestLocal = Infinity
      for (let cand = 0; cand < n; cand++) {
        if (used[cand]) continue
        const c = edgeCost(prev, enrichedTracks[cand], energyCurve)
          + slotCost(enrichedTracks[cand], step, n, energyCurve, minBpm, maxBpm)
        if (c < bestLocal) {
          bestLocal = c
          bestIdx = cand
        }
      }
      used[bestIdx] = 1
      seq.push(enrichedTracks[bestIdx])
    }
    const sc = pathScore(seq)
    if (sc < bestScore) {
      bestScore = sc
      bestSeq = seq
    }
  }

  let improved = true
  let rounds = 0
  while (improved && rounds < 4) {
    improved = false
    rounds++
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const swapped = [...bestSeq]
        ;[swapped[i], swapped[j]] = [swapped[j], swapped[i]]
        const sc = pathScore(swapped)
        if (sc + 0.01 < bestScore) {
          bestScore = sc
          bestSeq = swapped
          improved = true
        }
      }
    }
  }

  return bestSeq
}

function chooseBlendWindow(tier: CompatibilityTier, absPitch: number): string {
  if (tier === 'exact' && absPitch <= 2) return '32-bar EQ bass-swap'
  if ((tier === 'neighbor' || tier === 'relative') && absPitch <= 3) return '16-bar melodic blend'
  if (tier === 'boost') return '16-bar intro/outro lift'
  if (tier === 'diagonal' && absPitch <= 3.5) return '16-bar intro/outro'
  if (absPitch > 4) return '8-bar breakdown tempo bridge'
  return '8-bar percussive cut / echo-out'
}

export function analyzeCrateLocally(
  tracksInput: ReadonlyArray<CrateTrackInput>,
  energyCurve: EnergyCurve,
  dawTarget: DawTarget,
): SetFlowResponse {
  const safeTracks = tracksInput
    .filter((t) => Number.isFinite(t.bpm) && t.bpm >= 30 && t.bpm <= 300)
    .slice(0, 30)
    .map((t, idx) => {
      const code = t.camelot.toUpperCase()
      const meta = CAMELOT_LOOKUP.get(code) || CAMELOT_WHEEL[7] // 8A fallback
      return {
        id: t.id || `t${idx + 1}`,
        label: sanitizeTrackLabel(t.label),
        bpm: roundTo(t.bpm, 2),
        camelot: meta.code,
        keyName: t.keyName || meta.keyName,
        shortKey: meta.shortKey,
        energy: Math.min(5, Math.max(1, Math.round(t.energy ?? 3))),
        ...(t.durationSec !== undefined ? { durationSec: Math.round(t.durationSec) } : {}),
      }
    })

  const { anchorBpm, outliers } = detectTempoOutliers(safeTracks)
  const outlierMap = new Map(outliers.map((o) => [o.trackId, o]))

  const enriched: EnrichedTrack[] = safeTracks.map((t) => {
    const out = outlierMap.get(t.id)
    return {
      ...t,
      effectiveBpm: out ? out.suggestedBpm : t.bpm,
      hasTempoOutlier: Boolean(out),
    }
  })

  const ordered = solveOrder(enriched, energyCurve)

  const transitions: TransitionCueCard[] = []
  for (let i = 0; i < ordered.length - 1; i++) {
    const from = ordered[i]
    const to = ordered[i + 1]
    const cam = scoreCamelotTransition(from.camelot, to.camelot)
    const pitchShiftPct = roundTo(((to.effectiveBpm - from.effectiveBpm) / from.effectiveBpm) * 100, 2)
    const absPitch = Math.abs(pitchShiftPct)
    const keyLockWarning = absPitch > 4
    const blendWindow = chooseBlendWindow(cam.tier, absPitch)

    const dir = pitchShiftPct > 0 ? `+${pitchShiftPct}%` : `${pitchShiftPct}%`
    const fromOutlier = outlierMap.get(from.id)
    const toOutlier = outlierMap.get(to.id)
    const tipParts: string[] = []
    if (fromOutlier || toOutlier) {
      const flagged = toOutlier || fromOutlier!
      tipParts.push(`Fix ${flagged.direction === 'double' ? 'half-time' : 'double-time'} grid tag on "${flagged.label}" (${flagged.detectedBpm} → ${flagged.suggestedBpm} BPM) first.`)
    }
    if (cam.tier === 'exact') {
      tipParts.push(`Locked in ${from.camelot} (${from.keyName}): ride a ${blendWindow}, swap lows on bar 17, and let chords overlap cleanly.`)
    } else if (cam.tier === 'neighbor') {
      tipParts.push(`${from.camelot} → ${to.camelot} (${cam.label}): bring incoming highs in over a ${blendWindow} with pitch at ${dir}, then drop outgoing bass on phrase bar 9.`)
    } else if (cam.tier === 'relative') {
      tipParts.push(`${from.camelot} → ${to.camelot} relative pivot: filter outgoing mids slightly and swap bassline on the drop to shift major/minor mood cleanly without key clash.`)
    } else if (cam.tier === 'boost') {
      tipParts.push(`${from.camelot} → ${to.camelot} (${cam.label}): cue incoming drop directly after the breakdown for an intentional peak lift.`)
    } else {
      tipParts.push(`${from.camelot} → ${to.camelot} non-adjacent jump: strip melody by looping 4 bars of percussion or rolling a 1/2-beat echo-out before cueing.`)
    }
    if (keyLockWarning) {
      tipParts.push(`Key-Lock required: ${dir} tempo shift exceeds ±4% — engage Master Tempo / Warp Complex Pro to prevent pitch drift.`)
    }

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
      producerTip: tipParts.join(' '),
      needsTempoFix: Boolean(fromOutlier || toOutlier),
    })
  }

  const bpmTokenRe = /(?:^|[_\-\s(\[])\d{2,3}(?:\.\d+)?\s*bpm(?:$|[_\-\s)\].])/i
  const camelotTokenRe = /(?:^|[_\-\s(\[])(?:1[0-2]|[1-9])[AB](?:$|[_\-\s)\].])/i
  const auditItems: FilenameAuditItem[] = ordered.map((track) => {
    const out = outlierMap.get(track.id)
    const effectiveBpm = out ? out.suggestedBpm : track.bpm
    const hasBpm = bpmTokenRe.test(track.label)
    const hasKey = camelotTokenRe.test(track.label)
    const cleanTitle = track.label
      .replace(/\.(wav|mp3|m4a|aiff|flac)$/i, '')
      .replace(/(?:^|[_\-\s])(?:\d{2,3}(?:\.\d+)?\s*bpm|(?:1[0-2]|[1-9])[AB])(?=$|[_\-\s])/gi, ' ')
      .replace(/[^a-zA-Z0-9\s_-]/g, ' ')
      .replace(/[\s_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Track'
    const suggestedFilename = `${effectiveBpm}BPM_${track.camelot}_${cleanTitle}.wav`
    const status: FilenameAuditItem['status'] = out ? 'fix-bpm' : (!hasBpm || !hasKey ? 'rename' : 'pass')
    const issue = out
      ? `Outlier BPM (${track.bpm} → ${effectiveBpm} BPM) will mis-sort in CDJ/DAW browsers.`
      : !hasBpm && !hasKey
        ? 'Missing both BPM and Camelot key tags in title.'
        : !hasBpm
          ? 'Missing explicit BPM tag for fast crate sorting.'
          : !hasKey
            ? 'Missing Camelot key code for harmonic wheel lookup.'
            : 'Matches BPM_Key_Title studio naming standard.'
    return { trackId: track.id, currentLabel: track.label, suggestedFilename, status, issue }
  })

  const needsRenameCount = auditItems.filter((i) => i.status !== 'pass').length
  const filenameAudit: FilenameAuditResult = {
    standard: 'BPM_Key_Title',
    compliantCount: auditItems.length - needsRenameCount,
    needsRenameCount,
    items: auditItems,
  }

  const keyLockCount = transitions.filter((t) => t.keyLockWarning).length
  const maxAbsPitch = transitions.reduce((m, t) => Math.max(m, Math.abs(t.pitchShiftPct)), 0)
  const startBpm = ordered[0]?.effectiveBpm ?? anchorBpm
  const endBpm = ordered[ordered.length - 1]?.effectiveBpm ?? anchorBpm

  const dawNames: Record<DawTarget, string> = {
    ableton: 'Ableton Live',
    rekordbox: 'Pioneer Rekordbox',
    serato: 'Serato DJ Pro',
    flstudio: 'FL Studio',
  }

  const dawChecklists: Record<DawTarget, DawChecklistItem[]> = {
    ableton: [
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
          : `All ${ordered.length} clips sit inside the same octave (${startBpm}–${endBpm} BPM); verify bar 1 downbeat transient before launch.`,
        priority: outliers.length > 0 ? 'high' : 'normal',
      },
      {
        id: 'ableton-tempo',
        title: 'Automate Master Tempo lane smoothly',
        detail: `Ramp Master BPM gradually from ${startBpm} BPM to ${endBpm} BPM across breakdowns so clips glide without audible jumps.`,
        priority: 'normal',
      },
      {
        id: 'ableton-naming',
        title: 'Standardize browser filenames (BPM_Key_Title)',
        detail: needsRenameCount > 0
          ? `${needsRenameCount} of ${ordered.length} tracks lack full BPM_Key_Title tags — rename in LoopBatch before saving your Live Pack.`
          : 'All track labels follow BPM_Key_Title conventions for instant Live Browser search.',
        priority: needsRenameCount > 0 ? 'medium' : 'normal',
      },
    ],
    rekordbox: [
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
        detail: `Set Memory Cue A at the first 16-bar drum intro and Cue B 16 bars before vocal/lead drop across all ${ordered.length} tracks.`,
        priority: 'normal',
      },
      {
        id: 'rb-naming',
        title: 'Audit USB filename & Camelot display',
        detail: needsRenameCount > 0
          ? `${needsRenameCount} tracks should use BPM_Key_Title naming and Alphanumeric Key display (8A/9A) for quick CDJ browse.`
          : 'Track titles already align with BPM_Key_Title USB sorting.',
        priority: needsRenameCount > 0 ? 'medium' : 'normal',
      },
    ],
    serato: [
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
        detail: needsRenameCount > 0
          ? `${needsRenameCount} tracks are missing BPM or Camelot prefixes — batch rename in LoopBatch before importing into your Serato crate.`
          : 'Crate labels are clean and ready for Serato Key/BPM column sorting.',
        priority: needsRenameCount > 0 ? 'medium' : 'normal',
      },
    ],
    flstudio: [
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
        detail: `Create an Automation Clip on Master Tempo stepping smoothly from ${startBpm} to ${endBpm} BPM across bar boundaries.`,
        priority: 'normal',
      },
      {
        id: 'fl-naming',
        title: 'Rename stems to BPM_Key_Title before export',
        detail: needsRenameCount > 0
          ? `${needsRenameCount} stems lack explicit BPM & Camelot tags — rename with LoopBatch so your FL Browser stays searchable.`
          : 'Stem filenames match BPM_Key_Title studio naming conventions.',
        priority: needsRenameCount > 0 ? 'medium' : 'normal',
      },
    ],
  }

  const avgHarmonic = transitions.length
    ? transitions.reduce((sum, t) => sum + t.compatibilityScore, 0) / transitions.length
    : 100
  const avgAbsPitch = transitions.length
    ? transitions.reduce((sum, t) => sum + Math.abs(t.pitchShiftPct), 0) / transitions.length
    : 0
  const flowScore = Math.max(
    25,
    Math.min(100, Math.round(avgHarmonic - avgAbsPitch * 2.1 - outliers.length * 5 - keyLockCount * 4)),
  )

  const effectiveBpms = ordered.map((t) => t.effectiveBpm)
  const minBpm = effectiveBpms.length ? Math.min(...effectiveBpms) : 0
  const maxBpm = effectiveBpms.length ? Math.max(...effectiveBpms) : 0
  const harmonicLocks = transitions.filter((t) => t.compatibilityScore >= 82).length

  const curveLabels: Record<EnergyCurve, string> = {
    warmup: 'Warmup build',
    peak: 'Peak-hour drive',
    journey: 'Full-arc journey',
    cooldown: 'Late-night cooldown',
  }

  const summary = outliers.length > 0
    ? `${curveLabels[energyCurve]} sequenced across ${minBpm}–${maxBpm} BPM with ${harmonicLocks}/${transitions.length} harmonic-safe blends — resolve ${outliers.length} half/double-time BPM outlier${outliers.length === 1 ? '' : 's'} first so beatgrids lock cleanly.`
    : `${curveLabels[energyCurve]} sequenced across ${minBpm}–${maxBpm} BPM with ${harmonicLocks}/${transitions.length} harmonic-safe transitions and zero half/double-time grid conflicts.`

  return {
    ok: true,
    mode: 'deterministic',
    privacyNotice: 'Only ordered BPM, Camelot key, energy level, energy curve and DAW target are sent. Audio, titles and filenames stay on your device.',
    energyCurve,
    dawTarget,
    dawName: dawNames[dawTarget],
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
    dawChecklist: dawChecklists[dawTarget],
    filenameAudit,
  }
}

export async function requestAiSetFlow(
  tracks: ReadonlyArray<CrateTrackInput>,
  energyCurve: EnergyCurve,
  dawTarget: DawTarget,
  fetchImpl: typeof fetch = fetch,
): Promise<{ result: SetFlowResponse; source: 'api' | 'local-fallback' }> {
  const snapshot = tracks.slice(0, 30)
  const localResult = analyzeCrateLocally(snapshot, energyCurve, dawTarget)
  const fallback = { result: localResult, source: 'local-fallback' as const }
  // Only input order links the two sides. Never serialize a local track or display string.
  const wireTracks = snapshot.map((t) => ({
    bpm: roundTo(t.bpm, 2),
    camelot: t.camelot.toUpperCase(),
    energy: Math.min(5, Math.max(1, Math.round(t.energy ?? 3))),
  }))
  if (
    !ENERGY_CURVE_OPTIONS.some((opt) => opt.value === energyCurve) ||
    !DAW_TARGET_OPTIONS.some((opt) => opt.value === dawTarget) ||
    wireTracks.some((t) => !CAMELOT_LOOKUP.has(t.camelot) || !Number.isFinite(t.energy)) ||
    localResult.orderedTracks.length !== snapshot.length
  ) return fallback
  const localIds = new Map(snapshot.map((t, i) => [`t${i + 1}`, t.id || `t${i + 1}`]))

  try {
    const res = await fetchImpl('/api/ai-set-flow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tracks: wireTracks,
        energyCurve,
        dawTarget,
      }),
    })
    if (!res.ok) return fallback
    const payload = (await res.json()) as Partial<SetFlowResponse>
    const { orderedTracks, transitions, dawChecklist } = payload
    if (
      payload.ok !== true || payload.energyCurve !== energyCurve || payload.dawTarget !== dawTarget ||
      !Array.isArray(orderedTracks) || orderedTracks.length !== snapshot.length ||
      orderedTracks.some((t, i) => localIds.get(t.id) !== localResult.orderedTracks[i].id) ||
      !Array.isArray(transitions) || transitions.length !== localResult.transitions.length ||
      transitions.some((tr, i) => tr.fromId !== orderedTracks[i].id || tr.toId !== orderedTracks[i + 1].id) ||
      !Array.isArray(dawChecklist)
    ) return fallback

    // Local cues, filename audit and fixes already contain the original IDs and titles.
    // Only merge new model advice after verifying the same anonymous sequence.
    if (payload.mode === 'deterministic') return { result: localResult, source: 'api' }
    if (payload.mode !== 'ai' || typeof payload.summary !== 'string') return fallback
    const extraTip = dawChecklist.find((item) => item.id === 'ai-producer-tip')
    return {
      source: 'api',
      result: {
        ...localResult,
        mode: 'ai',
        summary: payload.summary,
        transitions: localResult.transitions.map((cue, i) => {
          const remote = transitions[i]
          return remote.aiEnhanced
            ? { ...cue, producerTip: remote.producerTip, blendWindow: remote.blendWindow }
            : cue
        }),
        dawChecklist: extraTip ? [...localResult.dawChecklist, extraTip] : localResult.dawChecklist,
      },
    }
  } catch {
    return fallback
  }
}

function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '')
  // Guard against spreadsheet formula injection (=, +, -, @)
  if (/^[=+\-@]/.test(str)) str = `'${str}`
  if (/[",\r\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`
  return str
}

export function exportSetSheetCsv(result: SetFlowResponse): string {
  const auditById = new Map(result.filenameAudit.items.map((item) => [item.trackId, item]))
  const transitionFromId = new Map(result.transitions.map((tr) => [tr.fromId, tr]))

  const header = [
    'Order',
    'Track Label',
    'Detected BPM',
    'Effective Grid BPM',
    'Camelot',
    'Musical Key',
    'Energy (1-5)',
    'Next Transition',
    'Pitch Shift %',
    'Key-Lock Warning',
    'Blend Window',
    'Suggested Studio Filename',
  ]

  const rows = result.orderedTracks.map((track) => {
    const tr = transitionFromId.get(track.id)
    const audit = auditById.get(track.id)
    return [
      track.position,
      track.label,
      track.bpm,
      track.effectiveBpm,
      track.camelot,
      track.keyName,
      track.energy,
      tr ? `${tr.compatibilityLabel} -> ${tr.toLabel}` : 'Set Closing Track',
      tr ? `${tr.pitchShiftPct > 0 ? '+' : ''}${tr.pitchShiftPct}%` : '—',
      tr ? (tr.keyLockWarning ? 'YES (>4%)' : 'No') : '—',
      tr ? tr.blendWindow : 'Outro',
      audit ? audit.suggestedFilename : track.label,
    ].map(escapeCsvCell).join(',')
  })

  return [header.map(escapeCsvCell).join(','), ...rows].join('\n')
}

export function exportSetSheetMarkdown(result: SetFlowResponse): string {
  const lines: string[] = [
    `# LoopBatch DJ Set-Flow & Mix-Prep Sheet`,
    ``,
    `- **Curve:** ${result.energyCurve.toUpperCase()} · **DAW Target:** ${result.dawName} · **Flow Score:** ${result.metrics.flowScore}/100`,
    `- **Range:** ${result.metrics.minBpm}–${result.metrics.maxBpm} BPM · **Harmonic Locks:** ${result.metrics.harmonicLockCount}/${result.metrics.transitionCount} · **Mode:** ${result.mode}`,
    `- **Summary:** ${result.summary}`,
    ``,
  ]

  if (result.outliers.length > 0) {
    lines.push(`## Half-Time / Double-Time BPM Outliers`, ``)
    for (const o of result.outliers) {
      lines.push(`- **${o.label}**: ${o.detectedBpm} BPM → **${o.suggestedBpm} BPM** (${o.direction === 'double' ? '2×' : '½×'}) — ${o.reason}`)
    }
    lines.push(``)
  }

  lines.push(`## Optimized Harmonic Sequence`, ``)
  lines.push(`| # | Track | BPM | Grid BPM | Camelot | Key | Energy |`)
  lines.push(`| - | ----- | --- | -------- | ------- | --- | ------ |`)
  for (const t of result.orderedTracks) {
    lines.push(`| ${t.position} | ${t.label} | ${t.bpm} | ${t.effectiveBpm} | ${t.camelot} | ${t.keyName} | ${t.energy}/5 |`)
  }
  lines.push(``)

  lines.push(`## Track-by-Track Transition Cues`, ``)
  for (const tr of result.transitions) {
    const pitch = `${tr.pitchShiftPct > 0 ? '+' : ''}${tr.pitchShiftPct}%`
    const lock = tr.keyLockWarning ? ' · **KEY-LOCK REQUIRED**' : ''
    lines.push(`${tr.index}. **${tr.fromLabel}** (${tr.fromEffectiveBpm} BPM / ${tr.fromCamelot}) → **${tr.toLabel}** (${tr.toEffectiveBpm} BPM / ${tr.toCamelot})`)
    lines.push(`   - **${tr.compatibilityLabel}** · Pitch ${pitch}${lock} · Window: \`${tr.blendWindow}\``)
    lines.push(`   - ${tr.producerTip}`)
  }
  lines.push(``)

  lines.push(`## ${result.dawName} Mix-Prep Checklist`, ``)
  for (const item of result.dawChecklist) {
    lines.push(`- [ ] **${item.title}** — ${item.detail}`)
  }
  lines.push(``)
  lines.push(`## Filename Standard Audit (${result.filenameAudit.standard})`, ``)
  for (const item of result.filenameAudit.items) {
    lines.push(`- \`${item.currentLabel}\` → \`${item.suggestedFilename}\` (${item.status})`)
  }
  lines.push(``, `_Generated locally by LoopBatch — audio files never leave your device._`)

  return lines.join('\n')
}
