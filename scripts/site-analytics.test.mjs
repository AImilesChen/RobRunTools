import assert from 'node:assert/strict';
import test from 'node:test';
import { setupAnalyticsPreferences } from '../src/lib/site-analytics.mjs';

const savedKey = 'robrun:analytics-consent:v1';

function page({ url = 'https://robrun.win/guides/beginner-guide/', saved = null, indexable = true, referrer = '', embedded = false } = {}) {
  const scripts = [];
  const storage = new Map(saved ? [[savedKey, saved]] : []);
  const heading = { focus() {} };
  const buttons = ['denied', 'granted'].map(choice => Object.assign(new EventTarget(), { dataset: { analyticsChoice: choice } }));
  const panel = { hidden: true, dataset: { indexable: String(indexable) }, querySelector: () => heading, querySelectorAll: () => buttons };
  const toggle = Object.assign(new EventTarget(), { hidden: true, setAttribute() {}, focus() {} });
  const document = {
    referrer,
    querySelector: selector => selector === '[data-analytics-panel]' ? panel : toggle,
    head: { append: script => scripts.push(script) },
    createElement: () => ({ dataset: {} }),
  };
  const location = new URL(url);
  let reloads = 0;
  location.reload = () => { reloads++; };
  const window = Object.assign(new EventTarget(), {
    location,
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  window.top = embedded ? {} : window;
  setupAnalyticsPreferences(window, document);
  return {
    window, scripts, panel, toggle, storage,
    choose: choice => buttons.find(button => button.dataset.analyticsChoice === choice).dispatchEvent(new Event('click')),
    get reloads() { return reloads; },
  };
}

test('analytics stays off with no decision or a refusal', () => {
  const session = page();
  assert.equal(session.panel.hidden, false);
  assert.equal(session.scripts.length, 0);
  assert.equal(session.window.dataLayer, undefined);
  session.choose('denied');
  assert.equal(session.panel.hidden, true);
  assert.equal(session.storage.get(savedKey), 'denied');
  assert.equal(session.scripts.length, 0);
  assert.equal(page({ saved: 'denied' }).scripts.length, 0);
});

test('accept starts one instance per provider, with advertising denied', () => {
  const session = page();
  session.choose('granted');
  session.choose('granted');
  const sources = session.scripts.map(script => new URL(script.src).hostname);
  assert.deepEqual(sources, ['www.googletagmanager.com', 'analytics.ahrefs.com', 'www.clarity.ms']);
  assert.ok(session.scripts[1].dataset.key);
  assert.ok(session.scripts.every(script => script.async));
  const [defaults, update, settings, start] = session.window.dataLayer;
  assert.deepEqual([...defaults].slice(0, 2), ['consent', 'default']);
  assert.equal(defaults[2].analytics_storage, 'denied');
  assert.equal(update[2].analytics_storage, 'granted');
  assert.equal(update[2].ad_user_data, 'denied');
  assert.equal(update[2].ad_personalization, 'denied');
  assert.deepEqual(settings[1].user_data, {});
  assert.equal(settings[1].allow_google_signals, false);
  assert.equal(settings[1].page_location, 'https://robrun.win/guides/beginner-guide/');
  assert.equal(start.event, 'gtm.js');
  assert.deepEqual(session.window.clarity.q, [['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]]);
  assert.equal(page({ saved: 'granted' }).scripts.length, 3);
});

test('withdrawing updates consent and reloads without tracking on the next view', () => {
  const session = page({ saved: 'granted' });
  session.toggle.dispatchEvent(new Event('click'));
  assert.equal(session.panel.hidden, false);
  session.choose('denied');
  assert.equal(session.reloads, 1);
  assert.equal(session.window.dataLayer.at(-1)[2].analytics_storage, 'denied');
  assert.equal(session.window.clarity.q.at(-1)[1].analytics_Storage, 'denied');
  assert.equal(page({ saved: session.storage.get(savedKey) }).scripts.length, 0);
});

test('public hubs can be measured, with private, parameterized and preview pages excluded', () => {
  for (const url of ['https://robrun.win/', 'https://robrun.win/tools/']) {
    const hub = page({ url, saved: 'granted' });
    assert.equal(hub.scripts.length, 2);
    assert.equal(hub.window.clarity, undefined, 'Never replay a hub that can display saved records');
  }
  for (const url of [
    'https://robrun.win/favorites/', 'https://robrun.win/dashboard/', 'https://robrun.win/search/',
    'https://robrun.win/map/', 'https://robrun.win/tools/inventory/', 'https://robrun.win/servers/',
    'https://robrun.win/daily/', 'https://robrun.win/contact/', 'https://robrun.win/?q=entered-text', 'https://robrun.win/#plan2=example',
    'https://example.pages.dev/', 'http://127.0.0.1:4454/',
  ]) assert.equal(page({ url, saved: 'granted' }).scripts.length, 0, url);
  assert.equal(page({ saved: 'granted', indexable: false }).scripts.length, 0);
  assert.equal(page({ saved: 'granted', embedded: true }).scripts.length, 0);
  assert.equal(page({ saved: 'granted', referrer: 'https://example.com/?q=entered-text' }).scripts.length, 0);
});
