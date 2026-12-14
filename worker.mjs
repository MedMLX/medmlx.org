// Static assets return the entire MP4. The Cache API serves byte ranges from
// a complete response so a drag can reach an angle ahead of playback.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const range = request.headers.get('Range');
    if (request.method !== 'GET' || url.pathname !== '/assets/hero/siam-spin.mp4' || !range) {
      return env.ASSETS.fetch(request);
    }

    // Never combine segments from different exports of the same URL.
    url.search = '?version=' + env.VERSION.id;
    const part = new Request(url, { headers: { Range: range } });
    const cache = caches.default;
    const hit = await cache.match(part);
    if (hit) return hit;

    const asset = await env.ASSETS.fetch(new URL(url.pathname, url.origin));
    if (asset.status !== 200) return asset;
    const whole = new Response(asset.body, asset);
    whole.headers.set('Cache-Control', 'public, max-age=0, s-maxage=86400');
    whole.headers.set('Accept-Ranges', 'bytes');
    await cache.put(url, whole);
    return await cache.match(part) ?? env.ASSETS.fetch(request);
  },
};
