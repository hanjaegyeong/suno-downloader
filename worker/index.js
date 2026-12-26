// Runs only for requests that match no static file, plus the paths in run_worker_first (wrangler.jsonc).
const COMMON_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Robots-Tag': 'noindex',
};

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    // Retired API (Suno downloader, removed December 2026)
    if (/^\/api(\/|$)/.test(pathname)) {
      return Response.json(
        { error: 'gone', message: 'The Suno downloader and its API were retired in December 2026.' },
        { status: 410, headers: { ...COMMON_HEADERS, 'Cache-Control': 'no-store' } },
      );
    }

    // Unknown path, or the error page requested directly: always a real 404.
    const page = await env.ASSETS.fetch(new URL('/404', request.url));
    return new Response(request.method === 'HEAD' ? null : page.body, {
      status: 404,
      headers: { ...COMMON_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
    });
  },
};
