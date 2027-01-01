export type ZipTier = 'free' | 'pro'

export type RenameTemplateId = 'bpm_only' | 'bpm_camelot_key' | 'indexed_pack'

export type PreviewLoopItem = {
  id: string
  filename: string
  detectedBpm: number
  suggestedBpm: number
  key?: string
  camelot?: string
  flagReason?: 'half-time' | 'double-time'
  note: string
}

export type PreviewPreset = {
  id: string
  label: string
  shortLabel: string
  summary: string
  loops: PreviewLoopItem[]
}

export type RenameTemplateDef = {
  id: RenameTemplateId
  label: string
  pattern: string
  proOnly: boolean
  description: string
}

export type ResolvedLoopRow = {
  id: string
  index: number
  originalFilename: string
  detectedBpm: number
  currentBpm: number
  suggestedBpm: number
  key: string
  camelot: string
  flagReason?: 'half-time' | 'double-time'
  note: string
  corrected: boolean
  matchesSuggestion: boolean
  excludedByFreeCap: boolean
  collisionSuffix: number
  exportedFilename: string
}

export type ZipPreviewSummary = {
  tier: ZipTier
  archiveName: 'LoopBatch.zip' | 'LoopBatch-Pro.zip'
  appliedTemplateId: RenameTemplateId
  appliedPattern: string
  includedCount: number
  excludedCount: number
  correctedCount: number
  collisionCount: number
  flaggedCount: number
  rows: ResolvedLoopRow[]
  mappingCsv: string | null
}

export const FREE_PREVIEW_MAX_LOOPS = 3
export const PRO_MAX_LOOPS = 50
export const PRO_MAX_TOTAL_MB = 64
export const MIN_BPM = 20
export const MAX_BPM = 300

export const PREVIEW_TEMPLATES: readonly RenameTemplateDef[] = [
  {
    id: 'bpm_only',
    label: 'BPM only',
    pattern: '{name}_{bpm}BPM',
    proOnly: false,
    description: 'Available on Free (up to 3 loops) and Pro.',
  },
  {
    id: 'bpm_camelot_key',
    label: 'BPM + Camelot + Key',
    pattern: '{name}_{bpm}BPM_{camelot}_{key}',
    proOnly: true,
    description: 'Pro: omits empty key/Camelot fields cleanly without double underscores.',
  },
  {
    id: 'indexed_pack',
    label: 'Indexed pack order',
    pattern: '{index}_{name}_{bpm}BPM_{camelot}',
    proOnly: true,
    description: 'Pro: zero-padded numbering for ordered sample pack folders.',
  },
] as const

