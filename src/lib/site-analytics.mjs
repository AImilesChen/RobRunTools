const productionOrigin = 'https://robrun.win';
const browserPreferenceKey = 'robrun:analytics-consent:v1';
const tagManagerId = 'GTM-5PTVRB4H';
const ahrefsSiteKey = 'L+g48IvuY+sTlCwDLoCjfQ';
const clarityProject = 'zmcil49fk6';
const privateWorkspace = /^\/(?:dashboard|favorites|search|daily|map|servers|contact)(?:\/|$)|^\/tools\/[^/]/;
const replayPage = /^\/(?:guides|items|locations|weapons)\/[^/]+\/?$/;
const noAdvertising = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };

function preference(window) {
  try {
    const choice = window.localStorage.getItem(browserPreferenceKey);
    return choice === 'granted' || choice === 'denied' ? choice : null;
  } catch {
    return null;
  }
}

function savePreference(window, choice) {
  try {
    window.localStorage.setItem(browserPreferenceKey, choice);
  } catch {
    // A choice still applies to this page when browser storage is unavailable.
  }
}

function canTrack(location, referrer) {
  if (location.origin !== productionOrigin || privateWorkspace.test(location.pathname) || location.search || location.hash) return false;
  if (!referrer) return true;
  const previous = new URL(referrer);
  return !previous.search && !previous.hash;
}

function addTag(document, src, dataKey) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  if (dataKey) script.dataset.key = dataKey;
  document.head.append(script);
}

function setGoogleConsent(window, command, analytics) {
  window.dataLayer ??= [];
  window.gtag ??= function gtag() { window.dataLayer.push(arguments); };
  window.gtag('consent', command, { ...noAdvertising, analytics_storage: analytics });
}

function setClarityConsent(window, analytics) {
  if (!window.clarity) {
    window.clarity = (...args) => { (window.clarity.q ??= []).push(args); };
  }
  window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: analytics });
}

export function setupAnalyticsPreferences(window, document) {
  const panel = document.querySelector('[data-analytics-panel]');
  const toggle = document.querySelector('[data-analytics-preferences]');
  if (!panel || !toggle || window.top !== window) return;
  const production = window.location.origin === productionOrigin;
  const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  if (!production && !localPreview) return;

  let current = preference(window);
  let tagsStarted = false;
  const eligible = panel.dataset.indexable === 'true';
  const heading = panel.querySelector('h2');
  const recordReplay = replayPage.test(window.location.pathname);
  const trackPage = () => eligible && canTrack(window.location, document.referrer);

  function startTags() {
    if (tagsStarted || !trackPage()) return;
    tagsStarted = true;
    setGoogleConsent(window, 'default', 'denied');
    setGoogleConsent(window, 'update', 'granted');
    window.gtag('set', {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      user_data: {},
      page_location: window.location.origin + window.location.pathname,
      page_referrer: document.referrer ? new URL(document.referrer).origin : '',
    });
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    addTag(document, 'https://www.googletagmanager.com/gtm.js?id=' + tagManagerId);
    addTag(document, 'https://analytics.ahrefs.com/analytics.js', ahrefsSiteKey);
    if (recordReplay) {
      setClarityConsent(window, 'granted');
      addTag(document, 'https://www.clarity.ms/tag/' + clarityProject);
    }
  }

  function stopTags() {
    if (!tagsStarted) return;
    setGoogleConsent(window, 'update', 'denied');
    if (recordReplay) setClarityConsent(window, 'denied');
    window.location.reload();
  }

  function showPanel(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.hidden = false;
  showPanel(current === null && (trackPage() || localPreview && eligible && !privateWorkspace.test(window.location.pathname)));
  toggle.addEventListener('click', () => {
    showPanel(panel.hidden);
    if (!panel.hidden) heading.focus();
  });

  for (const choiceButton of panel.querySelectorAll('[data-analytics-choice]')) {
    choiceButton.addEventListener('click', () => {
      const choice = choiceButton.dataset.analyticsChoice;
      savePreference(window, choice);
      current = choice;
      showPanel(false);
      // Do not move keyboard focus away from the work area when the banner was opened automatically.
      if (document.activeElement === choiceButton) toggle.focus({ preventScroll: true });
      if (choice === 'granted') startTags();
      else stopTags();
    });
  }

  function syncPreference() {
    const saved = preference(window);
    if (saved === current) return;
    current = saved;
    if (saved === 'granted') startTags();
    else stopTags();
    if (saved !== null) showPanel(false);
  }

  window.addEventListener('storage', event => {
    if (event.key === browserPreferenceKey || event.key === null) syncPreference();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncPreference();
  });
  if (current === 'granted') startTags();
}
