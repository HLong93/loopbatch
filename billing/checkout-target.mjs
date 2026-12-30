// Validate the authority only. Keep the provider's path, query and fragment intact.
export function validTarget(url) {
  return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
    ['waffo.ai', 'waffo.com'].some(domain =>
      url.hostname === domain || url.hostname.endsWith('.' + domain))
}
