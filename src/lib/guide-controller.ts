const hub = document.querySelector<HTMLElement>('[data-guide-hub]');
if (hub) {
  const input = hub.querySelector<HTMLInputElement>('#guide-query')!;
  const grid = hub.querySelector<HTMLElement>('[data-guide-grid]')!;
  const rows = [...grid.querySelectorAll<HTMLElement>('[data-guide-row]')];
  const tabs = [...hub.querySelectorAll<HTMLButtonElement>('[data-guide-filter]')];
  const sort = hub.querySelector<HTMLSelectElement>('[data-guide-sort]')!;
  const pager = hub.querySelector<HTMLElement>('[data-guide-pagination]')!;
  const params = new URLSearchParams(location.search);
  let category = tabs.some(t => t.dataset.guideFilter === params.get('category')) ? params.get('category')! : 'all';
  let page = Math.max(1, Number(hub.dataset.initialPage) || 1);
  input.value = (params.get('q') || '').slice(0, 120);
  if (['recent', 'recommended', 'title'].includes(params.get('sort') || '')) sort.value = params.get('sort')!;
  const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function render() {
    const terms = normal(input.value).split(/\s+/).filter(Boolean);
    const matches = rows.filter(row => (category === 'all' || row.dataset.guideCategory?.split(' ').includes(category)) && terms.every(term => normal(row.dataset.guideSearch || '').includes(term)));
    matches.sort((a,b) => sort.value === 'title' ? a.querySelector('h3')!.textContent!.localeCompare(b.querySelector('h3')!.textContent!) : (sort.value === 'recent' ? (b.dataset.guideUpdated || '').localeCompare(a.dataset.guideUpdated || '') : 0) || Number(a.dataset.guideOrder) - Number(b.dataset.guideOrder));
    const pages = Math.ceil(matches.length / 6);
    page = Math.min(page, Math.max(1, pages));
    rows.forEach(row => { row.hidden = true; });
    matches.forEach((row, i) => { grid.append(row); row.hidden = i < (page - 1) * 6 || i >= page * 6; });
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.guideFilter === category)));
    const filtered = !!input.value.trim() || category !== 'all' || sort.value !== 'recent';
    hub.querySelector<HTMLElement>('[data-guide-search-state]')!.hidden = !filtered;
    hub.querySelector<HTMLElement>('[data-guide-query-summary]')!.textContent = [input.value.trim() && `Search: “${input.value.trim()}”`, category !== 'all' && tabs.find(t=>t.dataset.guideFilter===category)!.textContent].filter(Boolean).join(' · ');
    hub.querySelector<HTMLElement>('[data-guide-count]')!.textContent = `${matches.length} ${matches.length === 1 ? 'guide' : 'guides'}${pages ? ` · page ${page} of ${pages}` : ''}`;
    hub.querySelector<HTMLElement>('[data-guide-empty]')!.hidden = matches.length > 0;
    pager.replaceChildren();
    for (let i = 1; i <= pages; i++) {
      const link = document.createElement('a');
      const q = new URLSearchParams();
      if (input.value.trim()) q.set('q', input.value.trim());
      if (category !== 'all') q.set('category', category);
      if (sort.value !== 'recent') q.set('sort', sort.value);
      link.href = (i === 1 ? '/guides/' : `/guides/page/${i}/`) + (q.size ? `?${q}` : '') + '#guide-library';
      link.textContent = String(i);
      link.setAttribute('aria-label', `Guide page ${i}`);
      if (i === page) link.setAttribute('aria-current', 'page');
      if (filtered) link.addEventListener('click', e => { e.preventDefault(); page = i; render(); hub.querySelector('#guide-library')!.scrollIntoView({block:'start'}); });
      pager.append(link);
    }
  }
  input.addEventListener('input', () => { page = 1; render(); });
  hub.querySelector('[data-guide-search-form]')!.addEventListener('submit', e => { e.preventDefault(); page = 1; render(); hub.querySelector('#guide-library')!.scrollIntoView({block:'start'}); });
  tabs.forEach(tab => tab.addEventListener('click', () => { category = tab.dataset.guideFilter!; page = 1; render(); }));
  hub.querySelectorAll<HTMLElement>('[data-guide-topic]').forEach(link => link.addEventListener('click', () => { category = link.dataset.guideTopic!; input.value = ''; page = 1; render(); }));
  sort.addEventListener('change', () => { page = 1; render(); });
  function clear() { input.value = ''; category = 'all'; sort.value = 'recent'; page = 1; render(); }
  hub.querySelector('[data-guide-clear]')!.addEventListener('click', clear);
  hub.querySelector('[data-guide-reset]')!.addEventListener('click', clear);
  render();
}

const codeInput = document.querySelector<HTMLInputElement>('[data-error-search]');
if (codeInput) {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-error-row]')];
  const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const render = () => {
    const q = normal(codeInput.value);
    let count = 0;
    rows.forEach(row => { row.hidden = !normal(row.textContent || '').includes(q); if (!row.hidden) count++; });
    document.querySelector('[data-error-count]')!.textContent = `${count} matching code ${count === 1 ? 'group' : 'groups'}`;
    (document.querySelector('[data-error-empty]') as HTMLElement).hidden = count > 0;
  };
  codeInput.addEventListener('input', render);
  document.querySelector('[data-error-clear]')!.addEventListener('click', () => { codeInput.value = ''; render(); codeInput.focus(); });
}
