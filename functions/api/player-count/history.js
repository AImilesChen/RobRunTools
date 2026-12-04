import { handlePlayerHistory } from '../../../src/lib/player-history-store.mjs';

export function onRequest({request, env}) {
  return handlePlayerHistory(request, env.PLAYER_HISTORY);
}
