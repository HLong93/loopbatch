export type DjSoftwareId = 'rekordbox' | 'serato' | 'traktor' | 'ableton'

export type TagNamingStyle = 'suffix' | 'prefix' | 'bracket'

export type TagTierPreview = 'free' | 'pro'

export interface DjPresetSpec {
  id: DjSoftwareId
  label: string
  shortLabel: string
  recommendedStyle: TagNamingStyle
  crateFocus: string
  id3Note: string
  usbTip: string
}

export interface SampleCrateTrack {
  id: string
  originalFilename: string
  bpm: number
  camelot: string
  musicalKey: string
  bars: number
  sizeMb: number
  note: string
}

export interface FormattedCrateRow {
  id: string
  originalFilename: string
  bpm: number
  camelot: string
  musicalKey: string
  bars: number
  sizeMb: number
  note: string
  freeFilename: string
  proFilename: string
  includedInFreeBatch: boolean
}

export const DJ_PRESETS: readonly DjPresetSpec[] = [
  {
    id: 'rekordbox',
    label: 'Rekordbox / CDJ USB',
    shortLabel: 'Rekordbox',
    recommendedStyle: 'prefix',
    crateFocus: 'Leading BPM puts club tools in tempo order inside CDJ/XDJ folder browse.',
    id3Note:
      'Rekordbox reads existing ID3 Title/BPM frames when importing into Collection, while Filename sort and USB Folder view use the exported filename directly.',
    usbTip:
      'Extract LoopBatch-Pro.zip into a fresh folder on your FAT32/exFAT staging drive so original masters stay untouched.',
  },
  {
    id: 'serato',
    label: 'Serato DJ Pro',
    shortLabel: 'Serato',
    recommendedStyle: 'suffix',
    crateFocus: 'Suffix BPM + Camelot keeps vocal/dub edits grouped together by track stem.',
    id3Note:
      'LoopBatch keeps original MP3/WAV audio bytes and ID3 frames intact—use mapping.csv to reconcile filenames if Serato shows legacy embedded tags.',
    usbTip:
      'Drag the extracted folder straight into a new Serato Crate, then verify half-time readings (70 vs 140) before locking beatgrids.',
  },
  {
    id: 'traktor',
    label: 'Traktor Pro',
    shortLabel: 'Traktor',
    recommendedStyle: 'bracket',
    crateFocus: 'Bracketed [BPM] tags stand out cleanly in Remix Deck slot lists and stem folders.',
    id3Note:
      'Traktor stores beatgrid metadata in its own stripe/NML database; byte-identical copies avoid re-encoding artifacts on WAV and MP3 loops.',
    usbTip:
      'Import the renamed ZIP folder into your Remix Sets directory and keep mapping.csv beside the folder as a plain-text audit sheet.',
  },
  {
    id: 'ableton',
    label: 'Ableton / FL Studio',
    shortLabel: 'Ableton / FL',
    recommendedStyle: 'suffix',
    crateFocus: 'Suffix tags keep drum, bass, and perc stems grouped by instrument inside DAW Browser.',
    id3Note:
      'WAV files in DAW sample browsers rely primarily on filenames—consistent BPM + Key suffixes speed up drag-and-drop auditioning.',
    usbTip:
      'Verify 4-bar / 8-bar loop length and turn off Auto-Warp on long promo edits if your DAW misreads sparse intros.',
  },
] as const

export const SAMPLE_DJ_CRATE: readonly SampleCrateTrack[] = [
  {
    id: 'trk-1',
    originalFilename: 'Promo_Acid_Tool_v3.wav',
    bpm: 128,
    camelot: '8A',
    musicalKey: 'Am',
    bars: 8,
    sizeMb: 2.6,
    note: 'Unreleased club tool',
  },
  {
    id: 'trk-2',
    originalFilename: 'LateNight_Perc_Loop.mp3',
    bpm: 124,
    camelot: '11A',
    musicalKey: 'F#m',
    bars: 8,
    sizeMb: 0.6,
    note: 'VBR 320 kbps MP3',
  },
  {
    id: 'trk-3',
    originalFilename: 'Sub_Break_Take2.wav',
    bpm: 140,
    camelot: '4A',
    musicalKey: 'Fm',
    bars: 4,
    sizeMb: 1.4,
    note: 'Half-time checked (70 → 140)',
  },
  {
    id: 'trk-4',
    originalFilename: 'sub_break_take2.wav',
    bpm: 140,
    camelot: '4A',
    musicalKey: 'Fm',
    bars: 4,
    sizeMb: 1.4,
    note: 'Case-collision safe (_2)',
  },
] as const

export const PRIVACY_AUDIT_STEPS = [
  {
    step: '01',
    title: 'Open DevTools → Network → Fetch/XHR',
    detail:
      'Press F12 (or Cmd+Opt+I on Mac) before selecting any audio file so you can watch every outgoing request in real time.',
  },
  {
    step: '02',
    title: 'Toggle Offline mode (or Airplane Mode)',
    detail:
      'Once this page finishes loading, switch the DevTools Network throttling dropdown to "Offline". No cloud API can be reached.',
  },
  {
    step: '03',
    title: 'Drop unreleased WAV, MP3 or M4A files',
    detail:
      'Web Audio API + bundled WebAssembly mpg123 decode your audio strictly inside local browser RAM and build the renamed ZIP with 0 bytes uploaded.',
  },
] as const

