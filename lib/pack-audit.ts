import { keys } from './key.ts'

export const maxNames = 500
export const maxInputLength = 300_000

export const advice = {
  bad_length: 'Use 1–255 characters per filename.',
  path: 'Paste a filename only, without folders or slashes.',
  unsafe_char: 'Remove reserved characters, control marks and trailing spaces or dots.',
  reserved_device: 'Replace the Windows device name.',
  mac_metadata: 'Remove this Mac metadata file from the pack.',
  bad_ext: 'Use a WAV, MP3 or M4A filename.',
  missing_name: 'Add a sample name before the tempo.',
  missing_bpm: 'Add an explicit tempo, like 120BPM. A take number is not a tempo.',
  multi_bpm: 'Keep only one BPM tag.',
  bad_bpm: 'Use 1–999 BPM with up to three decimals, like 89.125BPM.',
  bpm_range: 'Use one tempo. Separate take numbers from BPM with an underscore.',
  bad_wheel: 'Use a wheel number from 1 to 12.',
  multi_key: 'Keep one tag per key notation.',
  key_conflict: 'The key tags disagree. Check the key before renaming.',
  too_long: 'Shorten the name so the tagged stem fits in 54 characters.',
} as const
export const warnings = {
  missing_key: 'Add a key after the BPM, or turn off the key check for unpitched sounds.',
  unknown_tag: 'Review unrecognized words after the BPM. They stay in the sample name.',
  check_export: 'Check M4A compatibility in your browser before batch export.',
  device_escaped: 'A leading underscore protects a Windows device name.',
  spacing: 'Use single underscores instead of spaces or repeated separators.',
  casing: 'Check mixed case. Use uppercase BPM, standard key tags and a lowercase extension.',
  collision: 'These names can clash in one folder. Review the numbered previews together.',
} as const

type Issue = keyof typeof advice | keyof typeof warnings
export type AuditRow = {
  row: number
  original: string
  bpm: number | null
  key: string | null
  camelot: string | null
  openKey: string | null
  issues: Issue[]
  suggested: string | null
  group: number | null
}
export function severity(row: AuditRow) {
  if (row.issues.some(code => code in advice)) return 'error'
  return row.issues.length ? 'warn' : 'pass'
}

