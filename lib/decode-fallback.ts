// Privacy-safe audio decode failure classification and local recovery guidance.
// Strictly maps file metadata to closed extension/MIME allowlists — never logs
// or exposes filenames, paths, or user-supplied strings.

export type SafeExtBucket =
  | 'wav'
  | 'mp3'
  | 'm4a'
  | 'm4p'
  | 'flac'
  | 'aiff'
  | 'ogg'
  | 'opus'
  | 'aac'
  | 'wma'
  | 'webm'
  | 'mp4'
  | 'mov'
  | 'alac'
  | 'aax'
  | 'caf'
  | 'txt'
  | 'zip'
  | 'other'
  | 'none'

export type SafeMimeBucket =
  | 'audio_wav'
  | 'audio_mpeg'
  | 'audio_mp4'
  | 'audio_flac'
  | 'audio_ogg'
  | 'audio_aiff'
  | 'audio_webm'
  | 'audio_aac'
  | 'audio_other'
  | 'video_other'
  | 'application_other'
  | 'text_other'
  | 'other'
  | 'empty'

export type SafeFormatCategory = {
  ext: SafeExtBucket
  mime: SafeMimeBucket
}

export type DecodeFailureCategory =
  | 'drm_protected'
  | 'non_pcm_container'
  | 'corrupted_header'
  | 'unsupported_codec'
  | 'file_limit'
  | 'read_error'

export type DecodeTelemetryProps = {
  reason: DecodeFailureCategory
  error_code: string
  format_ext: SafeExtBucket
  format_mime: SafeMimeBucket
}

export type DecodeFailureDiagnosis = {
  category: DecodeFailureCategory
  code: string
  message: string
  format: SafeFormatCategory
  badge: string
  headline: string
  causeSummary: string
  localConvertSteps: readonly string[]
  ffmpegCommand: string
  telemetryProps: DecodeTelemetryProps
}

const EXT_MAP: Record<string, SafeExtBucket> = {
  wav: 'wav',
  wave: 'wav',
  mp3: 'mp3',
  mpeg: 'mp3',
  mpga: 'mp3',
  m4a: 'm4a',
  m4p: 'm4p',
  flac: 'flac',
  aiff: 'aiff',
  aif: 'aiff',
  aifc: 'aiff',
  ogg: 'ogg',
  oga: 'ogg',
  opus: 'opus',
  aac: 'aac',
  wma: 'wma',
  webm: 'webm',
  mp4: 'mp4',
  mov: 'mov',
  alac: 'alac',
  aax: 'aax',
  caf: 'caf',
  txt: 'txt',
  zip: 'zip',
}

const NON_PCM_EXTS = new Set<SafeExtBucket>([
  'flac',
  'aiff',
  'ogg',
  'opus',
  'aac',
  'wma',
  'webm',
  'alac',
  'caf',
])

const NON_PCM_MIMES = new Set<SafeMimeBucket>([
  'audio_flac',
  'audio_ogg',
  'audio_aiff',
  'audio_webm',
  'audio_aac',
])

const SAFE_ERROR_CODES = new Set([
  'drm_protected',
  'non_pcm_container',
  'non_pcm_wav',
  'invalid_audio',
  'empty_file',
  'empty_audio',
  'm4a_decode',
  'mp3_decode',
  'wav_decode',
  'decoder_load',
  'unsupported_format',
  'too_large',
  'too_long',
  'multiple_files',
  'read_failed',
  'analysis_failed',
])

