// Pure helpers (no DOM/React) so they can be unit-tested in node.

const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

// Returns { id } or { error: 'invalid' | 'song' }
export function parsePlaylistInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return { error: 'invalid' };
  const m = s.match(UUID_RE);
  if (!m) return { error: 'invalid' };
  // Single-song links (suno.com/song/<id>, suno.com/s/<short>) are not playlists
  if (/suno\.com\/(song|s)\//i.test(s) || /\/song\/[0-9a-f-]{36}/i.test(s)) return { error: 'song' };
  return { id: m[1] };
}

// Map the HTTP status from /api/playlist (forwards Suno's status) to an error type.
export function classifyPlaylistStatus(status) {
  if (status === 429) return 'rate_limit';
  if (status === 401 || status === 403) return 'private';
  if (status === 404 || status === 400 || status === 422) return 'not_found';
  if (status >= 500) return 'server';
  return 'server';
}

// Download error type from an HTTP status. kind: 'cdn' (/api/audio proxy) | 'other'
// The proxy collapses any CDN failure (403/404/curl fail) into 502.
export function classifyDownloadStatus(status) {
  if (status === 403 || status === 404 || status === 502) return 'unavailable';
  return 'network';
}

export class TrackError extends Error {
  constructor(type, msg) { super(msg || type); this.name = 'TrackError'; this.type = type; }
}

// Error type for a caught value while downloading a track.
export function errorType(err) {
  if (!err) return 'network';
  if (err.name === 'AbortError') return 'aborted';
  if (err.name === 'CookieExpiredError') return 'cookie';
  if (err.type) return err.type;
  if (err.name === 'TypeError') return 'network'; // fetch network failure
  return 'network';
}
