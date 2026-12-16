import { ApiError } from '../api/client'
import type { TranslationKey } from '../i18n'

export function apiErrorKey(
  error: unknown,
  fallback: TranslationKey = 'errors.generic',
): TranslationKey {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 0 || error.code === 'NETWORK_ERROR') return 'errors.network'
  switch (error.code) {
    case 'INVALID_CODE':
      return 'errors.invalidCode'
    case 'INVALID_PIN':
      return 'errors.invalidPin'
    case 'RATE_LIMITED':
      return 'errors.rateLimited'
    case 'NAME_TAKEN':
      return 'errors.nameTaken'
    case 'INVALID_PROFILE':
      return 'errors.invalidProfile'
    case 'ALREADY_RESOLVED':
      return 'errors.alreadyResolved'
    case 'ALREADY_REVERSED':
      return 'errors.alreadyReversed'
    case 'NOT_REVERSIBLE':
      return 'errors.notReversible'
    case 'INVALID_REVERSAL':
      return 'errors.invalidReversal'
    case 'NOT_FOUND':
      return 'errors.notFound'
    case 'CONFLICT':
      return 'errors.conflict'
    case 'UNSUPPORTED_MEDIA_TYPE':
    case 'PAYLOAD_TOO_LARGE':
      return 'errors.uploadFailed'
    case 'FORBIDDEN':
      return 'errors.forbidden'
    case 'UNAUTHORIZED':
      return 'errors.unauthorized'
    default:
      return fallback
  }
}
