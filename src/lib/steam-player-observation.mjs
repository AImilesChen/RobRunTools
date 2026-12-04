export const STEAM_PLAYER_REFRESH_MS = 60_000;
export const STEAM_PLAYER_MAX_AGE_MS = 15 * STEAM_PLAYER_REFRESH_MS;

export async function fetchSteamPlayerObservation(fetcher = fetch, now = Date.now) {
  const response = await fetcher('https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=4262460', {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw Error('Steam player count unavailable');
  const { response: reading } = await response.json();
  if (reading?.result !== 1 || !Number.isSafeInteger(reading.player_count) || reading.player_count < 0) {
    throw Error('Invalid Steam player count');
  }
  return {
    players: reading.player_count,
    checkedAt: now(),
    source: 'Steam Web API',
    sourceUrl: 'https://store.steampowered.com/app/4262460/ROB_RUN/',
  };
}