export function extractSafeFormatCategory(
  file?: { name?: string; type?: string } | null,
): SafeFormatCategory {
  let ext: SafeExtBucket = 'none'
  const rawName = typeof file?.name === 'string' ? file.name.trim() : ''
  const dotIdx = rawName.lastIndexOf('.')
  if (dotIdx > 0 && dotIdx < rawName.length - 1) {
    const rawExt = rawName.slice(dotIdx + 1).toLowerCase()
    ext = Object.prototype.hasOwnProperty.call(EXT_MAP, rawExt) ? EXT_MAP[rawExt] : 'other'
  }

  let mime: SafeMimeBucket = 'empty'
  const rawMime = typeof file?.type === 'string' ? file.type.split(';')[0].trim().toLowerCase() : ''
  if (rawMime) {
    if (rawMime === 'audio/wav' || rawMime === 'audio/x-wav' || rawMime === 'audio/wave' || rawMime === 'audio/vnd.wave') {
      mime = 'audio_wav'
    } else if (rawMime === 'audio/mpeg' || rawMime === 'audio/mp3' || rawMime === 'audio/x-mpeg') {
      mime = 'audio_mpeg'
    } else if (rawMime === 'audio/mp4' || rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a') {
      mime = 'audio_mp4'
    } else if (rawMime === 'audio/flac' || rawMime === 'audio/x-flac') {
      mime = 'audio_flac'
    } else if (rawMime === 'audio/ogg' || rawMime === 'audio/opus' || rawMime === 'application/ogg') {
      mime = 'audio_ogg'
    } else if (rawMime === 'audio/aiff' || rawMime === 'audio/x-aiff') {
      mime = 'audio_aiff'
    } else if (rawMime === 'audio/webm' || rawMime === 'video/webm') {
      mime = 'audio_webm'
    } else if (rawMime === 'audio/aac' || rawMime === 'audio/aacp') {
      mime = 'audio_aac'
    } else if (rawMime.startsWith('audio/')) {
      mime = 'audio_other'
    } else if (rawMime.startsWith('video/')) {
      mime = 'video_other'
    } else if (rawMime.startsWith('application/')) {
      mime = 'application_other'
    } else if (rawMime.startsWith('text/')) {
      mime = 'text_other'
    } else {
      mime = 'other'
    }
  }

  return { ext, mime }
}

export function classifyDecodeFailure(
  code: string,
  format: SafeFormatCategory,
): DecodeFailureCategory {
  if (code === 'drm_protected' || format.ext === 'm4p' || format.ext === 'aax') {
    return 'drm_protected'
  }
  if (
    code === 'non_pcm_container' ||
    code === 'non_pcm_wav' ||
    (code === 'unsupported_format' && (NON_PCM_EXTS.has(format.ext) || NON_PCM_MIMES.has(format.mime)))
  ) {
    return 'non_pcm_container'
  }
  if (code === 'invalid_audio' || code === 'empty_file' || code === 'empty_audio') {
    return 'corrupted_header'
  }
  if (code === 'too_large' || code === 'too_long' || code === 'multiple_files') {
    return 'file_limit'
  }
  if (code === 'read_failed') {
    return 'read_error'
  }
  return 'unsupported_codec'
}

function buildSafeFfmpegCommand(ext: SafeExtBucket): string {
  const safeExt = ext !== 'none' && ext !== 'other' && ext !== 'txt' && ext !== 'zip' ? ext : 'audio'
  return `ffmpeg -i input.${safeExt} -ar 44100 -ac 2 -c:a pcm_s16le output.wav`
}

const COPY_BY_CATEGORY: Record<
  DecodeFailureCategory,
  {
    badge: string
    headline: string
    causeSummary: string
    localConvertSteps: readonly string[]
  }
