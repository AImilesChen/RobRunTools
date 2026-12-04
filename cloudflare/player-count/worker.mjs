import { PLAYER_WINDOWS } from '../../src/lib/player-history.mjs';
import { handlePlayerHistory, recordPlayerSample } from '../../src/lib/player-history-store.mjs';

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname !== '/history') return new Response('Not found', { status: 404 });
    const range = url.searchParams.get('range') ?? '24h';
    if (request.method !== 'GET' || !Object.hasOwn(PLAYER_WINDOWS, range)) {
      return handlePlayerHistory(request, env.PLAYER_HISTORY);
    }

    // Allow only the same public aggregates served by the site.
    const key = new Request(url.origin + '/history?range=' + range);
    const cached = await caches.default.match(key);
    if (cached) return cached;
    const result = await handlePlayerHistory(key, env.PLAYER_HISTORY);
    const response = new Response(result.body, result);
    response.headers.set('X-Robots-Tag', 'noindex');
    response.headers.set('Access-Control-Allow-Origin', 'https://robrun.win');
    if (response.ok) context.waitUntil(caches.default.put(key, response.clone()));
    return response;
  },
  async scheduled(event, env) {
    await recordPlayerSample(env.PLAYER_HISTORY, event.scheduledTime);
  },
};
