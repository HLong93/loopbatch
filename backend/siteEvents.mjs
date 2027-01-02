// HLO-1438: Strict first-party whitelist & privacy validator for the /pricing/
// 5-step micro-funnel and 1-tap exit hesitation survey (D1 shipsite_events).
// Zero PII: only fixed enum values, static path/sku/provider, site_version_id,
// and probe=1 auto-tagging for QA/headless/preview requests.

export const PRICING_MICROSCOPE_EVENTS = new Set([
  'pricing_view',
  'sample_open',
  'checkout_click',
  'auth_wall_hit',
  'waffo_redirect',
  'pricing_exit_survey',
])

export const EXIT_SURVEY_REASONS = new Set([
  'too_expensive',
  'want_sample',
  'no_google_login',
  'one_time_only',
  'just_browsing',
])

export const AUTH_WALL_REASONS = new Set([
  'sign_in_prompt',
  'sign_in_cancelled',
  'sign_in_failed',
  'session_expired',
  'google_script_error',
])

export const MICROSCOPE_SURFACES = new Set([
  'pricing_page',
  'pricing_pro',
  'pricing_sample',
  'batch_pro',
  'batch_sample',
  'pro_card',
  'account_checkout',
])

export const MICROSCOPE_SOURCES = new Set([
  'pricing_pro',
  'pricing_free',
  'direct_anchor',
  'direct_batch',
  'pricing_exit_bubble',
  'batch_exit_bubble',
  'pro_card',
])

export const MICROSCOPE_SKUS = new Set(['pro'])
export const MICROSCOPE_PROVIDERS = new Set(['waffo'])

export const HEADLESS_UA_RE = /(headlesschrome|playwright|puppeteer|selenium|webdriver|phantomjs|lighthouse|bot\b|crawler|spider|curl\/|wget\/)/i

export function isProbeRequest(headers, rawProps, env) {
  if (headers?.has?.('x-shipsite-qa-visit')) return true
  if (headers?.get?.('x-shipsite-probe') === '1') return true
  if (HEADLESS_UA_RE.test(headers?.get?.('user-agent') || '')) return true
  const p = rawProps?.probe
  if (p === 1 || p === true || String(p ?? '').trim() === '1') return true
  if (env?.SHIPSITE_ENVIRONMENT === 'preview') return true
  return false
}

export function sanitizeMicroscopeEvent(
  name,
  path,
  rawProps,
  headers,
  env,
  fallbackVersionIdFn,
  versionIdRe,
) {
  if (!PRICING_MICROSCOPE_EVENTS.has(name)) {
    return { ok: false, error: 'invalid_event' }
  }
  if (typeof path !== 'string' || !/^\/[a-z0-9/-]*$/.test(path) || path.length > 120) {
    return { ok: false, error: 'invalid_input' }
  }
  if (rawProps !== undefined && rawProps !== null && (typeof rawProps !== 'object' || Array.isArray(rawProps))) {
    return { ok: false, error: 'invalid_input' }
  }

  const input = rawProps || {}

  if (name === 'pricing_exit_survey') {
    if (typeof input.reason !== 'string' || !EXIT_SURVEY_REASONS.has(input.reason)) {
      return { ok: false, error: 'invalid_reason' }
    }
  } else if (name === 'auth_wall_hit' && input.reason !== undefined) {
    if (typeof input.reason !== 'string' || !AUTH_WALL_REASONS.has(input.reason)) {
      return { ok: false, error: 'invalid_reason' }
    }
  }

  const props = {}

  if (input.sku !== undefined) {
    if (typeof input.sku !== 'string' || !MICROSCOPE_SKUS.has(input.sku)) {
      return { ok: false, error: 'invalid_sku' }
    }
    props.sku = input.sku
  }
  if (typeof input.surface === 'string' && MICROSCOPE_SURFACES.has(input.surface)) {
    props.surface = input.surface
  }
  if (typeof input.source === 'string' && MICROSCOPE_SOURCES.has(input.source)) {
    props.source = input.source
  }
  if (typeof input.provider === 'string' && MICROSCOPE_PROVIDERS.has(input.provider)) {
    props.provider = input.provider
  }
  if (name === 'pricing_exit_survey' || (name === 'auth_wall_hit' && input.reason !== undefined)) {
    props.reason = input.reason
  }

  if (typeof input.site_version_id === 'string' && versionIdRe.test(input.site_version_id)) {
    props.site_version_id = input.site_version_id
  } else if (typeof fallbackVersionIdFn === 'function') {
    const fallback = fallbackVersionIdFn(env)
    if (fallback) props.site_version_id = fallback
  }

  if (isProbeRequest(headers, input, env)) {
    props.probe = 1
  }

  return { ok: true, props }
}