export const TUNEBAT_WORKFLOW_PRESETS: readonly PreviewPreset[] = [
  {
    id: 'trap-half-time',
    label: 'Trap & Drill Pack (70 → 140 BPM Half-Time Fix)',
    shortLabel: 'Trap half-time',
    summary:
      'Sparse half-time snares often read at 70 BPM when the session grid is 140 BPM. Preview 2× fixes, Camelot tags, and the 3-loop Free cap.',
    loops: [
      {
        id: 'trap-1',
        filename: '808_slide_loop.wav',
        detectedBpm: 70,
        suggestedBpm: 140,
        key: 'Fm',
        camelot: '4A',
        flagReason: 'half-time',
        note: 'Half-time estimate against 140 BPM trap grid',
      },
      {
        id: 'trap-2',
        filename: 'hihat_roll_01.wav',
        detectedBpm: 70,
        suggestedBpm: 140,
        flagReason: 'half-time',
        note: 'Percussion only — key omitted cleanly in Pro template',
      },
      {
        id: 'trap-3',
        filename: 'snare_bounce.wav',
        detectedBpm: 140,
        suggestedBpm: 140,
        note: 'Matches session pulse',
      },
      {
        id: 'trap-4',
        filename: 'dark_bell_melody.mp3',
        detectedBpm: 72.5,
        suggestedBpm: 145,
        key: 'Cm',
        camelot: '5A',
        flagReason: 'half-time',
        note: 'Half-time reading — 4th loop illustrates Free 3-loop cap',
      },
      {
        id: 'trap-5',
        filename: 'pad_chop_take2.m4a',
        detectedBpm: 140,
        suggestedBpm: 140,
        key: 'Fm',
        camelot: '4A',
        note: 'Ready to deliver with Pro CSV manifest',
      },
    ],
  },
  {
    id: 'duplicate-handoff',
    label: 'Duplicate Take Folder (Collision-Safe ZIP)',
    shortLabel: 'Duplicate takes',
    summary:
      'Two folders exported a file called break_chop.wav, plus a boom bap kit read at double-time. See automatic _2 suffixing before zipping.',
    loops: [
      {
        id: 'dup-1',
        filename: 'break_chop.wav',
        detectedBpm: 92,
        suggestedBpm: 92,
        note: 'First take named break_chop.wav',
      },
      {
        id: 'dup-2',
        filename: 'break_chop.wav',
        detectedBpm: 92,
        suggestedBpm: 92,
        note: 'Same source filename — gets collision-safe _2 suffix',
      },
      {
        id: 'dup-3',
        filename: 'boom_bap_kit.wav',
        detectedBpm: 180,
        suggestedBpm: 90,
        key: 'Dm',
        camelot: '7A',
        flagReason: 'double-time',
        note: 'Double-time snare/hat subdivisions — apply ½×',
      },
      {
        id: 'dup-4',
        filename: 'rhodes_loop.wav',
        detectedBpm: 90,
        suggestedBpm: 90,
        key: 'Dm',
        camelot: '7A',
        note: 'Harmonic bed in D minor (7A)',
      },
    ],
  },
  {
    id: 'dnb-jungle',
    label: 'DnB & Jungle Stems (87 → 174 BPM Fix)',
    shortLabel: 'DnB 87→174',
    summary:
      'Fast breakbeats frequently settle at 86–87 BPM instead of 172–174 BPM. Double the flagged stems and verify your export manifest.',
    loops: [
      {
        id: 'dnb-1',
        filename: 'amen_chop_01.wav',
        detectedBpm: 87,
        suggestedBpm: 174,
        flagReason: 'half-time',
        note: 'Breakbeat counted at half-time',
      },
      {
        id: 'dnb-2',
        filename: 'reese_bass_stem.wav',
        detectedBpm: 87,
        suggestedBpm: 174,
        key: 'Gm',
        camelot: '6A',
        flagReason: 'half-time',
        note: 'Sustained bass line — verify against kick',
      },
      {
        id: 'dnb-3',
        filename: 'vocal_stutter.mp3',
        detectedBpm: 174,
        suggestedBpm: 174,
        key: 'Gm',
        camelot: '6A',
        note: 'Matches 174 BPM jungle grid',
      },
      {
        id: 'dnb-4',
        filename: 'perc_top_loop.wav',
        detectedBpm: 86,
        suggestedBpm: 172,
        flagReason: 'half-time',
        note: 'Half-time reading at 86 BPM',
      },
    ],
  },
] as const

export function roundBpm(value: number): number {
  return Math.round(value * 100) / 100
}

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return MIN_BPM
  return roundBpm(Math.min(MAX_BPM, Math.max(MIN_BPM, value)))
}

export function applyOctaveStep(bpm: number, factor: 0.5 | 2): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return MIN_BPM
  return clampBpm(bpm * factor)
}

export function formatBpmToken(bpm: number): string {
  const clean = roundBpm(bpm)
  return Number.isInteger(clean) ? String(clean) : String(clean)
}

function splitFilename(filename: string): { stem: string; ext: string } {
  const raw = filename.trim() || 'loop.wav'
  const dot = raw.lastIndexOf('.')
  if (dot >= 0 && dot >= raw.length - 5) {
    const ext = raw.slice(dot).toLowerCase()
    if (/^\.[a-z0-9]{1,4}$/.test(ext)) {
      return { stem: raw.slice(0, dot), ext }
    }
  }
  return { stem: raw, ext: '.wav' }
}

