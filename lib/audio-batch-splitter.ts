import {
  FREE_MAX_LOOPS,
  PRO_ALLOWED_EXT,
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
} from './pro-pack.ts'
import { formatBatchSize } from './batch-offer.ts'

export {
  FREE_MAX_LOOPS,
  PRO_ALLOWED_EXT,
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
  formatBatchSize,
}

export const MAX_LOOP_DURATION_SEC = 30
export const MAX_LOOP_DURATION_TOLERANCE_SEC = 30.001

export type AudioFormat = 'wav' | 'mp3' | 'm4a' | 'unsupported'

export type ExclusionCode =
  | 'empty_file'
  | 'unsupported_format'
  | 'damaged_header'
  | 'too_large'
  | 'too_long'

export type DurationSource =
  | 'wav_header'
  | 'browser_metadata'
  | 'fixture'
  | 'manual'
  | 'unverified'

export type PlannerInputItem = {
  id: string
  order: number
  name: string
  size: number
  durationSec: number | null
  durationSource?: DurationSource
  headerError?: string | null
  sampleRate?: number | null
  channels?: number | null
  bitsPerSample?: number | null
}

export type ExclusionReason = {
  code: ExclusionCode
  label: string
  detail: string
  action: string
}

export type ClassifiedItem = PlannerInputItem & {
  format: AudioFormat
  eligible: boolean
  reasons: ExclusionReason[]
}

export type SplitReason =
  | 'initial'
  | 'free_count_cap'
  | 'pro_count_cap'
  | 'pro_size_cap'
  | 'pro_both_caps'

export type PlannedBatch = {
  index: number
  tier: 'free' | 'pro'
  items: ClassifiedItem[]
  totalBytes: number
  bytePct: number
  countPct: number
  splitReason: SplitReason
}

export type PlannerRecommendation =
  | 'fix_files_first'
  | 'free_sufficient'
  | 'compare_free_vs_pro'

export type BatchPlanResult = {
  items: ClassifiedItem[]
  eligible: ClassifiedItem[]
  excluded: ClassifiedItem[]
  totalBytes: number
  eligibleBytes: number
  unverifiedDurationCount: number
  freeBatches: PlannedBatch[]
  proBatches: PlannedBatch[]
  freeSplitPattern: string
  proSplitPattern: string
  recommendation: PlannerRecommendation
}

export type WavHeaderResult = {
  valid: boolean
  error?: string
  audioFormat?: number
  sampleRate?: number
  channels?: number
  bitsPerSample?: number
  durationSec: number | null
  dataBytes?: number
  needsMoreBytes?: boolean
}

export type HeaderInspectResult = {
  format: AudioFormat
  valid: boolean
  error?: string
  wavMeta?: WavHeaderResult
}

export type PlannerFixture = {
  id: 'starter-7' | 'sample-28' | 'library-56'
  label: string
  shortLabel: string
  description: string
  items: PlannerInputItem[]
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  if (start + len > bytes.byteLength) return ''
  let out = ''
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[start + i])
  }
  return out
}

export function detectAudioFormat(name: string): AudioFormat {
  const match = name.match(/\.(wav|mp3|m4a)$/i)
  if (!match) return 'unsupported'
  const ext = match[1].toLowerCase()
  if (ext === 'wav' || ext === 'mp3' || ext === 'm4a') return ext
  return 'unsupported'
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return 'Unverified'
  }
  if (seconds < 10) return `${seconds.toFixed(1)}s`
  return `${Number.isInteger(seconds) ? seconds.toFixed(0) : seconds.toFixed(1)}s`
}

