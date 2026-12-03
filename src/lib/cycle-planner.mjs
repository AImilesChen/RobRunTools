import { DAY, LIFETIME, cleanTimers, SERVER_STORE, timerState } from './server-timer.mjs';

export const CYCLE_KEY = 'rr_cycle_plans_v1';
export const CYCLE_PATH = '/tools/cycle-planner/';
export const relatedTools = {
  vehicles: ['Vehicle budget', '/tools/vehicle-calculator/'],
  sale: ['Sale calculator', '/tools/sale-calculator/'],
  research: ['Shipment research', '/research/'],
  inventory: ['Bag planner', '/tools/inventory/'],
};
export const ideas = [
  { title: 'Plan a vehicle purchase', text: 'Check prices and plan the unlocks for your next van.', task: 'Check the Longhorn Van budget', tool: 'vehicles', image: 'van' },
  { title: 'Prepare a sale', text: 'Check what your buyers will pay before the raid.', task: 'Price my next sale', tool: 'sale', image: 'gold' },
  { title: 'Make space in your bag', text: 'Choose what fits and what to leave behind.', task: 'Check my bag layout', tool: 'inventory', image: 'bag' },
];

const validId = value => typeof value === 'string' && /^[a-z0-9_-]{1,80}$/i.test(value);
const validText = (value, limit) => typeof value === 'string' && value.trim() && value.length <= limit;
const validTime = value => Number.isSafeInteger(value) && value >= 0 && value <= 4102444800000;
const validDay = day => Number.isInteger(day) && day >= 1 && day <= 7;
function unique(rows) {
  return Array.isArray(rows) && rows.every(row => row && validId(row.id)) && new Set(rows.map(row => row.id)).size === rows.length;
}
export function validateCycles(rows) {
  if (!unique(rows) || !rows.every(p => validText(p.name, 80) && validTime(p.updated) &&
    (p.timerId === null || validId(p.timerId)) && (p.startAt === null || validTime(p.startAt) && validTime(p.startAt + LIFETIME)) &&
    typeof p.archived === 'boolean' && unique(p.tasks) && p.tasks.every(t =>
      validText(t.title, 120) && validDay(t.day) && typeof t.done === 'boolean' && (t.tool === '' || Object.hasOwn(relatedTools, t.tool))))) {
    throw Error('These cycle plans could not be read. Your saved copy has been kept.');
  }
  return rows;
}
export function readCycles(storage) {
  return validateCycles(JSON.parse(storage.getItem(CYCLE_KEY) ?? '[]'));
}
export function savedStates(storage) {
  return cleanTimers(JSON.parse(storage.getItem(SERVER_STORE) ?? '[]')).filter(t => t.periodDays === 7);
}
/** @param {{id?:string,serverId?:string,name?:string,startAt:number}|null} timer */
export function createCycle(timer = null, now = Date.now()) {
  return { id: crypto.randomUUID(), name: timer?.serverId || timer?.name || 'Manual plan', timerId: timer?.id ?? null,
    startAt: timer?.startAt ?? null, archived: false, updated: now, tasks: [] };
}
/** @param {any} plan @param {number} now @param {Array<{id:string,periodDays:number,startAt:number}>} timers */
export function cycleClock(plan, now = Date.now(), timers = []) {
  const linked = plan.archived ? null : timers.find(t => t.id === plan.timerId && t.periodDays === 7);
  const start = linked?.startAt ?? plan.startAt;
  if (start === null) return { day: null, phase: 'manual', start, end: null, remaining: null };
  const end = start + LIFETIME;
  const state = timerState({startAt: start, wipeAt: end}, now);
  return { start, end, remaining: state.remaining, day: Math.min(7, Math.floor(state.elapsed / DAY) + 1),
    phase: state.future ? 'future' : state.reached ? 'ended' : 'active' };
}
export function activeCycle(plans) {
  return plans.filter(p => !p.archived).sort((a,b) => b.updated - a.updated)[0];
}
export function transferTasks(plans, source, chosen, target, now) {
  if (source.archived || source.id === target.id || target.archived) throw Error('Choose an active destination plan.');
  const copied = source.tasks.filter(t => !t.done && chosen.includes(t.id)).map(t => ({...t, id: crypto.randomUUID(), day: 1}));
  if (!copied.length) throw Error('Choose at least one unfinished task.');
  target.tasks.push(...copied);
  target.updated = now;
  source.archived = true;
  source.updated = now;
  if (!plans.some(p => p.id === target.id)) plans.push(target);
}
export function exampleCycle() {
  const now = Date.UTC(2026, 11, 3, 22);
  const p = createCycle({serverId:'EU-0 6288', startAt:Date.UTC(2026,10,29,18)}, now);
  const tasks = [
    [1,'Read the first-run guide','',true],[1,'Choose a starting route','',true],
    [2,'Check my bag layout','inventory',true],[3,'Find a buyer','',true],[4,'Compare the vans','vehicles',true],
    [5,ideas[0].task,'vehicles',false],[5,ideas[1].task,'sale',false],[5,'Review the van unlock path','research',true],
    [6,'Pack the trunk','inventory',false],[7,'Review the final sale','sale',false],
  ];
  p.tasks = tasks.map(([day,title,tool,done]) => ({id:crypto.randomUUID(),day,title,tool,done}));
  return {plan:p, now};
}
