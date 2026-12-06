import { SERVER_STORE, DAY, stateId, timerFromLifetime, timerFromOpening, timerState, duration, cleanTimers, calendar } from './server-timer.mjs';
import {workspaceStorage} from './dashboard-workspace.mjs';

const root = document.querySelector<HTMLElement>('[data-server-center]')!;
const el = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
const text = (selector: string, value: string) => { el(selector).textContent = value; };
const message = (selector: string, value = '', error = false) => { text(selector, value); el(selector).dataset.error = String(error); };
const fmt = (time: number, utc = false) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', ...(utc ? { timeZone: 'UTC' } : {}) }).format(time);
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
text('[data-device-zone]', zone + ' · local time');
type Timer = { id?: string; name?: string; serverId?: string | null; region?: string; source?: string; startAt: number; wipeAt: number; periodDays: number; checkedAt?: number | null; population?: number | null };
let directory = JSON.parse(document.querySelector('#server-fallback')!.textContent!);
let rows: Timer[] = directory.rows;
let selected: Timer | null = null, region = 'eu', filter = 'all', page = 0, query = '', mode = 'lifetime', editingId: string | null = null;
const pageSize = 6;
const listFreshnessMs = 15 * 60_000;
let saved: any[] = [], originalInvalid = false, listBusy = false, searchSequence = 0;
function cancelStateSearch() { searchSequence++; message('[data-search-feedback]'); }
function clearTimerEdit() { editingId = null; el('[data-cancel-edit]').hidden = true; }
try {
  const raw = workspaceStorage().getItem(SERVER_STORE);
  if (raw) { const parsed = JSON.parse(raw); if (!Array.isArray(parsed)) throw Error(); saved = cleanTimers(parsed); }
} catch { originalInvalid = true; message('[data-storage-feedback]', 'Saved timers could not be read. Your existing storage has been left untouched; saving a replacement is disabled.', true); }
const sourceName = (timer: Timer) => ({ tracker: 'Server directory observation', status: 'Server lookup observation', 'manual-lifetime': 'Your in-game Lifetime', 'manual-opening': 'Your opening time', legacy: 'Saved custom schedule' }[timer.source || 'legacy']);
function commit(next: any[]) {
  if (originalInvalid) return false;
  try { workspaceStorage().setItem(SERVER_STORE, JSON.stringify(next)); saved = next; renderSaved(); renderDirectory(); message('[data-storage-feedback]'); return true; }
  catch { message('[data-storage-feedback]', 'This browser could not save your timers. You can still calculate and export a calendar event.', true); return false; }
}
function selectTimer(timer: Timer, scroll = false) {
  selected = { ...timer };
  text('[data-selected-title]', timer.name || timer.serverId || 'My manual timer');
  text('[data-selected-source]', `${timer.region === 'us' ? 'East US' : timer.serverId ? 'Europe' : 'Manual estimate'} · ${sourceName(timer)}`);
  el<HTMLInputElement>('[data-timer-name]').value = timer.name || timer.serverId || '';
  text('[data-raid-local]', fmt(timer.wipeAt)); text('[data-raid-utc]', fmt(timer.wipeAt, true));
  text('[data-opened-time]', 'Opened ' + fmt(timer.startAt, true) + (timer.checkedAt ? ' · Observed ' + fmt(timer.checkedAt, true) : ''));
  text('.lifetime-label span:last-child', timer.periodDays === 7 ? '7-day lifetime' : `${timer.periodDays}-day saved schedule`);
  text('[data-timer-note]', timer.periodDays !== 7 ? `Legacy ${timer.periodDays}-day custom schedule retained. Editing recalculates with the current seven-day ROB RUN rule.` : 'Calculated from the opening time. Check the Lifetime in your game if it differs.');
  el<HTMLButtonElement>('[data-save-timer]').disabled = originalInvalid;
  el<HTMLButtonElement>('[data-calendar]').disabled = timer.wipeAt <= Date.now();
  const planLink=el<HTMLAnchorElement>('[data-cycle-link]');planLink.hidden=timer.periodDays!==7 || !timer.id;planLink.href='/tools/cycle-planner/?timer='+encodeURIComponent(timer.id||'');
  message('[data-timer-feedback]'); tick(); renderDirectory();
  if (scroll) el('#my-timer').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function updateDirectoryTimes() {
  all('[data-row-end]').forEach(e => { const reached = Number(e.dataset.rowEnd) <= Date.now(); e.textContent = reached ? 'Time reached' : duration(Number(e.dataset.rowEnd) - Date.now()); });
  all('[data-row-start]').forEach(e => { e.textContent = duration(Date.now() - Number(e.dataset.rowStart)); });
}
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
  updateDirectoryTimes();
  const delayed = now - directory.checkedAt > listFreshnessMs;
  text('[data-list-freshness]', `${delayed ? 'Data delayed · ' : ''}Observed source records · not a health check`);
}
function renderDirectory() {
  const now = Date.now(), term = query.toUpperCase().replace(/[\s-]/g, '');
  let visible = rows.filter(r => r.region === region && r.wipeAt > now && (!term || r.serverId!.replace(/[\s-]/g, '').includes(term)));
  if (filter === 'new') visible = visible.filter(r => now - r.startAt < 3600000);
  if (filter === 'ending') visible = visible.filter(r => r.wipeAt - now <= DAY);
  if (filter === 'saved') visible = visible.filter(r => saved.some(s => s.serverId === r.serverId));
  const sorting = el<HTMLSelectElement>('[data-server-sort]').value;
  visible.sort(sorting === 'ending' ? (a,b)=>a.wipeAt-b.wipeAt : sorting === 'population' ? (a,b)=>(b.population ?? -1)-(a.population ?? -1) : sorting === 'id' ? (a,b)=>a.serverId!.localeCompare(b.serverId!,undefined,{numeric:true}) : (a,b)=>b.startAt-a.startAt);
  page = Math.max(0, Math.min(page, Math.max(0, Math.ceil(visible.length/pageSize)-1)));
  const body = el('[data-state-rows]'); body.replaceChildren();
  for (const row of visible.slice(page * pageSize, (page + 1) * pageSize)) {
    const tr = document.createElement('tr'), th = document.createElement('th'), button = document.createElement('button');
    th.scope = 'row'; button.type = 'button'; button.textContent = row.serverId!; button.setAttribute('aria-label', 'Select ' + row.serverId); button.addEventListener('click', () => { cancelStateSearch(); clearTimerEdit(); selectTimer(row, innerWidth < 801); });
    th.append(button); tr.append(th); tr.dataset.selected = String(row.serverId === selected?.serverId);
    const pop = document.createElement('td'); pop.dataset.label = 'Players'; pop.textContent = row.population == null ? 'Unknown' : row.population.toLocaleString('en-US');
    const age = document.createElement('td'); age.dataset.label = 'Lifetime'; age.dataset.rowStart = String(row.startAt);
    const end = document.createElement('td'); end.dataset.label = 'Raid in'; end.dataset.rowEnd = String(row.wipeAt);
    tr.append(pop, age, end); body.append(tr);
  }
  text('[data-results-count]', `${visible.length} matching ${visible.length === 1 ? 'record' : 'records'}`);
  text('[data-page-number]', `${page+1} / ${Math.max(1,Math.ceil(visible.length/pageSize))}`);
  el<HTMLButtonElement>('[data-previous]').disabled = page === 0;
  el<HTMLButtonElement>('[data-next]').disabled = (page+1)*pageSize >= visible.length;
  el('[data-directory-empty]').hidden = visible.length > 0;
  all<HTMLButtonElement>('[data-region]').forEach(b => { const count = rows.filter(r=>r.region===b.dataset.region&&r.wipeAt>now).length; b.textContent = (b.dataset.region === 'eu' ? 'Europe' : 'East US') + ` · ${count}`; b.setAttribute('aria-pressed',String(b.dataset.region===region)); });
  all('[data-server-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.serverFilter===filter)));
  updateDirectoryTimes();
}
function renderSaved() {
  const grid = el('[data-saved-servers]'); grid.replaceChildren();
  el('[data-saved-empty]').hidden = !!saved.length; el('[data-saved-note]').hidden = !saved.length;
  for (const row of saved) {
    const article = document.createElement('article'); article.className = 'saved-server';
    const title = document.createElement('h3'); title.textContent = row.name;
    const count = document.createElement('strong'); count.dataset.savedEnd = String(row.wipeAt);
    const meta = document.createElement('p'); meta.className = 'server-note'; meta.textContent = `${row.serverId || 'Manual timer'} · ${sourceName(row)}`;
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
async function refreshList(userRequested = false) {
  if (listBusy) return; listBusy=true; el<HTMLButtonElement>('[data-refresh-list]').disabled=true;
  try {
    const data=await api('list'); if(!Array.isArray(data.rows)||!Number.isFinite(data.checkedAt))throw Error();
    directory=data; rows=data.rows;
    message('[data-list-feedback]', userRequested ? 'List checked. Last observed ' + fmt(data.checkedAt, true) + '.' : '');
    text('[data-list-time]',fmt(data.checkedAt,true));
    text('[data-source-times]','List observed '+fmt(data.checkedAt,true)+'. Served via this site with a five-minute source cache.');
    if(selected?.source==='tracker'){const row=rows.find(r=>r.serverId===selected!.serverId);if(row)selectTimer({...row,name:selected.name,id:selected.id});}
    renderDirectory();tick();
  } catch { message('[data-list-feedback]','Could not refresh the public list. Showing the last observed records. Use your in-game Lifetime to verify.',true); }
  finally { listBusy=false;el<HTMLButtonElement>('[data-refresh-list]').disabled=false; }
}
all('[data-region]').forEach(b=>b.addEventListener('click',()=>{cancelStateSearch();region=b.dataset.region!;page=0;query='';el<HTMLInputElement>('#state-query').value='';renderDirectory();}));
all('[data-server-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.serverFilter!;page=0;renderDirectory();}));
el('[data-server-sort]').addEventListener('change',()=>{page=0;renderDirectory();});
el<HTMLInputElement>('#state-query').addEventListener('input',e=>{cancelStateSearch();query=(e.target as HTMLInputElement).value;page=0;renderDirectory();});
el('[data-previous]').addEventListener('click',()=>{page--;renderDirectory();});
el('[data-next]').addEventListener('click',()=>{page++;renderDirectory();});
el('[data-refresh-list]').addEventListener('click',()=>refreshList(true));
el('[data-server-search]').addEventListener('submit',async e=>{
  e.preventDefault();
  const seq = ++searchSequence;
  const id = stateId(el<HTMLInputElement>('#state-query').value, region);
  if(!id){message('[data-search-feedback]','Enter a State ID, such as EU-0 6288 or 6288.',true);return;}
  region=id.startsWith('US')?'us':'eu';query=id;page=0;filter='all';renderDirectory();
  const activeRecord = () => rows.find(row => row.serverId === id && row.wipeAt > Date.now());
  const show = (row: Timer, feedback: string) => {
    clearTimerEdit();
    selectTimer(row, innerWidth < 801);
    message('[data-search-feedback]', feedback);
  };
  const found = activeRecord();
  if (found?.checkedAt && Date.now() - found.checkedAt <= listFreshnessMs) {
    show(found, 'Selected ' + id + '. Check the source observation time.');
    return;
  }
  message('[data-search-feedback]', 'Checking a public reference…');
  let feedback = 'No public record for this ID. Enter your in-game Lifetime below.';
  try {
    const result = await api('lookup?id=' + encodeURIComponent(id));
    if (seq !== searchSequence) return;
    if (result.known) {
      show(result.row, 'Server found. Population is unavailable for this record.');
      return;
    }
  } catch {
    feedback = 'Could not check this ID. Retry or use your in-game Lifetime below.';
  }
  if (seq !== searchSequence) return;
  const fallback = activeRecord();
  if (fallback) {
    const recent = fallback.checkedAt && Date.now() - fallback.checkedAt <= listFreshnessMs;
    show(fallback, recent ? 'Selected ' + id + ' from the refreshed list.' : 'Showing the last observed record. Verify the Lifetime in your game.');
  } else {
    message('[data-search-feedback]', feedback, true);
  }
});
const input=(name:string)=>root.querySelector<HTMLInputElement|HTMLSelectElement>(`[name="${name}"]`)!;
function changeMode(next:string){mode=next;all('[data-input-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.inputMode===mode)));el('[data-lifetime-fields]').hidden=mode!=='lifetime';el('[data-opening-fields]').hidden=mode!=='opening';['days','hours','minutes','observed'].forEach(n=>input(n).disabled=mode!=='lifetime');['opened','zone'].forEach(n=>input(n).disabled=mode!=='opening');(input('opened') as HTMLInputElement).required=mode==='opening';message('[data-manual-feedback]');text('[data-manual-help]',mode==='lifetime'?`Lifetime means time already elapsed, not time left. Blank “Read at” means now. Reading times use ${zone}.`:`Opening time uses the selected zone. Local means ${zone}. The rule is 168 elapsed hours, including across daylight-saving changes.`);}
all('[data-input-mode]').forEach(b=>b.addEventListener('click',()=>changeMode(b.dataset.inputMode!)));
function parseDate(value:string,utc=false){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Enter a valid date and time.');const date=new Date(value+(utc?'Z':''));const pad=(n:number)=>String(n).padStart(2,'0');const roundtrip=utc?date.toISOString().slice(0,16):`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;if(!Number.isFinite(date.getTime())||roundtrip!==value)throw Error('This local time does not exist. Check the date or use UTC.');return date.getTime();}
el('[data-manual-form]').addEventListener('submit',e=>{
  e.preventDefault();try{let timer:Timer;
    if(mode==='lifetime')timer=timerFromLifetime(Number(input('days').value),Number(input('hours').value),Number(input('minutes').value),input('observed').value?parseDate(input('observed').value):Date.now());
    else timer=timerFromOpening(parseDate(input('opened').value,input('zone').value==='utc'),{source:'manual-opening',checkedAt:Date.now()});
    const old=editingId&&!el('[data-cancel-edit]').hidden?saved.find(s=>s.id===editingId):null;
    if (!old) clearTimerEdit();
    cancelStateSearch();
    selectTimer({...timer,name:old?.name||'My manual timer',region:old?.region||region,serverId:old?.serverId||null});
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
  const url=URL.createObjectURL(new Blob([calendar({...selected,name:el<HTMLInputElement>('[data-timer-name]').value||selected.serverId||'My ROB RUN server'})],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='rob-run-raid.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('[data-timer-feedback]','Calendar file prepared with a one-hour reminder. Import it into your calendar.');
});
changeMode('lifetime');text('[data-list-time]',fmt(directory.checkedAt,true));renderSaved();renderDirectory();
try{const requested=new URLSearchParams(location.search).get('timer');const main=requested||workspaceStorage().getItem('rr_wipe_main');const restored=saved.find(s=>s.id===main);if(restored){editingId=restored.id;selectTimer(restored);}}catch{}
refreshList();
// The homepage can hand off a looked-up State ID without requiring a local save.
const homeState=stateId(new URLSearchParams(location.search).get('state'));
if(homeState){
  region=homeState.startsWith('US')?'us':'eu';
  el<HTMLInputElement>('#state-query').value=homeState;
  el<HTMLFormElement>('[data-server-search]').requestSubmit();
}
api('overview').then(data=>{text('[data-steam-count]',data.players.toLocaleString('en-US'));text('[data-steam-time]','Whole game · '+(data.source==='Steam Web API'?'Steam Web API':'Community observation')+' · '+fmt(data.checkedAt,true));const link=el<HTMLAnchorElement>('[data-steam-source]');link.href=data.source==='Steam Web API'?'https://store.steampowered.com/app/4262460/ROB_RUN/':'#server-sources';link.textContent=data.source==='Steam Web API'?'Steam source ↗':'Player count source ↓';}).catch(()=>{text('[data-steam-count]','Unavailable');text('[data-steam-time]','Steam could not be checked. Try again later.');});
setInterval(tick,1000);setInterval(()=>{renderDirectory();if(!document.hidden)refreshList();},300000);