const device = /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|com\d|lpt\d) *(?:\.|$)/i
const pitch: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
function parseKey(token: string) {
  const wheel = /^([1-9]|1[0-2])([abdm])$/i.exec(token)
  if (wheel) {
    if (/[ab]/i.test(wheel[2])) return { kind: 'camelot', value: token.toUpperCase() }
    const mode = wheel[2].toLowerCase() === 'm' ? 'A' : 'B'
    return { kind: 'open', value: ((Number(wheel[1]) + 6) % 12 + 1) + mode }
  }
  const note = /^([a-gA-G])([#b♯♭]?)(m|M|[mM][iI][nN](?:[oO][rR])?|[mM][aA][jJ](?:[oO][rR])?)?$/u.exec(token)
  if (!note) return null
  const offset = /[#♯]/u.test(note[2]) ? 1 : /[b♭]/u.test(note[2]) ? -1 : 0
  const root = (pitch[note[1].toUpperCase()] + offset + 12) % 12
  const minor = note[3] === 'm' || /^min/i.test(note[3])
  return { kind: 'note', value: keys.find(key => key.root === root && key.m === minor)!.camelot }
}

export type NamingStyle = 'Live' | 'FL' | 'Rekordbox'

function parse(original: string, row: number, requireKey: boolean, style?: NamingStyle): AuditRow {
  const result: AuditRow = { original, row, bpm: null, key: null, camelot: null, openKey: null, issues: [], suggested: null, group: null }
  function flag(issue: Issue) {
    if (!result.issues.includes(issue)) result.issues.push(issue)
  }
  const name = original.normalize('NFKC')
  if (!name.trim() || [...original].length > 255 || [...name].length > 255) {
    flag('bad_length')
    return result
  }
  if (/[\\/]/u.test(name)) flag('path')
  if (/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069<>:"|?*]/u.test(name) || /[ .]$/u.test(name)) flag('unsafe_char')
  if (/^(?:\.{1,2}|\.DS_Store|Icon\r)$/i.test(name) || name.startsWith('._')) flag('mac_metadata')
  if (device.test(name)) flag('reserved_device')
  const dot = name.lastIndexOf('.')
  const ext = dot < 0 ? '' : name.slice(dot + 1).toLowerCase()
  if (!['wav', 'mp3', 'm4a'].includes(ext)) flag('bad_ext')
  if (ext === 'm4a') flag('check_export')
  if (dot <= 0 || !name.slice(0, dot).trim()) flag('missing_name')
  if (severity(result) === 'error') return result

  const stem = name.slice(0, dot)
  if (/\s|[_-]{2,}|[_-]$/.test(stem)) flag('spacing')
  if (ext !== name.slice(dot + 1) || /[a-z][A-Z][a-z]*[A-Z]/.test(stem.replace(/\d+bpm/ig, ''))) flag('casing')
  if (/(?:^|[\s_-])\d+(?:\.\d+)?\s*[-–—~]\s*\d+(?:\.\d+)?bpm(?:$|[\s_-])/i.test(stem)) flag('bpm_range')
  if (/(?:^|[\s_-])[-−]\s*\d+(?:\.\d+)?bpm(?:$|[\s_-])/i.test(stem)) flag('bad_bpm')
  const tokens = stem.split(/[\s_-]+/).filter(Boolean)
  const anchors = tokens.flatMap((word, i) => /bpm$/i.test(word) ? [i] : [])
  if (anchors.length !== 1) {
    flag(anchors.length ? 'multi_bpm' : 'missing_bpm')
    return result
  }
  const anchor = anchors[0]
  const tempo = /^(\d+(?:\.\d{1,3})?)bpm$/i.exec(tokens[anchor])
  if (!tempo || Number(tempo[1]) < 1 || Number(tempo[1]) > 999) flag('bad_bpm')
  if (!tempo || severity(result) === 'error') return result
  if (!tokens[anchor].endsWith('BPM')) flag('casing')
  result.bpm = Number(tempo[1])

  // Only tokens after the tempo are tags. Never infer a key from a prefix or a take number.
  const keep = tokens.slice(0, anchor)
  const kinds = new Set<string>()
  const values = new Set<string>()
  for (let i = anchor + 1; i < tokens.length; i++) {
    let word = tokens[i]
    if (/^[A-Ga-g][#b♯♭]?$/u.test(word) && /^(?:min(?:or)?|maj(?:or)?)$/i.test(tokens[i + 1] || '')) word += tokens[++i]
    const tag = parseKey(word)
    if (!tag) {
      flag(/^\d+[abdm]$/i.test(word) ? 'bad_wheel' : 'unknown_tag')
      keep.push(word)
      continue
    }
    if (/^[a-g]|^\d+[abDM]$/.test(word)) flag('casing')
    if (kinds.has(tag.kind)) flag('multi_key')
    kinds.add(tag.kind)
    values.add(tag.value)
  }
  if (values.size > 1) flag('key_conflict')
  if (!values.size && requireKey) flag('missing_key')
  if (values.size === 1 && !result.issues.includes('multi_key')) {
    const key = keys.find(k => values.has(k.camelot))!
    result.key = key.shortKey
    result.camelot = key.camelot
    result.openKey = ((parseInt(key.camelot, 10) + 4) % 12 + 1) + (key.m ? 'm' : 'd')
  }
  let base = keep.join('_').replace(/[^\p{L}\p{M}\p{N}#_]+/gu, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  if (!base) flag('missing_name')
  if (device.test(base)) {
    base = '_' + base
    flag('device_escaped')
  }
  // Apply the selected tag order before checking length and resolving filename collisions.
  const tags = style === 'Live' ? [result.key] : style === 'FL' ? [result.key, result.camelot]
    : style === 'Rekordbox' ? [result.camelot] : [result.camelot, result.key]
  const proposed = [base, `${result.bpm}BPM`, ...tags].filter(Boolean).join('_')
  if ([...proposed].length > 54) flag('too_long')
  if (severity(result) !== 'error') result.suggested = `${proposed}.${ext}`
  return result
}

function fold(name: string) {
  const normalized = name.normalize('NFKC')
  let end = normalized.length
  while (end && (normalized[end - 1] === ' ' || normalized[end - 1] === '.')) end--
  return normalized.slice(0, end).toUpperCase().toLowerCase().normalize('NFC')
}

function resolveCollisions(rows: AuditRow[]) {
  // An original and a proposed name can connect two different sets of duplicates.
  // Use the first line in each connected group, even if a later row links the sets.
  const parent = rows.map((_, i) => i)
  function root(i: number): number {
    if (parent[i] !== i) parent[i] = root(parent[i])
    return parent[i]
  }
  const originals = new Map<string, number>()
  const targets = new Set<string>()
  const owners = new Map<string, number>()
  rows.forEach((row, i) => {
    const source = fold(row.original)
    if (!originals.has(source)) originals.set(source, i)
    const target = row.suggested && fold(row.suggested)
    if (target) targets.add(target)
    for (const name of target ? [source, target] : [source]) {
      const previous = owners.get(name)
      if (previous === undefined) owners.set(name, i)
      else {
        const a = root(i), b = root(previous)
        parent[Math.max(a, b)] = Math.min(a, b)
      }
    }
  })

  const used = new Set<string>()
  const nextSuffix = new Map<string, number>()
  const groups = new Set<number>()
  rows.forEach((row, i) => {
    if (root(i) !== i) groups.add(root(i))
    if (!row.suggested) return
    const dot = row.suggested.lastIndexOf('.')
    const stem = row.suggested.slice(0, dot), ext = row.suggested.slice(dot)
    const target = fold(row.suggested)
    let suffix = nextSuffix.get(target) ?? 2
    let candidate = target
    if (used.has(target) || (originals.has(target) && originals.get(target) !== i)) {
      do {
        row.suggested = `${stem}_${suffix++}${ext}`
        candidate = fold(row.suggested)
      } while (originals.has(candidate) || targets.has(candidate) || used.has(candidate))
      nextSuffix.set(target, suffix)
    }
    used.add(candidate)
  })
  rows.forEach((row, i) => {
    if (groups.has(root(i))) {
      row.group = rows[root(i)].row
      row.issues.push('collision')
    }
  })
  return groups.size
}

export function audit(names: string[], requireKey = true, style?: NamingStyle) {
  const rows: AuditRow[] = []
  for (const [i, original] of names.entries()) {
    if (!original.trim()) continue
    if (rows.length === maxNames) throw new RangeError('batch_size')
    rows.push(parse(original, i + 1, requireKey, style))
  }
  const counts = { pass: 0, warn: 0, error: 0, collisionGroups: resolveCollisions(rows) }
  for (const row of rows) counts[severity(row)]++
  return { rows, counts }
}

export function previewNames(text: string, style: NamingStyle) {
  if (text.length > maxInputLength) return null
  const names = text.split(/\r\n?|\n/)
  if (names.filter(name => name.trim()).length > maxNames) return null
  return audit(names, true, style)
}

export function auditCsv(rows: AuditRow[]) {
  function quote(value: unknown) {
    const text = String(value ?? '')
    const unsafe = /^[\s\p{Cf}\p{Cc}]*[=+@-]/u.test(text.normalize('NFKC')) || /^[\t\r\n]/.test(text)
    return `"${unsafe ? "'" : ''}${text.replace(/"/g, '""')}"`
  }
  const lines = rows.map(row => [row.row, row.original, row.bpm, row.key, row.camelot, row.issues.join('|'), row.suggested].map(quote).join(','))
  return '\uFEFFrow,original,bpm,key,camelot,issues,suggested\r\n' + lines.join('\r\n') + '\r\n'
}