> = {
  drm_protected: {
    badge: 'DRM PROTECTED',
    headline: 'DRM-protected audio cannot be decoded in a browser',
    causeSummary:
      'Protected tracks (.m4p, FairPlay .m4a, or locked library downloads) block local Web Audio decoding by design.',
    localConvertSteps: [
      'Bounce or export an unprotected copy from your DAW or recorder as 16-bit or 24-bit PCM WAV.',
      'For purchased library files, use the DRM-free WAV or MP3 stem from your sample pack folder.',
      'Audio stays 100% on your device — never upload protected tracks to random online converters.',
    ],
  },
  non_pcm_container: {
    badge: 'NON-PCM CONTAINER',
    headline: 'Convert this container locally to PCM WAV or MP3',
    causeSummary:
      'LoopBatch decodes standard PCM WAV, MP3, and unprotected AAC M4A locally. FLAC, AIFF, OGG/Opus, WebM, or compressed ADPCM WAV files need a quick local conversion first.',
    localConvertSteps: [
      'In Ableton, FL Studio, Logic, or Audacity: Export Audio -> WAV (16-bit or 24-bit Signed PCM, 44.1/48 kHz) or CBR MP3.',
      'Do not just rename the file extension (e.g. .flac -> .wav) — browsers still inspect the binary container header.',
      'Or convert locally in one zero-upload command with FFmpeg below.',
    ],
  },
  corrupted_header: {
    badge: 'DAMAGED HEADER',
    headline: 'Audio header is incomplete, empty, or corrupted',
    causeSummary:
      'The file is missing a valid RIFF/WAVE, MP3 sync, or MP4 box header — common with truncated downloads, 0-byte stubs, or non-audio files.',
    localConvertSteps: [
      'Check that the file plays cleanly in QuickTime, VLC, or your DAW before dropping it here.',
      'Re-export a fresh 16-bit PCM WAV or 320 kbps MP3 from your original session or sample archive.',
      'Or re-mux/transcode locally with FFmpeg below to rebuild a clean PCM WAV header.',
    ],
  },
  unsupported_codec: {
    badge: 'UNSUPPORTED CODEC',
    headline: 'Your browser could not decode this audio stream',
    causeSummary:
      'Some M4A (ALAC/HE-AAC), 32-bit float/compressed WAV, or exotic VBR MP3 streams are not supported by every browser engine.',
    localConvertSteps: [
      'Re-export locally as standard 16-bit or 24-bit PCM WAV (44.1 kHz or 48 kHz) for universal browser decoding.',
      'If this is an M4A loop, opening it in Safari/Chrome or exporting to PCM WAV resolves most codec mismatches.',
      'Or run the zero-upload local FFmpeg conversion command below.',
    ],
  },
  file_limit: {
    badge: 'BATCH LIMIT',
    headline: 'File exceeds the local browser loop limit',
    causeSummary:
      'Batch processing keeps every loop under 30 seconds and 8 MB so decoding and ZIP packaging stay instant in browser memory.',
    localConvertSteps: [
      'Trim the clip to a 2–8 bar loop (30 seconds max) in your DAW or Audacity.',
      'Export as 16-bit 44.1 kHz PCM WAV or 192–320 kbps MP3 to stay well under 8 MB.',
      'Or test the batch workflow immediately with our 3 built-in WAV loops below.',
    ],
  },
  read_error: {
    badge: 'LOCAL READ ERROR',
    headline: 'Browser could not read the selected file',
    causeSummary:
      'Cloud-only placeholders (iCloud Drive, OneDrive, Dropbox Smart Sync) or locked folders can fail local browser reads.',
    localConvertSteps: [
      'Download or copy the file to a local folder (Desktop or Documents) first.',
      'Ensure the file is not currently open or being written by another DAW export.',
      'Drop the local WAV, MP3, or M4A copy again, or test with 3 built-in loops below.',
    ],
  },
}

export function diagnoseDecodeFailure(
  error: unknown,
  file?: { name?: string; type?: string } | null,
): DecodeFailureDiagnosis {
  const rawCode =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : 'analysis_failed'
  const code = SAFE_ERROR_CODES.has(rawCode) ? rawCode : 'analysis_failed'
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Analysis failed. Try a shorter clip or export a PCM WAV.'

  const format = extractSafeFormatCategory(file)
  const category = classifyDecodeFailure(code, format)
  const template = COPY_BY_CATEGORY[category]
  const ffmpegCommand = buildSafeFfmpegCommand(format.ext)

  return {
    category,
    code,
    message,
    format,
    badge: template.badge,
    headline: template.headline,
    causeSummary: template.causeSummary,
    localConvertSteps: template.localConvertSteps,
    ffmpegCommand,
    telemetryProps: {
      reason: category,
      error_code: code,
      format_ext: format.ext,
      format_mime: format.mime,
    },
  }
}
