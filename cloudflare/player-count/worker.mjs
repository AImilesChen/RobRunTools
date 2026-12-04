import { recordPlayerSample } from '../../src/lib/player-history-store.mjs';

export default {
  async scheduled(event, env) {
    await recordPlayerSample(env.PLAYER_HISTORY, event.scheduledTime);
  },
};
