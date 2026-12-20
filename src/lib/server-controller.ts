import { nextOpening, openingCalendar, openingCountdown } from './server-schedule.mjs';
import { appendCredit } from './server-credits';
import { mountDirectory } from './server-browser';
import { LEVELS } from './server-directory.mjs';
import { SERVER_STORE, LIFETIME, stateId, timerFromLifetime, timerFromOpening, timerState, duration, cleanTimers, calendar } from './server-timer.mjs';
import {workspaceStorage} from './dashboard-workspace.mjs';

const root = document.querySelector<HTMLElement>('[data-server-center]')!;
const el = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
const text = (selector: string, value: string) => { el(selector).textContent = value; };
const message = (selector: string, value = '', error = false) => { text(selector, value); el(selector).dataset.error = String(error); };
const fmt = (time: number, utc = false) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', ...(utc ? { timeZone: 'UTC' } : {}) }).format(time);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
text('[data-device-zone]', zone + ' · local time');
type Timer = { veteran?: boolean; id?: string; name?: string; serverId?: string | null; region?: string; source?: string; startAt: number; wipeAt: number; periodDays: number; checkedAt?: number | null; population?: number | null };
let selected: Timer | null = null, region = 'eu', mode = 'lifetime', editingId: string | null = null;
let saved: any[] = [], originalInvalid = false, searchSequence = 0;
let missingState = '';
function setMissingState(id = '') {
  missingState = id;
  el('[data-missing-state]').hidden = !id;
  text('[data-missing-title]', id);
  el('[data-report-state]').dataset.reportState = id;
  text('[data-manual-target]', id ? 'Enter the Lifetime for ' + id + '.' : 'Enter the Lifetime from your game instead.');
  el('[data-manual-target]').classList.toggle('targeted', !!id);
}
let historySequence=0;
const historyPanel=el('[data-server-history]');
async function showHistory(id?:string|null, currentStart?:number, ended=false) {
  const token=++historySequence;
  historyPanel.hidden=true;
  historyPanel.replaceChildren();
  if (!id) return;
  try {
    const data=await api('history?id='+encodeURIComponent(id));
    if (token!==historySequence || data.serverId!==id) return;
    const add=(tag:string,value:string)=>{
      const node=document.createElement(tag);
      node.textContent=value;
      historyPanel.append(node);
    };
    const samples=data.levels.filter((s:any)=>s.start===currentStart && LEVELS[s.level]);
    if (samples.length) {
      add('h4',ended?'Recorded population':'Last recorded population');
      const changes=samples.filter((s:any,i:number)=>!i || samples[i-1].level!==s.level);
      for (const s of changes.slice(0,5)) add('p',LEVELS[s.level]+' · '+fmt(s.observed));
      add('small','Sampled levels only. Check State Selection for availability.');
    }
    const prior=data.runs.filter((r:any)=>r.start!==currentStart && (r.lastSeen || r.start+LIFETIME<=Date.now()));
    if (prior.length) {
      add('h4','Previous openings');
      for (const r of prior) add('p',r.name+' · '+fmt(r.start)+(r.lastSeen?' · Last seen '+fmt(r.lastSeen):''));
    }
    historyPanel.hidden=!historyPanel.childElementCount;
  } catch { /* Keep the working timer available if the archive cannot be read. */ }
}
function cancelStateSearch() {
  searchSequence++; setMissingState(); message('[data-search-feedback]');
  if (!el('[data-ended]').hidden) {
    el('[data-ended]').hidden=true;
    el('[data-current-panel]').hidden=false;
    text('[data-selected-title]','Select your server');
    text('[data-selected-source]','Choose a record or enter your in-game Lifetime.');
    void showHistory();
  }
}
function clearTimerEdit() { editingId = null; el('[data-cancel-edit]').hidden = true; }
try {
  const raw = workspaceStorage().getItem(SERVER_STORE);
  if (raw) { const parsed = JSON.parse(raw); if (!Array.isArray(parsed)) throw Error(); saved = cleanTimers(parsed); }
} catch { originalInvalid = true; message('[data-storage-feedback]', 'Saved timers could not be read. Your existing storage has been left untouched; saving a replacement is disabled.', true); }
const sourceName = (timer: Timer) => ({ metaforge: 'MetaForge', tracker: 'Directory', status: 'Lookup', 'manual-lifetime': 'Your in-game Lifetime', 'manual-opening': 'Your opening time', legacy: 'Saved custom schedule' }[timer.source || 'legacy']);
function commit(next: any[]) {
  if (originalInvalid) return false;
  try { workspaceStorage().setItem(SERVER_STORE, JSON.stringify(next)); saved = next; renderSaved(); directory.draw(); message('[data-storage-feedback]'); return true; }
  catch { message('[data-storage-feedback]', 'This browser could not save your timers. You can still calculate and export a calendar event.', true); return false; }
}
function selectTimer(timer: Timer, scroll = false) {
  setMissingState();
  el('[data-ended]').hidden=true;
  el('[data-current-panel]').hidden=false;
  void showHistory(timer.serverId,timer.startAt);
  selected = { ...timer };
  text('[data-selected-title]', timer.name || timer.serverId || 'My manual timer');
  text('[data-selected-source]', `${timer.region === 'us' ? 'East US' : timer.serverId ? 'Europe' : 'Manual estimate'} · ${timer.veteran ? 'Veteran · ' : ''}${sourceName(timer)}`);
  appendCredit(el('[data-selected-source]'),timer.source);
  el<HTMLInputElement>('[data-timer-name]').value = timer.name || timer.serverId || '';
  text('[data-raid-local]', fmt(timer.wipeAt)); text('[data-raid-utc]', fmt(timer.wipeAt, true));
  text('[data-opened-time]', 'Opened ' + fmt(timer.startAt, true) + (timer.checkedAt ? ' · Observed ' + fmt(timer.checkedAt, true) : ''));
  text('.lifetime-label span:last-child', timer.periodDays === 7 ? '7-day lifetime' : `${timer.periodDays}-day saved schedule`);
  text('[data-timer-note]', timer.periodDays !== 7 ? `Legacy ${timer.periodDays}-day custom schedule retained. Editing recalculates with the current seven-day ROB RUN rule.` : 'Calculated from the opening time. Check the Lifetime in your game if it differs.');
  el<HTMLButtonElement>('[data-save-timer]').disabled = originalInvalid;
  el<HTMLButtonElement>('[data-calendar]').disabled = timer.wipeAt <= Date.now();
  const planLink=el<HTMLAnchorElement>('[data-cycle-link]');planLink.hidden=timer.periodDays!==7 || !timer.id;planLink.href='/tools/cycle-planner/?timer='+encodeURIComponent(timer.id||'');
  message('[data-timer-feedback]'); tick(); directory.draw();
  if (scroll) el('#my-timer').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function downloadCalendar(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], {type: 'text/calendar;charset=utf-8'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const openingCards = all('[data-opening]').map(card => {
  const key = card.dataset.opening!;
  const time = card.querySelector('time')!;
  const count = card.querySelector<HTMLElement>('[data-opening-count]')!;
  const button = card.querySelector<HTMLButtonElement>('[data-opening-calendar]')!;
  button.hidden = false;
  button.addEventListener('click', () => {
    const now = Date.now();
    const at = nextOpening(key, now);
    downloadCalendar(openingCalendar(key, now), 'rob-run-' + key + '-opening.ics');
    const reminder = at - now > 600000 ? '10 minutes before' : 'at the scheduled time';
    message('[data-opening-message]', 'Import the calendar file for a one-time reminder ' + reminder + '.');
  });
  return { key, time, count, at: 0 };
});
function tick() {
  const now = Date.now();
  if (selected) {
    const state = timerState(selected, now);
    text('[data-countdown]', state.reached ? 'Estimated time reached' : duration(state.remaining));
    text('[data-age-label]', state.future ? 'Not opened yet' : duration(state.elapsed) + ' elapsed');
    el<HTMLProgressElement>('[data-lifetime-progress]').value = state.progress;
    el('#my-timer').dataset.reached = String(state.reached);
    el<HTMLButtonElement>('[data-calendar]').disabled = state.reached;
  }
  all('[data-saved-end]').forEach(e => { const ms = Number(e.dataset.savedEnd) - now; e.textContent = ms <= 0 ? 'Estimated time reached' : duration(ms); });
  for (const card of openingCards) {
    if (card.at <= now || card.at - now > 25 * 3600000) {
      card.at = nextOpening(card.key, now);
      card.time.dateTime = new Date(card.at).toISOString();
      card.time.textContent = fmt(card.at);
    }
    card.count.textContent = openingCountdown(card.at - now);
  }
}
function renderSaved() {
  const grid = el('[data-saved-servers]'); grid.replaceChildren();
  el('[data-saved-empty]').hidden = !!saved.length; el('[data-saved-note]').hidden = !saved.length;
  for (const row of saved) {
    const article = document.createElement('article'); article.className = 'saved-server';
    const title = document.createElement('h3'); title.textContent = row.name;
    const count = document.createElement('strong'); count.dataset.savedEnd = String(row.wipeAt);
    const meta = document.createElement('p'); meta.className = 'server-note'; meta.textContent = `${row.serverId || 'Manual timer'} · ${sourceName(row)}`;
    appendCredit(meta, row.source);
    const actions = document.createElement('div'); actions.className = 'saved-actions';
    const addAction = (name:string, fn:()=>void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-label',`${name} ${row.name}`); b.addEventListener('click',fn); actions.append(b); };
    addAction('Open',()=>{cancelStateSearch();clearTimerEdit();editingId=row.id;selectTimer(row,true);});
    if(row.periodDays===7){const planLink=document.createElement('a');planLink.href='/tools/cycle-planner/?timer='+encodeURIComponent(row.id);planLink.textContent='Plan this cycle →';actions.append(planLink);}
    addAction('Edit',()=>{
      cancelStateSearch();editingId=row.id;selectTimer(row);changeMode('opening');
      input('zone').value='utc'; input('opened').value=new Date(row.startAt).toISOString().slice(0,16);
      message('[data-manual-feedback]', `Editing ${row.name}. Recalculation uses seven days; save above to replace this timer.`);
      el('[data-cancel-edit]').hidden=false;el('#manual-timer').scrollIntoView({block:'start'});input('opened').focus();
    });
    addAction('Remove',()=>{if(commit(saved.filter(s=>s.id!==row.id))){if(editingId===row.id)clearTimerEdit();message('[data-storage-feedback]',`${row.name} removed from this browser.`);}});
    article.append(title,count,meta,actions); grid.append(article);
  }
  tick();
}
async function api(path:string) {
  const response = await fetch('/api/servers/'+path, { signal: AbortSignal.timeout(17000) });
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Source unavailable.');
  return value;
}
const directory = mountDirectory(root, {
  cancelSearch: cancelStateSearch, region: () => region, saved: () => saved, selected: () => selected, api,
  select: (timer, delayed) => {
    cancelStateSearch();
    clearTimerEdit();
    const existing = saved.find(s => s.serverId === timer.serverId && s.startAt === timer.startAt);
    if (existing) editingId = existing.id;
    selectTimer(existing ? {...timer, id:existing.id, name:existing.name} : timer, innerWidth < 801);
    message('[data-search-feedback]', 'Selected ' + timer.serverId + (delayed ? '. Verify the time in game.' : '.'), delayed);
  }
});
function chooseRegion(key: string) {
  region = key;
  all('[data-region]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.region === region)));
}
all('[data-region]').forEach(b => b.addEventListener('click', () => {
  cancelStateSearch();
  chooseRegion(b.dataset.region!);
  el<HTMLInputElement>('#state-query').value = '';
  directory.draw(true);
}));
el<HTMLInputElement>('#state-query').addEventListener('input', e => {
  cancelStateSearch();
  const value = (e.target as HTMLInputElement).value.trim();
  if (/^(US|NA)[\s-]*\d/i.test(value)) chooseRegion('us');
  if (/^EU[\s-]*\d/i.test(value)) chooseRegion('eu');
  directory.draw(true);
});
el('[data-show-newest]').addEventListener('click',()=>{
  cancelStateSearch();
  directory.showNewest();
});
for (const link of all('[data-reopened],[data-lifetime-shortcut]')) link.addEventListener('click',()=>changeMode('lifetime'));
el('[data-server-search]').addEventListener('submit',async e=>{
  e.preventDefault();
  cancelStateSearch();
  const seq = ++searchSequence;
  const id = stateId(el<HTMLInputElement>('#state-query').value, region);
  if(!id){
    if (el<HTMLInputElement>('#state-query').value.trim() && directory.selectLocal(null)) return;
    message('[data-search-feedback]','Select a matching State or enter a full ID, such as EU-0 6288.',true);
    return;
  }
  chooseRegion(id.startsWith('US') ? 'us' : 'eu');
  directory.draw(true);
  if (directory.selectLocal(id)) return;
  message('[data-search-feedback]', 'Checking ' + id + '…');
  let feedback = 'No active record found for ' + id + '.';
  let archive;
  try {
    const result = await api('lookup?id=' + encodeURIComponent(id));
    if (seq !== searchSequence) return;
    if (result.known && result.row?.serverId === id && result.row.startAt <= Date.now() && result.row.wipeAt > Date.now()) {
      clearTimerEdit();
      selectTimer(result.row, innerWidth < 801);
      message('[data-search-feedback]', (result.delayed ? 'Delayed record for ' : 'Found ') + id + '. Check the Lifetime in game to verify the estimate.', !!result.delayed);
      return;
    }
    if (result.ended && result.serverId===id) archive=result;
  } catch {
    feedback = 'Could not check ' + id + '. Retry or use your in-game Lifetime below.';
  }
  if (seq !== searchSequence) return;
  clearTimerEdit();
  selected = null;
  directory.draw();
  void showHistory(id,archive?.ended.start,Boolean(archive));
  if (!archive) setMissingState(id);
  text('[data-selected-title]', id);
  text('[data-selected-source]', 'Waiting for an in-game Lifetime');
  text('[data-countdown]', '—');
  text('[data-raid-local]', 'Enter your Lifetime to calculate an estimate.');
  for (const key of ['raid-utc','age-label','opened-time','timer-feedback','timer-note']) text('[data-'+key+']', '');
  text('.lifetime-label span:last-child','7-day lifetime');
  el<HTMLProgressElement>('[data-lifetime-progress]').value=0;
  el<HTMLInputElement>('[data-timer-name]').value='';
  el<HTMLButtonElement>('[data-save-timer]').disabled=true;
  el<HTMLButtonElement>('[data-calendar]').disabled=true;
  el('[data-cycle-link]').hidden=true;
  el('#my-timer').dataset.reached='false';
  if (archive) {
    const run=archive.ended;
    missingState=id;
    text('[data-manual-target]','Enter the new Lifetime for '+id+'.');
    text('[data-selected-source]',run.name+' · '+(run.veteran?'Veteran':'First-timer'));
    text('[data-ended] strong',run.lastSeen?'Previous cycle ended':'Estimated lifetime reached');
    text('[data-ended-open]','Opened · '+fmt(run.start));
    text('[data-last-seen]',run.lastSeen?'Last seen · '+fmt(run.lastSeen):'The estimated seven-day lifetime has elapsed.');
    text('[data-ended-note]',archive.partial?'We could not verify a newer opening. Check State Selection in game.':
      run.lastSeen?'No active cycle found. The last sighting is not an exact raid time.':'Check State Selection for the current opening.');
    el('[data-current-panel]').hidden=true;
    el('[data-ended]').hidden=false;
    directory.draw();
    message('[data-search-feedback]',id+' · Previous cycle found.');
    if (innerWidth<801) el('#my-timer').scrollIntoView({block:'start'});
    return;
  }
  message('[data-search-feedback]', feedback, true);
});
const input=(name:string)=>root.querySelector<HTMLInputElement|HTMLSelectElement>(`[name="${name}"]`)!;
function changeMode(next:string){mode=next;all('[data-input-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.inputMode===mode)));el('[data-lifetime-fields]').hidden=mode!=='lifetime';el('[data-opening-fields]').hidden=mode!=='opening';['days','hours','minutes','observed'].forEach(n=>input(n).disabled=mode!=='lifetime');['opened','zone'].forEach(n=>input(n).disabled=mode!=='opening');(input('opened') as HTMLInputElement).required=mode==='opening';message('[data-manual-feedback]');text('[data-manual-help]',mode==='lifetime'?`Lifetime means time already elapsed, not time left. Blank “Read at” means now. Reading times use ${zone}.`:`Opening time uses the selected zone. Local means ${zone}. The rule is 168 elapsed hours, including across daylight-saving changes.`);}
el('[data-enter-lifetime]').addEventListener('click',()=>{
  changeMode('lifetime');
  el('#manual-timer').scrollIntoView({block:'center'});
  input('days').focus({preventScroll:true});
});
all('[data-input-mode]').forEach(b=>b.addEventListener('click',()=>changeMode(b.dataset.inputMode!)));
function parseDate(value:string,utc=false){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Enter a valid date and time.');const date=new Date(value+(utc?'Z':''));const pad=(n:number)=>String(n).padStart(2,'0');const roundtrip=utc?date.toISOString().slice(0,16):`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;if(!Number.isFinite(date.getTime())||roundtrip!==value)throw Error('This local time does not exist. Check the date or use UTC.');return date.getTime();}
el('[data-manual-form]').addEventListener('submit',e=>{
  e.preventDefault();try{let timer:Timer;
    if(mode==='lifetime')timer=timerFromLifetime(Number(input('days').value),Number(input('hours').value),Number(input('minutes').value),input('observed').value?parseDate(input('observed').value):Date.now());
    else timer=timerFromOpening(parseDate(input('opened').value,input('zone').value==='utc'),{source:'manual-opening',checkedAt:Date.now()});
    const old=editingId&&!el('[data-cancel-edit]').hidden?saved.find(s=>s.id===editingId):null;
    if (!old) clearTimerEdit();
    const serverId=old?.serverId || missingState || null;
    cancelStateSearch();
    selectTimer({...timer,name:old?.name||serverId||'My manual timer',region:old?.region||region,serverId});
    message('[data-manual-feedback]','Estimate calculated. Name it and save above, or add it to your calendar.');
    if(innerWidth<801)el('#my-timer').scrollIntoView({block:'start'});
  }catch(error){message('[data-manual-feedback]',(error as Error).message,true);}
});
el('[data-cancel-edit]').addEventListener('click',()=>{const old=saved.find(s=>s.id===editingId);clearTimerEdit();if(old)selectTimer(old);message('[data-manual-feedback]','Edit cancelled. Your saved timer was not changed.');});
el('[data-save-timer]').addEventListener('click',()=>{
  if(!selected)return;
  const name=el<HTMLInputElement>('[data-timer-name]').value.trim()||selected.serverId||'My manual timer';
  const id=editingId||selected.id||('timer-'+crypto.randomUUID());
  const row={...selected,version:2,id,name};
  if(saved.length>=60&&!saved.some(s=>s.id===id)){message('[data-timer-feedback]','You have 60 saved timers. Remove one before adding another.',true);return;}
  const next=saved.some(s=>s.id===id)?saved.map(s=>s.id===id?row:s):[...saved,row];
  if(commit(next)){selectTimer(row);editingId=id;el('[data-cancel-edit]').hidden=true;message('[data-timer-feedback]','Saved in this browser.');try{workspaceStorage().setItem('rr_wipe_main',id);}catch{}}
});
el('[data-calendar]').addEventListener('click',()=>{
  if(!selected||selected.wipeAt<=Date.now())return;
  downloadCalendar(calendar({...selected,name:el<HTMLInputElement>('[data-timer-name]').value||selected.serverId||'My ROB RUN server'}),'rob-run-raid.ics');
  message('[data-timer-feedback]','Calendar file prepared with a one-hour reminder. Import it into your calendar.');
});
changeMode('lifetime');renderSaved();
try{const requested=new URLSearchParams(location.search).get('timer');const main=requested||workspaceStorage().getItem('rr_wipe_main');const restored=saved.find(s=>s.id===main);if(restored){editingId=restored.id;selectTimer(restored);}}catch{}
// The homepage can hand off a looked-up State ID without requiring a local save.
const homeState=stateId(new URLSearchParams(location.search).get('state'));
if(homeState){
  region=homeState.startsWith('US')?'us':'eu';
  el<HTMLInputElement>('#state-query').value=homeState;
  el<HTMLFormElement>('[data-server-search]').requestSubmit();
}
api('overview').then(data => {
  text('[data-steam-count]', data.players.toLocaleString('en-US'));
  text('[data-steam-time]', 'Whole game · ' + fmt(data.checkedAt, true));
}).catch(() => {
  text('[data-steam-count]', 'Unavailable');
  text('[data-steam-time]', 'Steam could not be checked. Try again later.');
});
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    openingCards.forEach(card => { card.at = 0; });
    tick();
  }
});
