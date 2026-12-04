import { handlePlayerHistory } from '../../../src/lib/player-history-store.mjs';
import { PLAYER_WINDOWS } from '../../../src/lib/player-history.mjs';

const reader = 'https://robrun-player-count.chenminjian08.workers.dev/history';

export async function onRequest({ request, env }) {
  const range = new URL(request.url).searchParams.get('range') ?? '24h';
  if (env.PLAYER_HISTORY || request.method !== 'GET' || !Object.hasOwn(PLAYER_WINDOWS, range)) {
    return handlePlayerHistory(request, env.PLAYER_HISTORY);
  }

  try {
    const source = await fetch(reader + '?range=' + range, {
      headers: { Accept: 'application/json', 'User-Agent': 'RobRunTools player history (+https://robrun.win)' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (source.ok && source.headers.get('Content-Type')?.startsWith('application/json')) return source;
  } catch {
    // Turn network failures into the same retryable state as a database outage.
  }
  return Response.json({ error: 'History is temporarily unavailable.' }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