export function formatBytesExact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes === PRO_MAX_TOTAL_BYTES) return '64 MB'
  if (bytes === PRO_MAX_FILE_BYTES) return '8 MB'
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`
  return `${Math.round(bytes)} B`
}

export function parseWavHeaderMetadata(
  bytes: Uint8Array,
  totalFileSize?: number,
): WavHeaderResult {
  if (bytes.byteLength < 12) {
    return {
      valid: false,
      error: 'WAV header is shorter than 12 bytes. Export a fresh PCM WAV.',
      durationSec: null,
    }
  }
  const riff = readAscii(bytes, 0, 4)
  const wave = readAscii(bytes, 8, 4)
  if (riff !== 'RIFF' || wave !== 'WAVE' || bytes.byteLength < 44) {
    return {
      valid: false,
      error: 'Invalid or truncated RIFF/WAVE header. Export a fresh PCM WAV.',
      durationSec: null,
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let audioFormat: number | undefined
  let channels: number | undefined
  let sampleRate: number | undefined
  let byteRate = 0
  let bitsPerSample: number | undefined
  let dataBytes: number | undefined
  let sawFmt = false
  let sawData = false
  let needsMoreBytes = false

  let offset = 12
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readAscii(bytes, offset, 4)
    const chunkSize = view.getUint32(offset + 4, true)
    const payloadOffset = offset + 8

    if (chunkId === 'fmt ') {
      if (chunkSize >= 16 && payloadOffset + 16 <= bytes.byteLength) {
        audioFormat = view.getUint16(payloadOffset, true)
        channels = view.getUint16(payloadOffset + 2, true)
        sampleRate = view.getUint32(payloadOffset + 4, true)
        byteRate = view.getUint32(payloadOffset + 8, true)
        bitsPerSample = view.getUint16(payloadOffset + 14, true)
        sawFmt = true
      } else if (payloadOffset + chunkSize > bytes.byteLength) {
        needsMoreBytes = true
        break
      }
    } else if (chunkId === 'data') {
      if (chunkSize === 0) {
        return {
          valid: false,
          error: 'WAV data chunk contains zero audio bytes. Re-export the loop.',
          audioFormat,
          sampleRate,
          channels,
          bitsPerSample,
          durationSec: null,
          dataBytes: 0,
        }
      }
      if (
        totalFileSize !== undefined &&
        chunkSize !== 0xffffffff &&
        chunkSize > totalFileSize - payloadOffset
      ) {
        return {
          valid: false,
          error: 'WAV data chunk size exceeds file length (truncated or damaged).',
          audioFormat,
          sampleRate,
          channels,
          bitsPerSample,
          durationSec: null,
          dataBytes: chunkSize,
        }
      }
      dataBytes = chunkSize === 0xffffffff ? undefined : chunkSize
      sawData = true
      if (sawFmt) break
    }

    const step = 8 + chunkSize + (chunkSize % 2)
    if (step <= 8 && chunkSize > 0) {
      needsMoreBytes = true
      break
    }
    const nextOffset = offset + step
    if (nextOffset > bytes.byteLength) {
      if (!sawData || !sawFmt) {
        needsMoreBytes = true
      }
      break
    }
    offset = nextOffset
  }

  if (needsMoreBytes && (!sawFmt || !sawData)) {
    return {
      valid: true,
      audioFormat,
      sampleRate,
      channels,
      bitsPerSample,
      durationSec: null,
      dataBytes,
      needsMoreBytes: true,
    }
  }

  if (!sawData && totalFileSize !== undefined && totalFileSize <= bytes.byteLength) {
    return {
      valid: false,
      error: 'WAV is missing a valid data chunk. Export a fresh PCM WAV.',
      audioFormat,
      sampleRate,
      channels,
      bitsPerSample,
      durationSec: null,
    }
  }

  const durationSec =
    byteRate > 0 && dataBytes !== undefined && dataBytes > 0
      ? dataBytes / byteRate
      : null

  return {
    valid: true,
    audioFormat,
    sampleRate,
    channels,
    bitsPerSample,
    durationSec,
    dataBytes,
  }
}

export function inspectAudioHeaderBytes(
  name: string,
  bytes: Uint8Array,
  totalFileSize?: number,
): HeaderInspectResult {
  const format = detectAudioFormat(name)
  if (format === 'unsupported') {
    return { format, valid: true }
  }
  if (bytes.byteLength < 12) {
    return {
      format,
      valid: false,
      error: 'File header is shorter than 12 bytes or damaged.',
    }
  }

  if (format === 'wav') {
    const wavMeta = parseWavHeaderMetadata(bytes, totalFileSize)
    return {
      format,
      valid: wavMeta.valid,
      error: wavMeta.error,
      wavMeta,
    }
  }

  if (format === 'm4a') {
    const box = readAscii(bytes, 4, 4)
    if (!['ftyp', 'moov', 'free', 'mdat', 'wide'].includes(box)) {
      return {
        format,
        valid: false,
        error: 'Invalid M4A container header. Export an unprotected AAC M4A or PCM WAV.',
      }
    }
    return { format, valid: true }
  }

  // mp3: ID3 tag or MPEG frame sync
  const tag = readAscii(bytes, 0, 3)
  const isSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0
  if (tag !== 'ID3' && !isSync) {
    return {
      format,
      valid: false,
      error: 'Invalid MP3 header (missing ID3 tag or MPEG sync). Export a fresh MP3 or WAV.',
    }
  }
  return { format, valid: true }
}

export function classifyPackItem(item: PlannerInputItem): ClassifiedItem {
  const format = detectAudioFormat(item.name)
  const reasons: ExclusionReason[] = []

  if (!Number.isFinite(item.size) || item.size <= 0) {
    reasons.push({
      code: 'empty_file',
      label: 'Empty file',
      detail: 'File is 0 bytes and contains no audio.',
      action: 'Re-export from your DAW with audible signal before batching.',
    })
  }

  if (!PRO_ALLOWED_EXT.test(item.name)) {
    const extMatch = item.name.match(/\.([a-z0-9]+)$/i)
    const extLabel = extMatch ? `.${extMatch[1].toLowerCase()}` : 'no extension'
    reasons.push({
      code: 'unsupported_format',
      label: 'Unsupported format',
      detail: `${extLabel} is not supported; LoopBatch accepts WAV, MP3, or M4A only.`,
      action: 'Convert locally in your DAW or audio utility before renaming (renaming the extension will not convert audio).',
    })
  }

  if (item.headerError) {
    reasons.push({
      code: 'damaged_header',
      label: 'Damaged header',
      detail: item.headerError,
      action: 'Verify the recording plays locally and export a fresh WAV, MP3, or M4A.',
    })
  }

  if (item.size > PRO_MAX_FILE_BYTES) {
    const overBy = item.size - PRO_MAX_FILE_BYTES
    reasons.push({
      code: 'too_large',
      label: 'Over 8 MB',
      detail: `${formatBytesExact(item.size)} exceeds the 8 MB per-file limit by ${formatBytesExact(overBy)}.`,
      action: 'Trim length or bounce at a lower sample rate/bit depth locally. This planner does not compress files.',
    })
  }

  if (
    item.durationSec !== null &&
    Number.isFinite(item.durationSec) &&
    item.durationSec > MAX_LOOP_DURATION_TOLERANCE_SEC
  ) {
    const overSec = item.durationSec - MAX_LOOP_DURATION_SEC
    reasons.push({
      code: 'too_long',
      label: 'Over 30s',
      detail: `${item.durationSec.toFixed(1)}s exceeds the 30s per-file limit by ${overSec.toFixed(1)}s.`,
      action: 'Trim the clip to 30s or shorter in your DAW. This planner does not cut or split audio.',
    })
  }

  return {
    ...item,
    format,
    eligible: reasons.length === 0,
    reasons,
  }
}

function buildPattern(batches: PlannedBatch[]): string {
  if (!batches.length) return '0'
  return batches.map((b) => String(b.items.length)).join(' + ')
}

export function formatCompactSplitPattern(batches: readonly PlannedBatch[], maxVisible = 6): string {
  if (!batches.length) return '0'
  const sizes = batches.map((b) => b.items.length)
  if (sizes.length <= maxVisible) {
    return sizes.join(' + ')
  }
  if (sizes.every((n) => n === sizes[0])) {
    return `${sizes.length}×${sizes[0]}`
  }
  if (sizes.slice(0, -1).every((n) => n === sizes[0])) {
    return `${sizes.length - 1}×${sizes[0]} + ${sizes[sizes.length - 1]}`
  }
  return `${sizes.slice(0, 3).join(' + ')} + … + ${sizes[sizes.length - 1]} (${sizes.length} batches)`
}

export function planAudioBatches(items: readonly PlannerInputItem[]): BatchPlanResult {
  const ordered = [...items].sort((a, b) => a.order - b.order)
  const classified = ordered.map(classifyPackItem)
  const eligible = classified.filter((item) => item.eligible)
  const excluded = classified.filter((item) => !item.eligible)

  const totalBytes = classified.reduce((sum, item) => sum + Math.max(0, item.size || 0), 0)
  const eligibleBytes = eligible.reduce((sum, item) => sum + Math.max(0, item.size || 0), 0)
  const unverifiedDurationCount = eligible.filter((item) => item.durationSec === null).length

  const freeBatches: PlannedBatch[] = []
  for (const item of eligible) {
    const current = freeBatches[freeBatches.length - 1]
    if (!current || current.items.length >= FREE_MAX_LOOPS) {
      const next: PlannedBatch = {
        index: freeBatches.length + 1,
        tier: 'free',
        items: [item],
        totalBytes: item.size,
        bytePct: Math.min(100, (item.size / (FREE_MAX_LOOPS * PRO_MAX_FILE_BYTES)) * 100),
        countPct: (1 / FREE_MAX_LOOPS) * 100,
        splitReason: freeBatches.length === 0 ? 'initial' : 'free_count_cap',
      }
      freeBatches.push(next)
    } else {
      current.items.push(item)
      current.totalBytes += item.size
      current.bytePct = Math.min(100, (current.totalBytes / (FREE_MAX_LOOPS * PRO_MAX_FILE_BYTES)) * 100)
      current.countPct = (current.items.length / FREE_MAX_LOOPS) * 100
    }
  }

  const proBatches: PlannedBatch[] = []
  for (const item of eligible) {
    const current = proBatches[proBatches.length - 1]
    const overCount = current ? current.items.length >= PRO_MAX_LOOPS : false
    const overBytes = current ? current.totalBytes + item.size > PRO_MAX_TOTAL_BYTES : false

    if (!current || overCount || overBytes) {
      const splitReason: SplitReason = !current
        ? 'initial'
        : overCount && overBytes
          ? 'pro_both_caps'
          : overCount
            ? 'pro_count_cap'
            : 'pro_size_cap'
      proBatches.push({
        index: proBatches.length + 1,
        tier: 'pro',
        items: [item],
        totalBytes: item.size,
        bytePct: Math.min(100, (item.size / PRO_MAX_TOTAL_BYTES) * 100),
        countPct: (1 / PRO_MAX_LOOPS) * 100,
        splitReason,
      })
    } else {
      current.items.push(item)
      current.totalBytes += item.size
      current.bytePct = Math.min(100, (current.totalBytes / PRO_MAX_TOTAL_BYTES) * 100)
      current.countPct = (current.items.length / PRO_MAX_LOOPS) * 100
    }
  }

  const recommendation: PlannerRecommendation =
    eligible.length === 0
      ? 'fix_files_first'
      : eligible.length <= FREE_MAX_LOOPS
        ? 'free_sufficient'
        : 'compare_free_vs_pro'

  return {
    items: classified,
    eligible,
    excluded,
    totalBytes,
    eligibleBytes,
    unverifiedDurationCount,
    freeBatches,
    proBatches,
    freeSplitPattern: buildPattern(freeBatches),
    proSplitPattern: buildPattern(proBatches),
    recommendation,
  }
}

export function csvQuote(value: string): string {
  const safe = /^[\s\p{Cf}\p{Cc}]*[=+@\-\t\r\n]/u.test(value.normalize('NFKC'))
    ? "'" + value
    : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function buildBatchLookup(batches: PlannedBatch[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const batch of batches) {
    for (const item of batch.items) {
      map.set(item.id, batch.index)
    }
  }
  return map
}

export function buildBatchPlanCsv(plan: BatchPlanResult): string {
  const freeLookup = buildBatchLookup(plan.freeBatches)
  const proLookup = buildBatchLookup(plan.proBatches)
  const rows = [
    'Order,Filename,Format,SizeBytes,SizeLabel,DurationSec,Status,FreeBatch,ProBatch,ExclusionReasons',
  ]

  for (const item of plan.items) {
    const durationCell =
      item.durationSec === null ? 'unverified' : item.durationSec.toFixed(1)
    const status = item.eligible ? 'eligible' : 'excluded'
    const freeBatch = item.eligible ? `Free Batch ${freeLookup.get(item.id) ?? ''}` : ''
    const proBatch = item.eligible ? `Pro Batch ${proLookup.get(item.id) ?? ''}` : ''
    const reasonText = item.reasons.map((r) => `${r.label}: ${r.detail}`).join('; ')

    rows.push(
      [
        String(item.order),
        csvQuote(item.name),
        item.format.toUpperCase(),
        String(Math.max(0, Math.round(item.size))),
        csvQuote(formatBytesExact(item.size)),
        durationCell,
        status,
        csvQuote(freeBatch),
        csvQuote(proBatch),
        csvQuote(reasonText),
      ].join(','),
    )
  }

  return rows.join('\r\n') + '\r\n'
}

export function buildBatchPlanText(
  plan: BatchPlanResult,
  tierView: 'both' | 'free' | 'pro' = 'both',
): string {
  const lines: string[] = [
    'LoopBatch Audio Batch Size Plan',
    'Local metadata plan only — audio is never uploaded, trimmed, compressed, or converted.',
    `Total files: ${plan.items.length} (${plan.eligible.length} eligible, ${plan.excluded.length} excluded)`,
    `Eligible total size: ${formatBatchSize(plan.eligibleBytes)}`,
  ]

  if (plan.unverifiedDurationCount > 0) {
    lines.push(
      `Note: ${plan.unverifiedDurationCount} eligible file(s) had unverified duration; /batch/ checks <= 30s on decode.`,
    )
  }

  if (tierView === 'both' || tierView === 'free') {
    lines.push(
      '',
      `FREE PLAN (up to ${FREE_MAX_LOOPS} loops/batch · BPM-only ZIP): ${plan.freeBatches.length} batch(es) [${plan.freeSplitPattern}]`,
    )
    for (const batch of plan.freeBatches) {
      lines.push(
        `  Batch ${batch.index} (${batch.items.length}/${FREE_MAX_LOOPS} loops · ${formatBatchSize(batch.totalBytes)})`,
      )
      for (const item of batch.items) {
        lines.push(
          `    #${item.order} ${item.name} — ${formatBytesExact(item.size)}, ${formatDuration(item.durationSec)}`,
        )
      }
    }
  }

  if (tierView === 'both' || tierView === 'pro') {
    lines.push(
      '',
      `PRO PLAN ($4.99 once · up to ${PRO_MAX_LOOPS} loops & 64 MB/batch · Key/Camelot + mapping.csv): ${plan.proBatches.length} batch(es) [${plan.proSplitPattern}]`,
    )
    for (const batch of plan.proBatches) {
      const capNote =
        batch.splitReason === 'pro_size_cap'
          ? ' [split: 64 MB cap]'
          : batch.splitReason === 'pro_count_cap'
            ? ' [split: 50-loop cap]'
            : batch.splitReason === 'pro_both_caps'
              ? ' [split: 50-loop & 64 MB caps]'
              : ''
      lines.push(
        `  Batch ${batch.index} (${batch.items.length}/${PRO_MAX_LOOPS} loops · ${formatBatchSize(batch.totalBytes)} / 64 MB)${capNote}`,
      )
      for (const item of batch.items) {
        lines.push(
          `    #${item.order} ${item.name} — ${formatBytesExact(item.size)}, ${formatDuration(item.durationSec)}`,
        )
      }
    }
  }

  if (plan.excluded.length > 0) {
    lines.push('', `EXCLUDED / NEEDS LOCAL PREP (${plan.excluded.length} file(s)):`)
    for (const item of plan.excluded) {
      const reasons = item.reasons.map((r) => `${r.label} (${r.detail})`).join(' | ')
      lines.push(`  #${item.order} ${item.name} — ${reasons}`)
    }
  }

  return lines.join('\n')
}

