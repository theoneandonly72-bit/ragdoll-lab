// Ragdoll Lab live release Worker.
// Serves build v5.002 from /v5 until RELEASE_AT, then serves build v6.000 from /v6.
// RELEASE_AT is one minute after the LIVE event timer hits zero
// (2026-12-20 12:00:00 UTC). The live show lasts 58 seconds.
const RELEASE_AT = Date.UTC(2026, 11, 20, 12, 1, 0); // 2026-12-20T12:01:00Z

/** Maps a public path to the asset path of the active build. */
function assetPathFor(pathname, live) {
  const base = live ? '/v6' : '/v5';
  // Hashed files under /assets/ and any other file (fonts, icons) keep their path.
  if (pathname.startsWith('/assets/')) return base + pathname;
  if (/\.[a-z0-9]+$/i.test(pathname)) return base + pathname;
  // "/" and app routes get that build's index page.
  return base + '/';
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    const url = new URL(request.url);
    const live = Date.now() >= RELEASE_AT;
    const target = new URL(url);
    target.pathname = assetPathFor(url.pathname, live);
    const assetReq = new Request(target.toString(), { method: request.method, headers: request.headers });
    const res = await env.ASSETS.fetch(assetReq);
    const out = new Response(res.body, res);
    out.headers.set('x-ragdoll-build', live ? 'v6.000' : 'v5.002');
    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html')) out.headers.set('cache-control', 'no-store');
    return out;
  },
};
