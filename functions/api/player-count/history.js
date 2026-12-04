import { handlePlayerHistory } from '../../../src/lib/player-history-store.mjs';
import { PLAYER_WINDOWS } from '../../../src/lib/player-history.mjs';

const reader = 'https://robrun-player-count.chenminjian08.workers.dev/history';

export function onRequest({ request, env }) {
  const range = new URL(request.url).searchParams.get('range') ?? '24h';
  if (env.PLAYER_HISTORY || request.method !== 'GET' || !Object.hasOwn(PLAYER_WINDOWS, range)) {
    return handlePlayerHistory(request, env.PLAYER_HISTORY);
  }

  return new Response(null, {
    status: 307,
    headers: {
      Location: reader + '?range=' + range,
      'Cache-Control': 'public, max-age=60',
    },
  });
}
