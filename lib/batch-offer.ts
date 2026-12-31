import {
  FREE_MAX_LOOPS,
  PRO_ALLOWED_EXT,
  PRO_MAX_FILE_BYTES,
  PRO_MAX_LOOPS,
  PRO_MAX_TOTAL_BYTES,
  checkPack,
  type PackFileLike,
} from './pro-pack.ts'

export type BatchLimitAssessment = {
  existingCount: number
  incomingCount: number
  totalCount: number
  totalBytes: number
  remainingFreeSlots: number
  overFreeLimit: boolean
  fitsProMetadata: boolean
  overMaxLoops: boolean
  overMaxBytes: boolean
  oversizedFileCount: number
  emptyFileCount: number
  unsupportedFileCount: number
  hasInvalidFile: boolean
  validatorError: string | null
}

export type BatchProOfferCopy = {
  heading: string
  body: string
  highlighted: boolean
  needsSplit: boolean
}

export type FreeLimitNoticeCopy = {
  heading: string
  body: string
  dismissLabel: string
}

export function formatBatchSize(bytes: number): string {
  if (bytes === PRO_MAX_TOTAL_BYTES) return '64 MB'
  if (bytes > PRO_MAX_TOTAL_BYTES) {
    if (bytes < 64_100_000) return 'over 64 MB'
    return `${(bytes / 1_000_000).toFixed(1)} MB`
  }
  if (bytes >= 63_950_000) return '63.9 MB'
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1_000))} KB`
}

export function assessBatchAttempt(
  existingFiles: readonly PackFileLike[],
  incomingFiles: readonly PackFileLike[],
  freeLimit = FREE_MAX_LOOPS,
): BatchLimitAssessment {
  const combined = [...existingFiles, ...incomingFiles]
  const existingCount = existingFiles.length
  const incomingCount = incomingFiles.length
  const totalCount = combined.length
  const totalBytes = combined.reduce((sum, file) => sum + Math.max(0, file.size || 0), 0)
  const remainingFreeSlots = Math.max(0, freeLimit - existingCount)
  const overFreeLimit = totalCount > freeLimit
  const overMaxLoops = totalCount > PRO_MAX_LOOPS
  const overMaxBytes = totalBytes > PRO_MAX_TOTAL_BYTES

  let oversizedFileCount = 0
  let emptyFileCount = 0
  let unsupportedFileCount = 0
  for (const file of combined) {
    if (!file.size) emptyFileCount++
    else if (file.size > PRO_MAX_FILE_BYTES) oversizedFileCount++
    if (!PRO_ALLOWED_EXT.test(file.name)) unsupportedFileCount++
  }
  const hasInvalidFile = oversizedFileCount > 0 || emptyFileCount > 0 || unsupportedFileCount > 0

  let validatorError: string | null = null
  try {
    checkPack(combined, true)
  } catch (err) {
    validatorError = err instanceof Error ? err.message : 'Batch exceeds Pro limits.'
  }

  return {
    existingCount,
    incomingCount,
    totalCount,
    totalBytes,
    remainingFreeSlots,
    overFreeLimit,
    fitsProMetadata: validatorError === null,
    overMaxLoops,
    overMaxBytes,
    oversizedFileCount,
    emptyFileCount,
    unsupportedFileCount,
    hasInvalidFile,
    validatorError,
  }
}

export function describeBatchProOffer(
  limitAttempt: BatchLimitAssessment | null,
  exported: boolean,
): BatchProOfferCopy {
  if (limitAttempt && limitAttempt.overFreeLimit) {
    const sizeLabel = formatBatchSize(limitAttempt.totalBytes)
    const perFileCaveat = limitAttempt.hasInvalidFile
      ? ', and keep each file a nonempty WAV, MP3, or M4A up to 8 MB and 30s.'
      : ' (each WAV, MP3, or M4A up to 8 MB and 30s).'

    if (limitAttempt.overMaxLoops && limitAttempt.overMaxBytes) {
      return {
        heading: 'Split into batches — Pro supports up to 50 loops · 64 MB total',
        body: `This ${limitAttempt.totalCount}-loop set (${sizeLabel}) exceeds both Pro per-batch limits (50 loops max and 64 MB total). Split it into smaller batches of up to 50 loops and 64 MB each${perFileCaveat}`,
        highlighted: true,
        needsSplit: true,
      }
    }
    if (limitAttempt.overMaxLoops) {
      return {
        heading: 'Split into batches — Pro supports up to 50 loops · 64 MB total',
        body: `This ${limitAttempt.totalCount}-loop set exceeds Pro’s 50-loop per-batch limit (up to 50 loops and 64 MB total per batch). Split it into batches of up to 50 loops${perFileCaveat}`,
        highlighted: true,
        needsSplit: true,
      }
    }
    if (limitAttempt.overMaxBytes) {
      return {
        heading: 'Split into batches — Pro supports up to 50 loops · 64 MB total',
        body: `This ${limitAttempt.totalCount}-loop set (${sizeLabel}) exceeds Pro’s 64 MB per-batch total (up to 50 loops and 64 MB total per batch). Split it into smaller batches under 64 MB${perFileCaveat}`,
        highlighted: true,
        needsSplit: true,
      }
    }
    if (!limitAttempt.fitsProMetadata) {
      const reasons: string[] = []
      if (limitAttempt.oversizedFileCount > 0) {
        reasons.push(
          limitAttempt.oversizedFileCount === 1
            ? '1 file exceeds 8 MB'
            : `${limitAttempt.oversizedFileCount} files exceed 8 MB`,
        )
      }
      if (limitAttempt.emptyFileCount > 0) {
        reasons.push(
          limitAttempt.emptyFileCount === 1
            ? '1 file is empty'
            : `${limitAttempt.emptyFileCount} files are empty`,
        )
      }
      if (limitAttempt.unsupportedFileCount > 0) {
        reasons.push(
          limitAttempt.unsupportedFileCount === 1
            ? '1 file is not WAV, MP3, or M4A'
            : `${limitAttempt.unsupportedFileCount} files are not WAV, MP3, or M4A`,
        )
      }
      const detail = reasons.length ? `${reasons.join(', ')}. ` : ''
      return {
        heading: 'Check per-file limits — Pro supports up to 50 loops · 64 MB total',
        body: `${detail}Pro supports up to 50 nonempty WAV, MP3, or M4A loops per batch (up to 8 MB and 30s each, 64 MB total). Trim or replace flagged files before running a batch.`,
        highlighted: true,
        needsSplit: false,
      }
    }
    return {
      heading: 'Up to 50 loops per batch · 64 MB total with Pro',
      body: `Your ${limitAttempt.totalCount}-loop selection (${sizeLabel}) is within Pro’s 50-loop and 64 MB batch caps (WAV, MP3, or M4A up to 8 MB and 30s each). Unlock Pro for Key, Camelot tags, and mapping.csv.`,
      highlighted: true,
      needsSplit: false,
    }
  }

  if (exported) {
    return {
      heading: 'ZIP downloaded. Ready for 50-loop packs with Key & CSV?',
      body: 'Up to 50 loops per batch · 64 MB total. Keep your existing audio bytes untouched while adding Key, Camelot codes, and a CSV reference sheet.',
      highlighted: true,
      needsSplit: false,
    }
  }

  return {
    heading: 'Need full sample packs? Step up from 3 to 50 loops',
    body: 'Up to 50 loops per batch · 64 MB total. Keep your existing audio bytes untouched while adding Key, Camelot codes, and a CSV reference sheet.',
    highlighted: false,
    needsSplit: false,
  }
}

export function describeFreeLimitNotice(
  limitAttempt: BatchLimitAssessment,
  canUpgrade: boolean,
): FreeLimitNoticeCopy {
  const {existingCount, incomingCount, totalCount, remainingFreeSlots} = limitAttempt
  const hasRows = existingCount > 0
  const proRightBelow = canUpgrade && !hasRows

  const heading = hasRows
    ? `Adding ${incomingCount} more would make ${totalCount} loops. Free handles up to ${FREE_MAX_LOOPS} per batch.`
    : `You selected ${incomingCount} loops. Free handles up to ${FREE_MAX_LOOPS} per batch.`

  let freePrefix: string
  let dismissLabel: string
  if (!hasRows) {
    freePrefix = `No files were added. Choose up to ${FREE_MAX_LOOPS} loops to rename free`
    dismissLabel = `Choose up to ${FREE_MAX_LOOPS} instead`
  } else if (remainingFreeSlots > 0) {
    const keptText = existingCount === 1 ? 'Your 1 loop stays loaded' : `Your ${existingCount} loops stay loaded`
    const slotText = remainingFreeSlots === 1 ? '1 free slot left' : `${remainingFreeSlots} free slots left`
    freePrefix = `${keptText} (${slotText}). Add up to ${remainingFreeSlots} more free`
    dismissLabel = existingCount === 1 ? 'Keep my 1 loop' : `Keep my ${existingCount} loops`
  } else {
    freePrefix = `Your ${existingCount} loaded loops stay intact (0 free slots left). Export or reset to process more free`
    dismissLabel = `Keep my ${existingCount} loops`
  }

  let proSuffix: string
  if (limitAttempt.overMaxLoops || limitAttempt.overMaxBytes) {
    proSuffix = proRightBelow
      ? ', or split into batches of up to 50 loops and 64 MB total with Pro ($4.99 once) right below.'
      : canUpgrade
        ? ', or split into batches of up to 50 loops and 64 MB total with Pro ($4.99 once) below.'
        : ', or split into batches of up to 50 loops and 64 MB total with LoopBatch Pro ($4.99 once).'
  } else if (!limitAttempt.fitsProMetadata) {
    proSuffix = canUpgrade
      ? ', or check Pro’s file limits below (up to 50 nonempty WAV, MP3, or M4A loops, 8 MB and 30s each, 64 MB total).'
      : ', or check Pro’s file limits (up to 50 nonempty WAV, MP3, or M4A loops, 8 MB and 30s each, 64 MB total).'
  } else {
    proSuffix = proRightBelow
      ? ', or unlock Pro ($4.99 once, up to 50 loops · 64 MB total) right below.'
      : canUpgrade
        ? ', or unlock Pro ($4.99 once, up to 50 loops · 64 MB total) with Key, Camelot tags, and mapping.csv below.'
        : ', or compare LoopBatch Pro ($4.99 once, up to 50 loops · 64 MB total) with Key, Camelot tags, and mapping.csv.'
  }

  return {
    heading,
    body: freePrefix + proSuffix,
    dismissLabel,
  }
}
