import test from 'node:test';
import assert from 'node:assert/strict';
import {activeCycle,createCycle,cycleClock,exampleCycle,savedStates,transferTasks,validateCycles} from '../src/lib/cycle-planner.mjs';
import {readDashboard,exportDashboard,parseDashboardBackup,mergeDashboard,writeDashboard} from '../src/lib/dashboard-model.mjs';
import {DAY, timerFromOpening} from '../src/lib/server-timer.mjs';
const start=Date.UTC(2026,10,29,18);
test('cycle days use 24 elapsed hours and finish at the estimated boundary',()=>{
  const plan=createCycle(timerFromOpening(start));
  for(const [elapsed,phase,day] of [[-1,'future',1],[0,'active',1],[DAY-1,'active',1],[DAY,'active',2],[7*DAY-1,'active',7],[7*DAY,'ended',7]]){
    const clock=cycleClock(plan,start+elapsed);
    assert.equal(clock.phase,phase);assert.equal(clock.day,day);
  }
  assert.equal(cycleClock(createCycle()).day,null);
});
test('saved seven-day timer recalibration and legacy schedules',()=>{
  const t={...timerFromOpening(start),name:'My state',id:'timer-a'},plan=createCycle(t);
  const timers=savedStates({getItem:()=>JSON.stringify([t,{...t,id:'legacy',periodDays:3}])});
  assert.equal(timers.length,1);
  assert.equal(cycleClock(plan,start+DAY,timers).day,2);
  timers[0].startAt+=DAY;
  assert.equal(cycleClock(plan,start+DAY,timers).day,1);
  plan.archived=true;
  assert.equal(cycleClock(plan,start+DAY,timers).day,2);
});
test('carryover copies selected unfinished tasks once, without changing the original checklist',()=>{
  const {plan}=exampleCycle(), dest=createCycle(), rows=[plan], sourceTasks=structuredClone(plan.tasks);
  const wanted=plan.tasks.find(t=>!t.done);
  transferTasks(rows,plan,[wanted.id,plan.tasks.find(t=>t.done).id],dest,Date.now());
  assert.deepEqual(validateCycles(rows),rows);assert.deepEqual(plan.tasks,sourceTasks);
  assert.deepEqual(dest.tasks.map(t=>[t.title,t.day,t.done]),[[wanted.title,1,false]]);
  assert.notEqual(dest.tasks[0].id,wanted.id);assert.equal(activeCycle(rows).id,dest.id);
  assert.throws(()=>transferTasks(rows,plan,[wanted.id],dest,Date.now()));assert.equal(dest.tasks.length,1);
});
test('dashboard can round-trip cycle backups and reject invalid tasks without overwriting local plans',()=>{
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const ctx={mapIds:[],availablePlaces:new Set(),items:new Map(),weapons:new Map()};
  const {plan}=exampleCycle();writeDashboard(storage,{cycles:[plan]},ctx);
  const snapshot=readDashboard(storage,ctx);
  const restored=parseDashboardBackup(exportDashboard(snapshot),ctx);assert.deepEqual(restored.cycles,[plan]);
  assert.equal(mergeDashboard(snapshot,restored,ctx).data.cycles.length,1);
  const bad=structuredClone(plan);bad.tasks[0].day=8;
  assert.throws(()=>writeDashboard(storage,{cycles:[bad]},ctx));
  assert.deepEqual(readDashboard(storage,ctx).data.cycles,[plan]);
});