function makeStarter7(): PlannerInputItem[] {
  const specs: Array<[string, number, number]> = [
    ['kick_punch_loop.wav', 1_850_000, 6.0],
    ['snare_tight_roll.wav', 2_420_000, 8.0],
    ['warm_rhodes_chords.wav', 4_120_000, 14.0],
    ['sub_bass_glide.wav', 2_980_000, 10.0],
    ['hat_shaker_top.mp3', 640_000, 16.0],
    ['guitar_riff_dry.wav', 3_840_000, 12.0],
    ['vocal_chop_hook.wav', 2_550_000, 8.5],
  ]
  return specs.map(([name, size, durationSec], idx) => ({
    id: `s7-${idx + 1}`,
    order: idx + 1,
    name,
    size,
    durationSec,
    durationSource: 'fixture',
  }))
}

function makeSample28(): PlannerInputItem[] {
  const items: PlannerInputItem[] = []
  let order = 1
  const push = (name: string, size: number, durationSec: number) => {
    items.push({
      id: `s28-${order}`,
      order,
      name,
      size,
      durationSec,
      durationSource: 'fixture',
    })
    order++
  }

  // 25 eligible loops (~3.1 MB avg -> ~77.5 MB total, forces 64 MB split before 50 loops)
  // Plus 3 excluded items placed realistically inside the original order
  for (let i = 1; i <= 25; i++) {
    if (i === 7) {
      push('master_bus_stem_full.wav', 11_400_000, 28.0) // too_large
    }
    if (i === 15) {
      push('ambient_pad_take_long.wav', 5_900_000, 42.5) // too_long
    }
    if (i === 22) {
      push('analog_arp_archive.flac', 2_600_000, 12.0) // unsupported_format
    }
    const num = String(i).padStart(2, '0')
    const ext = i % 5 === 0 ? 'm4a' : i % 4 === 0 ? 'mp3' : 'wav'
    const size = i % 3 === 0 ? 3_400_000 : i % 2 === 0 ? 3_150_000 : 2_850_000
    const dur = 6 + ((i * 3) % 19)
    const names = [
      'drum_bus',
      'bass_line',
      'synth_stab',
      'perc_groove',
      'chord_loop',
    ]
    push(`${names[(i - 1) % names.length]}_${num}.${ext}`, size, dur)
  }

  return items
}

