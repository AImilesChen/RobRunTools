import assert from 'node:assert/strict';
import test from 'node:test';
import { mountHomeLive } from '../src/lib/home-live.ts';

class ElementStub extends EventTarget {
  attributes = new Map();
  dataset = {};
  textContent = '';
  hidden = true;
  setAttribute(name, value) { this.attributes.set(name, value); }
  toggleAttribute(name) {
    if (this.attributes.delete(name)) return false;
    this.attributes.set(name, '');
    return true;
  }
}

function nodeTree(selectors) {
  const root = new ElementStub();
  const nodes = Object.fromEntries(selectors.map(name => [name, new ElementStub()]));
  root.querySelector = selector => nodes[selector.slice(6, -1)];
  return { root, ...nodes };
}

test('homepage starts cached counts while fonts are loading, then polls and recovers', async t => {
  const card = nodeTree(['home-players', 'home-player-status', 'home-player-note', 'home-player-retry']);
  const ticker = nodeTree(['home-ticker-summary', 'home-ticker-toggle']);
  const copy = () => new ElementStub();
  const copies = [copy(), copy()];
  ticker.root.querySelectorAll = () => copies;
  const document = new EventTarget();
  document.hidden = false;
  document.fonts = { ready: new Promise(() => {}) };
  document.querySelector = selector => selector === '[data-home-live]' ? card.root : ticker.root;
  const motion = Object.assign(new EventTarget(), { matches: false });
  let frameId = 0;
  let frameTime = 0;
  const frames = new Map();
  let observeCard;
  const globals = {
    document,
    matchMedia: () => motion,
    localStorage: { getItem: () => JSON.stringify({ players: 317_425, checkedAt: now, source: 'Steam Web API' }), setItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    IntersectionObserver: class {
      constructor(callback) { observeCard = visible => callback([{ isIntersecting: visible }]); }
      observe(element) { assert.equal(element, card.root); }
    },
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  Object.assign(globalThis, globals);
  t.after(() => Object.keys(globals).forEach(key => delete globalThis[key]));
  let poll;
  t.mock.method(globalThis, 'setInterval', (callback, delay) => {
    assert.equal(delay, 60_000);
    poll = callback;
  });
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  t.mock.method(performance, 'now', () => frameTime);
  function advanceFrame(elapsed) {
    frameTime += elapsed;
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(frameTime);
  }
  let sourceCount = 317_425;
  let available = true;
  let calls = 0;
  mountHomeLive(async () => {
    calls++;
    if (!available) throw new Error('unavailable');
    return { players: sourceCount, checkedAt: now, source: 'Steam Web API' };
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  assert.equal(ticker.root.dataset.phase, 'live');
  assert.ok(copies.every(node => node.textContent === '317,425 players on Steam'));
  assert.equal(card['home-player-status'].textContent, '317,425 players on Steam');
  assert.equal(card['home-player-note'].textContent, 'Worldwide');
  assert.equal(frames.size, 0);
  observeCard(true);
  assert.equal(frames.size, 1);
  advanceFrame(550);
  const middle = Number(card['home-players'].textContent.replaceAll(',', ''));
  assert.ok(middle > 0 && middle < sourceCount);
  advanceFrame(850);
  assert.equal(card['home-players'].textContent, '317,425');
  assert.equal(frames.size, 0);

  now += 60_000;
  sourceCount = 317_101;
  poll();
  await flush();
  assert.equal(card['home-players'].textContent, '317,425');
  advanceFrame(350);
  assert.equal(card['home-players'].textContent, '317,142');
  advanceFrame(350);
  assert.equal(card['home-players'].textContent, '317,101');
  assert.ok(copies.every(node => node.textContent === '317,101 players on Steam'));

  ticker['home-ticker-toggle'].dispatchEvent(new Event('click'));
  assert.equal(ticker['home-ticker-toggle'].attributes.get('aria-pressed'), 'true');
  available = false;
  document.hidden = true;
  now += 60_000;
  poll();
  assert.equal(calls, 2);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await flush();
  assert.equal(calls, 3);
  assert.equal(card['home-players'].textContent, '317,101');
  assert.equal(card['home-player-note'].textContent, 'Last known count');
  assert.equal(ticker.root.dataset.phase, 'stale');
  assert.equal(card['home-player-retry'].hidden, false);

  available = true;
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  sourceCount = 321_011;
  card['home-player-retry'].dispatchEvent(new Event('click'));
  await flush();
  assert.equal(card['home-players'].textContent, '321,011');
  assert.equal(frames.size, 0);
  assert.equal(ticker.root.dataset.phase, 'live');

  now += 60_000;
  motion.matches = false;
  poll();
  await flush();
  assert.equal(frames.size, 0);
  assert.equal(card['home-players'].textContent, '321,011');

  now += 60_000;
  sourceCount = 325_001;
  poll();
  await flush();
  assert.equal(frames.size, 1);
  advanceFrame(350);
  assert.notEqual(card['home-players'].textContent, '325,001');
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  assert.equal(card['home-players'].textContent, '325,001');
  assert.equal(frames.size, 0);

  now += 16 * 60_000;
  available = false;
  poll();
  await flush();
  assert.equal(card['home-players'].textContent, '—');
  assert.equal(card['home-player-note'].textContent, 'Unavailable');
});