export function sanitizePreviewStem(filename: string): string {
  const { stem } = splitFilename(filename)
  const cleaned = stem
    .normalize('NFKC')
    .replace(/[\x00-\x1f\x7f-\x9f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/[^\p{L}\p{M}\p{N} _#-]/gu, '_')
    .replace(/_+/g, '_')
    .replace(/^[_ .]+|[_ .]+$/g, '')
  let base = Array.from(cleaned).slice(0, 54).join('').replace(/_+/g, '_').replace(/^[_ .]+|[_ .]+$/g, '') || 'loop'
  if (/^(con|aux|prn|nul|com\d|lpt\d)$/i.test(base)) base = '_' + base
  return base
}

export function csvQuote(value: string): string {
  const safe = /^[\s\p{Cf}\p{Cc}]*[=+@\-\t\r\n]/u.test(value.normalize('NFKC')) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function buildStemFromTemplate(
  templateId: RenameTemplateId,
  stem: string,
  bpm: number,
  index: number,
  key: string,
  camelot: string,
): string {
  const bpmToken = `${formatBpmToken(bpm)}BPM`
  const padIndex = String(index + 1).padStart(2, '0')
  let parts: string[]
  if (templateId === 'bpm_camelot_key') {
    parts = [stem, bpmToken, camelot, key]
  } else if (templateId === 'indexed_pack') {
    parts = [padIndex, stem, bpmToken, camelot]
  } else {
    parts = [stem, bpmToken]
  }
  const joined = parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join('_')
    .replace(/_+/g, '_')
    .replace(/^[_ ]+|[_ ]+$/g, '')
  let base = Array.from(joined).slice(0, 54).join('').replace(/_+/g, '_').replace(/^[_ ]+|[_ ]+$/g, '') || 'loop'
  if (/^(con|aux|prn|nul|com\d|lpt\d)$/i.test(base)) base = '_' + base
  return base
}

export function buildZipPreview(
  loops: readonly PreviewLoopItem[],
  options: {
    tier: ZipTier
    templateId: RenameTemplateId
    bpmById?: Readonly<Record<string, number>>
  },
): ZipPreviewSummary {
  const appliedTemplateId: RenameTemplateId = options.tier === 'free' ? 'bpm_only' : options.templateId
  const templateDef = PREVIEW_TEMPLATES.find((t) => t.id === appliedTemplateId) ?? PREVIEW_TEMPLATES[0]
  const used = new Map<string, number>()
  const csvLines = ['Original,Exported,BPM,Key,Camelot']

  let includedCount = 0
  let excludedCount = 0
  let correctedCount = 0
  let collisionCount = 0
  let flaggedCount = 0

  const rows: ResolvedLoopRow[] = loops.map((item, idx) => {
    const rawOverride = options.bpmById?.[item.id]
    const currentBpm =
      typeof rawOverride === 'number' && Number.isFinite(rawOverride)
        ? clampBpm(rawOverride)
        : clampBpm(item.detectedBpm)
    const corrected = Math.abs(currentBpm - item.detectedBpm) >= 0.01
    if (corrected) correctedCount++
    if (item.flagReason) flaggedCount++

    const excludedByFreeCap = options.tier === 'free' && idx >= FREE_PREVIEW_MAX_LOOPS
    const keyVal = options.tier === 'pro' ? (item.key ?? '') : ''
    const camelotVal = options.tier === 'pro' ? (item.camelot ?? '') : ''
    const { ext } = splitFilename(item.filename)
    const cleanStem = sanitizePreviewStem(item.filename)

    let exportedFilename = ''
    let collisionSuffix = 0

    if (excludedByFreeCap) {
      excludedCount++
      exportedFilename = 'Excluded (Free cap: 3 loops/batch)'
    } else {
      includedCount++
      const base = buildStemFromTemplate(appliedTemplateId, cleanStem, currentBpm, idx, keyVal, camelotVal)
      let attempt = 1
      while (true) {
        const candidate = `${base}${attempt === 1 ? '' : `_${attempt}`}${ext}`
        const folded = candidate.normalize('NFKC').toUpperCase().toLowerCase()
        if (!used.has(folded)) {
          used.set(folded, 1)
          exportedFilename = candidate
          collisionSuffix = attempt > 1 ? attempt : 0
          if (attempt > 1) collisionCount++
          break
        }
        attempt++
      }
      if (options.tier === 'pro') {
        csvLines.push(
          [
            csvQuote(item.filename),
            csvQuote(exportedFilename),
            formatBpmToken(currentBpm),
            csvQuote(item.key ?? ''),
            csvQuote(item.camelot ?? ''),
          ].join(','),
        )
      }
    }

    return {
      id: item.id,
      index: idx + 1,
      originalFilename: item.filename,
      detectedBpm: item.detectedBpm,
      currentBpm,
      suggestedBpm: item.suggestedBpm,
      key: item.key ?? '',
      camelot: item.camelot ?? '',
      flagReason: item.flagReason,
      note: item.note,
      corrected,
      matchesSuggestion: Math.abs(currentBpm - item.suggestedBpm) < 0.01,
      excludedByFreeCap,
      collisionSuffix,
      exportedFilename,
    }
  })

  return {
    tier: options.tier,
    archiveName: options.tier === 'pro' ? 'LoopBatch-Pro.zip' : 'LoopBatch.zip',
    appliedTemplateId,
    appliedPattern: templateDef.pattern,
    includedCount,
    excludedCount,
    correctedCount,
    collisionCount,
    flaggedCount,
    rows,
    mappingCsv: options.tier === 'pro' ? csvLines.join('\n') : null,
  }
}
