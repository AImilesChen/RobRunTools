import { activeStates, INTERVAL, LEVELS, QUICK_INTERVAL, matchStates, STALE_AFTER, stateTimer } from './server-directory.mjs';
import { duration, LIFETIME, stateId } from './server-timer.mjs';

type Row = { id: number; name: string; region: string; start: number; veteran: boolean; level?: number|null; observed?: number };
type Actions = {
  cancelSearch: () => void;
  region: () => string;
  saved: () => unknown[];
  selected: () => {serverId?: string | null; startAt: number} | null;
  select: (timer: ReturnType<typeof stateTimer>, delayed: boolean) => void;
  api: (path: string) => Promise<any>;
};

export function mountDirectory(root: HTMLElement, actions: Actions) {
  const get = <T extends HTMLElement = HTMLElement>(attr: string) => root.querySelector<T>('[data-' + attr + ']')!;
  const query = root.querySelector<HTMLInputElement>('#state-query')!;
  const status = get('directory-status'), body = get('directory-body');
  const cohort = get<HTMLSelectElement>('cohort'), filter = get<HTMLSelectElement>('life-filter');
  const level = get<HTMLSelectElement>('level');
  const order = get<HTMLSelectElement>('directory-order'), refresh = get<HTMLButtonElement>('refresh-list');
  const prev = get<HTMLButtonElement>('prev'), next = get<HTMLButtonElement>('next');
  const presets = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const size = 6;
  let rows: Row[] = [], visible: Row[] = [], checkedAt = 0, page = 0, busy = false, failed = false;
  let refreshAt = 0, transitionAt = 0, quickAt = 0;
  const stamp = (t:number) => new Date(t).toLocaleString('en-US',
    {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const delayed = () => failed || Date.now() - checkedAt > STALE_AFTER;
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-region]'));
  const idFor = (r: Row) => stateId(r.id, r.region);

  function draw(reset = false) {
    const now = Date.now();
    if (reset) page = 0;
    const active = rows.filter(row => row.start <= now && row.start + LIFETIME > now);
    transitionAt = Infinity;
    for (const row of active) {
      for (const time of [row.start + LIFETIME, row.start + INTERVAL, row.start + LIFETIME - 86400000]) {
        if (time > now) transitionAt = Math.min(transitionAt, time);
      }
    }
    if (checkedAt + STALE_AFTER >= now) transitionAt = Math.min(transitionAt, checkedAt + STALE_AFTER + 1);
    for (const tab of tabs) {
      const region = tab.dataset.region;
      tab.textContent = (region === 'us' ? 'East US' : 'Europe') +
        (active.length ? ' · ' + active.filter(r => r.region === region).length : '');
    }
    visible = matchStates(active, {
      region: actions.region(), cohort: cohort.value, query: query.value, order: order.value,
      filter: filter.value, level:level.value, saved: actions.saved(),
    }, now);
    get('presets').hidden = !active.length;
    for (const preset of presets) {
      const key=preset.dataset.preset!;
      const selected=key===filter.value && !query.value.trim() && cohort.value==='all' && level.value==='all';
      preset.setAttribute('aria-pressed',String(selected));
      const count=preset.querySelector('span');
      if(count)count.textContent=String(matchStates(active,{region:actions.region(),filter:key},now).length);
    }
    get('directory-help').hidden = busy || !!visible.length;
    const pages = Math.max(1, Math.ceil(visible.length / size));
    page = Math.min(Math.max(0,page), pages - 1);
    get('directory-tools').hidden = !active.length;
    get('directory-results').hidden = !visible.length;
    const note = !active.length ? (busy ? 'Checking the latest State list…' :
      'State list unavailable. Look up an ID above or use your in-game Lifetime.') :
      !visible.length && get('ended').hidden ? (filter.value==='new' ?
      'No matching States opened in the last six hours. Try All active or check the next opening.' :
      'No matches in this list. Try a full State ID or change your filters.') : '';
    status.textContent = [active.length && delayed() ? 'Delayed list. Verify new openings in game.' : '', note].filter(Boolean).join(' ');
    status.dataset.error = String(!busy && (failed || (!!checkedAt && delayed())));
    const late = quickAt && now - quickAt > QUICK_INTERVAL*2;
    get('observed').textContent = active.length ? (quickAt ? (late?'Openings delayed':'New States') +
      ' · ' + stamp(quickAt) + '\n' : '') + 'Full check · ' + stamp(checkedAt) : 'Daily opening times below';
    const focused = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.state : null;
    body.replaceChildren();
    const start = page * size;
    const chunk = visible.slice(start, start + size);
    for (const row of chunk) {
      const tr = document.createElement('tr'), th = document.createElement('th');
      const id = idFor(row)!;
      th.scope = 'row';
      const target = document.createElement('button'), name = document.createElement('small');
      target.type = 'button';
      target.textContent = id;
      name.textContent = row.name;
      target.append(name);
      target.dataset.state = id;
      const selected = actions.selected();
      tr.dataset.selected = String(selected?.serverId === id && Math.abs(selected.startAt - row.start) < 60000);
      target.setAttribute('aria-pressed',tr.dataset.selected);
      target.addEventListener('click', () => {
        if (row.start + LIFETIME <= Date.now()) return draw();
        actions.select(stateTimer(row, checkedAt), delayed());
      });
      th.append(target);
      tr.append(th);
      const cells = ['Type / pop.','Lifetime','Raid in'].map(label => {
        const td = document.createElement('td');
        td.dataset.label = label;
        tr.append(td);
        return td;
      });
      cells[0].textContent = row.veteran ? 'Veteran' : 'First-timer';
      if (row.level != null && LEVELS[row.level]) {
        const badge=document.createElement('small');
        badge.dataset.population=String(row.level);
        badge.textContent=LEVELS[row.level];
        badge.title='Population observed ' + stamp(row.observed ?? checkedAt);
        cells[0].append(badge);
      }
      cells[1].textContent = duration(now - row.start);
      cells[2].textContent = duration(row.start + LIFETIME - now);
      body.append(tr);
      if (id === focused) target.focus({preventScroll:true});
    }
    prev.disabled = !page;
    next.disabled = page + 1 >= pages;
    get('page').textContent = (page + 1) + ' / ' + pages;
    get('directory-range').textContent = (start + 1) + '–' + (start + chunk.length) + ' of ' + visible.length;
  }

  async function load() {
    if (busy) return;
    busy = true;
    refresh.disabled = true;
    refresh.textContent = 'Checking…';
    try {
      const snapshot = await actions.api('list');
      const fresh = activeStates(snapshot);
      if (!fresh.length || snapshot.checkedAt < checkedAt) throw Error('Outdated directory');
      rows = fresh;
      checkedAt = snapshot.checkedAt;
      quickAt = snapshot.quickAt || 0;
      failed = false;
    } catch {
      failed = true;
    } finally {
      busy = false;
      refresh.disabled = false;
      refresh.textContent = 'Refresh list';
      refreshAt = Math.max(Date.now() + 60000, failed ? 0 : quickAt + QUICK_INTERVAL);
      draw();
    }
  }

  for (const select of [cohort,filter,level,order]) select.addEventListener('change', () => draw(true));
  refresh.addEventListener('click', load);
  prev.addEventListener('click', () => { page--; draw(); });
  next.addEventListener('click', () => { page++; draw(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { draw(); if (Date.now() >= refreshAt) void load(); }
  });
  setInterval(() => {
    if (document.hidden) return;
    const now = Date.now();
    if (now >= refreshAt) void load();
    if (now >= transitionAt) draw();
    else Array.from(body.querySelectorAll('tr')).forEach((tr, i) => {
      const row = visible[page * size + i];
      tr.cells[2].textContent = duration(now - row.start);
      tr.cells[3].textContent = duration(row.start + LIFETIME - now);
    });
  }, 1000);
  function applyPreset(value:string) {
    query.value='';
    level.value=cohort.value='all';
    filter.value=value;
    order.value=value==='ending'?'ending':'newest';
    draw(true);
  }
  for(const preset of presets) preset.addEventListener('click',()=>{
    actions.cancelSearch();
    applyPreset(preset.dataset.preset!);
  });
  void load();
  return {
    draw,
    showNewest() {
      applyPreset('all');
      get('directory-tools').scrollIntoView({block:'center'});
      body.querySelector('button')?.focus({preventScroll:true});
    },
    selectLocal(id: string | null) {
      const row = id ? rows.find(r => idFor(r) === id) : visible.length === 1 ? visible[0] : null;
      if (!row || row.start + LIFETIME <= Date.now()) return false;
      if (id) { level.value=cohort.value=filter.value='all'; }
      actions.select(stateTimer(row,checkedAt),delayed());
      return true;
    },
  };
}