export const ARCHITECTURE_COMPARISON_ROWS = [
  {
    criterion: 'Where audio bytes run',
    loopbatch: '100% browser RAM (Web Audio + WASM MP3)',
    cloudUploader: 'Uploaded to remote server bucket',
    desktopApp: 'Local disk, often with background telemetry',
  },
  {
    criterion: 'Works with Wi-Fi off / Offline DevTools',
    loopbatch: 'Yes, after initial page load (0 B uploaded)',
    cloudUploader: 'No — fails immediately offline',
    desktopApp: 'Varies — account/license check often required',
  },
  {
    criterion: 'Unreleased dubplates & IDs safety',
    loopbatch: 'Audio bytes & filenames stay on your machine',
    cloudUploader: 'Leaves your device; retention unclear',
    desktopApp: 'Risk of silent diagnostics or cloud sync',
  },
  {
    criterion: 'Batch limit & honest pricing',
    loopbatch: '3 loops Free · 50 loops Pro ($4.99 once) + CSV',
    cloudUploader: 'Strict queue caps or recurring subscription',
    desktopApp: '$58+ desktop license or monthly plan',
  },
] as const

export const DJ_TAGGING_EDGE_CASES = [
  [
    'ID3 TBPM tags vs. filenames in Rekordbox / Serato',
    'DJ software often prioritizes legacy embedded Title/TBPM metadata in its library view even after you rename the file on disk.',
    'LoopBatch keeps original audio bytes untouched and exports clean renamed copies + mapping.csv so your folder view and spreadsheet stay in sync.',
  ],
  [
    'Half-time / double-time traps (70 vs 140, 87 vs 174)',
    'Sparse halftime dubstep, trap, and DnB loops frequently lock onto 0.5× or 2× the tempo you mix at on CDJs.',
    'Audition each row inline and click ½× or 2× before confirming; the exported filename updates immediately before ZIP build.',
  ],
  [
    'Case-insensitive USB / FAT32 filename collisions',
    'macOS APFS, Windows NTFS, and FAT32 CDJ USB sticks treat Break_140BPM.wav and break_140BPM.wav as the same path.',
    'LoopBatch checks normalized lowercase collisions inside every batch and appends _2 automatically so no take is overwritten.',
  ],
  [
    'VBR MP3s & LAME priming silence',
    'Variable-bitrate MP3s fool naive header-duration calculators, and LAME encoders add 26–50 ms of silent padding before beat 1.',
    'Local PCM decoding (Web Audio + WASM mpg123 fallback) measures real transients regardless of VBR frame sizes.',
  ],
  [
    '30-second loop cap vs. full-length DJ tracks',
    'Batch ZIP packaging caps each file at 30 seconds and 8 MB (up to 64 MB total in Pro) so browser RAM stays fast and crash-free.',
    'Use Batch Rename for DJ tools, percussion loops, and sample packs; check full 3–6 minute songs on /mp3-bpm-calculator/ or /bpm-key-detector/.',
  ],
] as const

function splitStemAndExt(filename: string): { stem: string; ext: string } {
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return { stem: filename, ext: '.wav' }
  return {
    stem: filename.slice(0, dot).replace(/[^a-zA-Z0-9._-]+/g, '_'),
    ext: filename.slice(dot).toLowerCase(),
  }
}

export function formatTaggedFilename(
  originalFilename: string,
  bpm: number,
  style: TagNamingStyle,
  options: { camelot?: string; musicalKey?: string; usedLower?: Set<string> } = {},
): string {
  const { stem, ext } = splitStemAndExt(originalFilename)
  const bpmToken = Number.isInteger(bpm) ? String(bpm) : String(+bpm.toFixed(1))
  const keyTag =
    options.camelot && options.musicalKey
      ? `_${options.camelot}_${options.musicalKey}`
      : options.camelot
        ? `_${options.camelot}`
        : ''

  let base: string
  if (style === 'prefix') {
    base = `${bpmToken}BPM${keyTag}_${stem}`
  } else if (style === 'bracket') {
    base = `[${bpmToken}${options.camelot ? ` ${options.camelot}` : ''}] ${stem}${options.musicalKey ? `_${options.musicalKey}` : ''}`
  } else {
    base = `${stem}_${bpmToken}BPM${keyTag}`
  }

  const used = options.usedLower
  if (!used) return `${base}${ext}`

  for (let n = 1; ; n++) {
    const candidate = `${base}${n === 1 ? '' : `_${n}`}${ext}`
    const key = candidate.normalize('NFKC').toLowerCase()
    if (!used.has(key)) {
      used.add(key)
      return candidate
    }
  }
}

export function buildCratePreview(style: TagNamingStyle): FormattedCrateRow[] {
  const freeUsed = new Set<string>()
  const proUsed = new Set<string>()
  return SAMPLE_DJ_CRATE.map((track, idx) => ({
    ...track,
    freeFilename: formatTaggedFilename(track.originalFilename, track.bpm, style, {
      usedLower: freeUsed,
    }),
    proFilename: formatTaggedFilename(track.originalFilename, track.bpm, style, {
      camelot: track.camelot,
      musicalKey: track.musicalKey,
      usedLower: proUsed,
    }),
    includedInFreeBatch: idx < 3,
  }))
}

function csvCell(value: string | number): string {
  const raw = String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export function buildMappingCsvPreview(rows: readonly FormattedCrateRow[]): string {
  const header = 'original_filename,exported_filename,bpm,key,camelot'
  const body = rows.map((row) =>
    [
      csvCell(row.originalFilename),
      csvCell(row.proFilename),
      csvCell(row.bpm),
      csvCell(row.musicalKey),
      csvCell(row.camelot),
    ].join(','),
  )
  return [header, ...body].join('\n')
}