function makeLibrary56(): PlannerInputItem[] {
  const items: PlannerInputItem[] = []
  let order = 1
  const push = (name: string, size: number, durationSec: number) => {
    items.push({
      id: `l56-${order}`,
      order,
      name,
      size,
      durationSec,
      durationSource: 'fixture',
    })
    order++
  }

  // 54 eligible short loops (~0.95 MB avg -> ~51.3 MB total, hits 50-loop Pro cap under 64 MB)
  // Plus 2 excluded: 0-byte empty file + combined too_large & too_long
  for (let i = 1; i <= 54; i++) {
    if (i === 12) {
      push('corrupt_empty_bounce.wav', 0, 0) // empty_file
    }
    if (i === 39) {
      push('full_bridge_export.wav', 9_400_000, 38.0) // too_large + too_long
    }
    const num = String(i).padStart(2, '0')
    const ext = i % 2 === 0 ? 'mp3' : 'wav'
    const size = ext === 'mp3' ? 620_000 : 1_280_000
    const dur = 3 + (i % 10)
    push(`pack_cut_${num}.${ext}`, size, dur)
  }

  return items
}

export const PLANNER_FIXTURES: PlannerFixture[] = [
  {
    id: 'starter-7',
    label: '7-loop pack (3+3+1 Free)',
    shortLabel: '7 files · 3+3+1',
    description: '7 eligible WAV/MP3 loops totaling 18.4 MB. Splits 3 + 3 + 1 on Free, or 1 batch on Pro.',
    items: makeStarter7(),
  },
  {
    id: 'sample-28',
    label: '28-file pack (64 MB cap + 3 excluded)',
    shortLabel: '28 files · 64 MB cap',
    description: '25 eligible loops (~77.5 MB) plus 1 oversized WAV, 1 clip over 30s, and 1 .flac file.',
    items: makeSample28(),
  },
  {
    id: 'library-56',
    label: '56-file pack (50-loop cap + 2 excluded)',
    shortLabel: '56 files · 50-loop cap',
    description: '54 eligible short loops (~51.3 MB) hitting Pro’s 50-loop cap before 64 MB, plus 2 excluded files.',
    items: makeLibrary56(),
  },
]
