// GA4 helper. Never pass titles, IDs, or URLs as params.
export function track(event, params) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    try { window.gtag('event', event, params); } catch (_) { /* ignore */ }
  }
}
