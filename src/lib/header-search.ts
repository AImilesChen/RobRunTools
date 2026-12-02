import { findSearchGroups } from './site-search.mjs';

let pendingIndex: Promise<typeof import('./site-search-data')> | undefined;
function loadIndex() {
  return pendingIndex ??= import('./site-search-data').catch(error => {
    pendingIndex = undefined;
    throw error;
  });
}

for (const form of document.querySelectorAll<HTMLFormElement>('[data-header-search]')) {
  const input = form.querySelector<HTMLInputElement>('input')!;
  const popup = form.querySelector<HTMLElement>('[data-search-popup]')!;
  const listbox = form.querySelector<HTMLElement>('[role="listbox"]')!;
  const message = form.querySelector<HTMLElement>('[data-suggestion-message]')!;
  const status = form.querySelector<HTMLElement>('[data-suggestion-status]')!;
  let options: HTMLAnchorElement[] = [], selected = -1, request = 0;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', listbox.id);
  input.setAttribute('aria-expanded', 'false');

  function close() {
    request++;
    popup.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    selected = -1;
    status.textContent = '';
  }

  async function suggest(initial?: 'first' | 'last') {
    const query = input.value.trim();
    close();
    if (!query) return;
    const current = request;
    let groups;
    try {
      const { searchGroups } = await loadIndex();
      groups = findSearchGroups(searchGroups, query, 2);
    } catch {
      if (current === request) status.textContent = 'Suggestions unavailable. Press Enter to open search.';
      return;
    }
    if (current !== request || document.activeElement !== input) return;
    const content = document.createDocumentFragment();
    options = [];
    for (const group of groups) {
      const section = document.createElement('div');
      section.className = 'search-group';
      section.setAttribute('role', 'group');
      section.setAttribute('aria-label', group.label);
      const title = document.createElement('p');
      title.className = 'search-group-label';
      title.textContent = group.label;
      title.setAttribute('aria-hidden', 'true');
      section.append(title);
      for (const entry of group.matches) {
        const link = document.createElement('a');
        link.href = entry.href;
        link.className = 'search-option';
        link.id = listbox.id + '-' + options.length;
        link.tabIndex = -1;
        link.setAttribute('role', 'option');
        link.setAttribute('aria-selected', 'false');
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const detail = document.createElement('small');
        detail.textContent = entry.value || entry.detail;
        link.append(name, detail);
        options.push(link);
        section.append(link);
      }
      content.append(section);
    }
    listbox.replaceChildren(content);
    message.textContent = options.length ? '' : 'No suggestions. Try a shorter search.';
    status.textContent = options.length ? options.length + ' suggestions available. Use the arrow keys to choose.' : message.textContent;
    popup.hidden = false;
    input.setAttribute('aria-expanded', String(options.length > 0));
    if (initial && options.length) select(initial === 'first' ? 0 : options.length - 1);
  }

  function select(index: number) {
    options[selected]?.setAttribute('aria-selected', 'false');
    selected = index;
    const option = options[selected];
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  input.addEventListener('focus', () => { void suggest(); });
  input.addEventListener('input', event => {
    if (!(event as InputEvent).isComposing) void suggest();
  });
  input.addEventListener('compositionstart', close);
  input.addEventListener('compositionend', () => { void suggest(); });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !popup.hidden) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && !popup.hidden && selected >= 0) {
      event.preventDefault();
      location.assign(options[selected].href);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!input.value.trim()) return;
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      if (popup.hidden) void suggest(down ? 'first' : 'last');
      else if (options.length) select(down ? Math.min(selected + 1, options.length - 1) : selected < 0 ? options.length - 1 : Math.max(selected - 1, 0));
    }
  });
  form.addEventListener('focusout', event => {
    if (!form.contains(event.relatedTarget as Node | null)) close();
  });
  listbox.addEventListener('pointerdown', event => {
    if ((event.target as Element).closest('a')) event.preventDefault();
  });
  document.addEventListener('pointerdown', event => {
    if (!form.contains(event.target as Node)) close();
  });
}

const mobile = document.querySelector<HTMLDialogElement>('#navigation-search')!;
const trigger = document.querySelector<HTMLAnchorElement>('[data-open-navigation-search]')!;
const mobileInput = mobile.querySelector<HTMLInputElement>('input')!;
const desktopInput = document.querySelector<HTMLInputElement>('#header-query')!;
const menu = document.querySelector<HTMLDialogElement>('#site-menu');

function openMobile() {
  if (!mobile.open) mobile.showModal();
  mobileInput.focus();
}

if (typeof mobile.showModal === 'function') {
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', mobile.id);
  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openMobile();
  });
  mobile.querySelector('[data-close-navigation-search]')!.addEventListener('click', () => mobile.close());
  mobile.addEventListener('click', event => { if (event.target === mobile) mobile.close(); });
}

document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || menu?.open) return;
  event.preventDefault();
  const primary = document.querySelector<HTMLInputElement>('[data-primary-search]');
  if (primary) primary.focus();
  else if (desktopInput.getClientRects().length) desktopInput.focus();
  else if (typeof mobile.showModal === 'function') openMobile();
  else location.assign('/search/');
});
