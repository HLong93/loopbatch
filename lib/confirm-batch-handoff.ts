export const CONFIRM_BATCH_MAX_SECONDS = 30
export const CONFIRM_BATCH_MAX_FILE_BYTES = 8_000_000
export const CONFIRM_BATCH_ALLOWED_EXT = /\.(wav|mp3|m4a)$/i

export const CONFIRM_BATCH_HREF = '/batch/'
export const CONFIRM_BATCH_LINK_TEXT = 'More loops? Rename up to 3 free per batch'
export const CONFIRM_BATCH_NOTE_TEXT = 'Choose files again. Up to 30 seconds and 8 MB each.'

export type ConfirmBatchHandoffState = {
  confirmed: boolean
  isSample: boolean
  hasResult: boolean
  working: boolean
  hasError: boolean
  bpm: number
  fileName?: string | null
  fileSizeBytes?: number | null
  durationSeconds?: number | null
}

export function isEligibleForConfirmBatchHandoff(state: ConfirmBatchHandoffState): boolean {
  if (!state.confirmed || state.isSample || !state.hasResult || state.working || state.hasError) {
    return false
  }
  if (typeof state.bpm !== 'number' || !Number.isFinite(state.bpm) || state.bpm <= 0) {
    return false
  }
  if (typeof state.fileName !== 'string' || !CONFIRM_BATCH_ALLOWED_EXT.test(state.fileName.trim())) {
    return false
  }
  if (
    typeof state.fileSizeBytes !== 'number' ||
    !Number.isFinite(state.fileSizeBytes) ||
    state.fileSizeBytes <= 0 ||
    state.fileSizeBytes > CONFIRM_BATCH_MAX_FILE_BYTES
  ) {
    return false
  }
  if (
    typeof state.durationSeconds !== 'number' ||
    !Number.isFinite(state.durationSeconds) ||
    state.durationSeconds <= 0 ||
    state.durationSeconds > CONFIRM_BATCH_MAX_SECONDS
  ) {
    return false
  }
  return true
}
