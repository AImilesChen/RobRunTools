import { appendCredit } from './server-credits.ts';
import { STEAM_PLAYER_MAX_AGE_MS, STEAM_PLAYER_REFRESH_MS } from './steam-player-observation.mjs';

interface PlayerObservation {
  players: number;
  checkedAt: number;
  source: 'Steam Web API' | 'Steam via ROB RUN Status';
}

const observationKey = 'rr_home_steam_v1';
const formatCount = new Intl.NumberFormat('en-US');

function isObservation(value: unknown): value is PlayerObservation {
  if (!value || typeof value !== 'object') return false;
  const { players, checkedAt, source } = value as PlayerObservation;
  const now = Date.now();
  return Number.isInteger(players) && players >= 0 && Number.isFinite(checkedAt)
    && checkedAt <= now + STEAM_PLAYER_REFRESH_MS && now - checkedAt <= STEAM_PLAYER_MAX_AGE_MS
    && (source === 'Steam Web API' || source === 'Steam via ROB RUN Status');
}

export function mountHomeLive(fetchOverview: () => Promise<unknown>) {
  const card = document.querySelector<HTMLElement>('[data-home-live]');
  const ticker = document.querySelector<HTMLElement>('[data-home-ticker]');
  if (!card || !ticker) return;

  const current = card.querySelector<HTMLElement>('[data-home-players]')!;
  const status = card.querySelector<HTMLElement>('[data-home-player-status]')!;
  const note = card.querySelector<HTMLElement>('[data-home-player-note]')!;
  const retry = card.querySelector<HTMLButtonElement>('[data-home-player-retry]')!;
  const tickerSummary = ticker.querySelector<HTMLElement>('[data-home-ticker-summary]')!;
  const tickerCounts = ticker.querySelectorAll<HTMLElement>('[data-home-ticker-count]');
  const pause = ticker.querySelector<HTMLButtonElement>('[data-home-ticker-toggle]')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let last: PlayerObservation | null = null;
  let refreshing = false;
  let lastAttempt = 0;
  let countFrame = 0;
  let cardVisible = false;
  let displayedTarget: number | undefined;

  function updateTicker(label: string, phase: 'live' | 'stale' | 'unavailable') {
    ticker.dataset.phase = phase;
    if (tickerSummary.textContent !== label) tickerSummary.textContent = label;
    for (const node of tickerCounts) if (node.textContent !== label) node.textContent = label;
  }

  function showCount(count: number) {
    const formatted = formatCount.format(count);
    if (current.textContent !== formatted) current.textContent = formatted;
  }

  function settleCount() {
    cancelAnimationFrame(countFrame);
    countFrame = 0;
    if (last) {
      showCount(last.players);
      displayedTarget = last.players;
    }
  }

  function rollNumber(before: number | undefined, after: number) {
    cancelAnimationFrame(countFrame);
    const start = performance.now();
    const duration = before === undefined ? 1_400 : 700;
    const from = before ?? 0;
    function advance(now: number) {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - (1 - progress) ** 3;
      showCount(Math.round(from + (after - from) * eased));
      countFrame = progress < 1 ? requestAnimationFrame(advance) : 0;
    }
    countFrame = requestAnimationFrame(advance);
  }

  function presentCount() {
    if (!last || !cardVisible || document.hidden) return;
    if (reducedMotion.matches || last.players === 0) {
      settleCount();
    } else if (displayedTarget !== last.players) {
      rollNumber(displayedTarget, last.players);
      displayedTarget = last.players;
    }
  }

  function render(observation: PlayerObservation, failed = false) {
    const formatted = formatCount.format(observation.players);
    const late = failed || Date.now() - observation.checkedAt > 2 * STEAM_PLAYER_REFRESH_MS;
    presentCount();
    const description = `${late ? 'Last known: ' : ''}${formatted} players on Steam`;
    if (status.textContent !== description) status.textContent = description;
    note.textContent = late ? 'Last known count' : 'Worldwide';
    appendCredit(note, observation.source);
    updateTicker(description, late ? 'stale' : 'live');
  }

  async function refreshPlayers() {
    if (refreshing) return;
    refreshing = true;
    lastAttempt = Date.now();
    retry.disabled = true;
    try {
      const next = await fetchOverview();
      if (!isObservation(next) || (last && next.checkedAt < last.checkedAt)) throw new Error('No newer player observation');
      last = next;
      render(next);
      retry.hidden = true;
      for (const storage of ['localStorage', 'sessionStorage'] as const) {
        try { globalThis[storage].setItem(observationKey, JSON.stringify(next)); } catch { /* Continue if storage is blocked. */ }
      }
    } catch {
      if (last && isObservation(last)) render(last, true);
      else {
        last = null;
        settleCount();
        current.textContent = '—';
        status.textContent = 'Steam player count unavailable';
        note.textContent = 'Unavailable';
        updateTicker('Steam players unavailable', 'unavailable');
      }
      retry.hidden = false;
    } finally {
      refreshing = false;
      retry.disabled = false;
    }
  }

  pause.addEventListener('click', () => {
    const paused = ticker.toggleAttribute('data-paused');
    pause.setAttribute('aria-pressed', String(paused));
  });
  reducedMotion.addEventListener('change', presentCount);
  ticker.setAttribute('data-ready', '');
  pause.hidden = false;
  const visibility = new IntersectionObserver(entries => {
    cardVisible = entries.some(entry => entry.isIntersecting);
    presentCount();
  }, { threshold: 0.25 });
  visibility.observe(card);
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      const saved: unknown = JSON.parse(globalThis[storage].getItem(observationKey) || 'null');
      if (isObservation(saved) && (!last || saved.checkedAt > last.checkedAt)) last = saved;
    } catch { /* An absent or invalid cache is replaced by the next observation. */ }
  }
  if (last) render(last);
  retry.addEventListener('click', () => void refreshPlayers());
  if (!document.hidden) void refreshPlayers();
  setInterval(() => { if (!document.hidden) void refreshPlayers(); }, STEAM_PLAYER_REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && countFrame) settleCount();
    if (!document.hidden) {
      presentCount();
      if (Date.now() - lastAttempt >= STEAM_PLAYER_REFRESH_MS) void refreshPlayers();
    }
  });
}
