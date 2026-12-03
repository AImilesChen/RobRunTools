import React, {useEffect, useRef, useState} from 'react';
import {DAY, duration, timerFromLifetime, SERVER_STORE} from '../lib/server-timer.mjs';
import {CYCLE_KEY, CYCLE_PATH, activeCycle, createCycle, cycleClock, exampleCycle, ideas, readCycles, relatedTools, savedStates, transferTasks, validateCycles} from '../lib/cycle-planner.mjs';

const days = Array.from({length:7}, (_,i) => i + 1);
const dayDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'UTC'});
const time = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', timeZone:'UTC'});
const stamp = ms => dayDate.format(ms) + ' · ' + time.format(ms) + ' UTC';
const openTask = () => ({kind:'task', title:'', tool:'', day:1});
function Dialog({title, children, close}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="cycle-modal" ref={ref} aria-labelledby="cycle-dialog-title" onCancel={e=>{e.preventDefault();close();}}>
    <header><h2 id="cycle-dialog-title">{title}</h2><button type="button" onClick={close} aria-label="Close dialog">×</button></header>{children}
  </dialog>;
}
function ServerSetup({timers, link, manual, lifetime, initialTimer}) {
  const [id,setId] = useState(initialTimer || timers[0]?.id || '');
  const selected = timers.some(t=>t.id===id) ? id : timers[0]?.id || '';
  return <div className="cycle-setup"><div className="cycle-setup-art"/>
    <p>Choose your saved state to plan around its estimated Federal Raid, or start with a manual checklist.</p>
    <label>Saved state<select value={selected} onChange={e=>setId(e.target.value)}><option value="">{timers.length?'Choose a state':'No seven-day timers saved'}</option>{timers.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <button className="cp-primary" disabled={!selected} onClick={()=>link(timers.find(t=>t.id===selected))}>Link saved state</button>
    <div className="cp-actions"><button onClick={lifetime}>Enter server Lifetime</button><button onClick={manual}>Start a manual list</button></div></div>;
}
export default function CyclePlanner(){
  const [plans,setPlans] = useState([]), [timers,setTimers] = useState([]);
  const [selected,setSelected] = useState(''), [pickedDay,pickDay] = useState(null);
  const [now,setNow] = useState(0), [ready,setReady] = useState(false), [demo,setDemo] = useState(false);
  const [modal,show] = useState(null), [notice,say] = useState(''), [failure,fail] = useState('');

  const inMemory = useRef([]), locked = useRef(false), alive = useRef(true);
  const plan = plans.find(p=>p.id===selected) || activeCycle(plans);
  const clock = plan && cycleClock(plan, now, timers);
  const day = pickedDay ?? clock?.day ?? 1;
  const tasks = plan?.tasks.filter(t=>t.day === day) || [];
  const done = plan?.tasks.filter(t=>t.done).length || 0;
  const ended = clock?.phase==='ended', history = !!plan?.archived, readOnly = ended || history;
  const nextTask = plan?.tasks.filter(t=>!t.done && t.day>day).sort((a,b)=>a.day-b.day)[0];
  const close = ()=>{show(null); fail('');};
  function choose(id, focusDay = null) {
    setSelected(id); pickDay(focusDay);
    if(!demo){
      const url=new URL(location.href);
      url.searchParams.delete('timer');
      if(id) url.searchParams.set('plan',id); else url.searchParams.delete('plan');
      window.history.replaceState(null,'',url);
    }
  }
  useEffect(()=>{
    alive.current=true;
    const params = new URLSearchParams(location.search);
    const isDemo = params.get('preview')==='design';
    setDemo(isDemo);
    function load(){
      try {
        const rows = readCycles(localStorage);
        setPlans(rows);
        const saved = savedStates(localStorage);
        setTimers(saved);
        return {rows,saved};
      } catch(error){fail(error.message || 'Local storage is unavailable.');return null;}
    }
    if(isDemo){
      const sample=exampleCycle(); inMemory.current=[sample.plan];setPlans(inMemory.current);setSelected(sample.plan.id);setNow(sample.now);
    }else{
      const data=load(), requested=params.get('timer');
      const existing=data?.rows.find(p=>p.id===params.get('plan'));
      if(requested && data){
        const timer=data.saved.find(t=>t.id===requested);
        const linked=data.rows.find(p=>p.timerId===requested && !p.archived);
        if(linked)setSelected(linked.id);
        else if(timer){
          // The saved timer link opens (or resumes) one plan even if followed in two tabs.
          const enter=()=>{
            const rows=readCycles(localStorage);
            let target=rows.find(p=>p.timerId===requested && !p.archived);
            if(!target){
              target=createCycle(timer);rows.push(target);
              localStorage.setItem(CYCLE_KEY,JSON.stringify(validateCycles(rows)));
            }
            if(alive.current){setPlans(rows);choose(target.id);}
          };
          (navigator.locks?navigator.locks.request(CYCLE_KEY,enter):Promise.resolve().then(enter)).catch(err=>fail(err.message));
        }
        else say('This saved seven-day timer is unavailable. Choose another state or start a manual list.');
      }else if(existing)setSelected(existing.id);
      setNow(Date.now());
    }
    setReady(true);
    const refresh=()=>{if(!isDemo){load();setNow(Date.now());}};
    const sync=e=>{if(e.key===null || [CYCLE_KEY,SERVER_STORE].includes(e.key))refresh();};
    window.addEventListener('storage',sync);window.addEventListener('pageshow',refresh);
    const interval=isDemo?null:setInterval(()=>setNow(Date.now()),15000);
    return ()=>{alive.current=false;clearInterval(interval);window.removeEventListener('storage',sync);window.removeEventListener('pageshow',refresh);};
  },[]);
  async function update(change, message){
    if(locked.current)return;
    locked.current=true;
    try {
      const commit=()=>{
        const rows=demo ? structuredClone(inMemory.current) : readCycles(localStorage);
        const current=rows.find(p=>p.id===plan?.id);
        const result=change(rows,current);
        validateCycles(rows);
        if(demo)inMemory.current=rows;
        else localStorage.setItem(CYCLE_KEY,JSON.stringify(rows));
        if(alive.current){
          setPlans(rows);close();say(message);
          if(result)choose(result.id,result.focusDay ?? null);
        }
      };
      if(!demo && navigator.locks)await navigator.locks.request(CYCLE_KEY, commit);else commit();
    }catch(e){fail(e.message || 'This browser could not save the change.');}
    finally{locked.current=false;}
  }
  function editCurrent(current){
    if(!current || current.archived || cycleClock(current,demo?now:Date.now(),timers).phase==='ended')throw Error('This cycle is closed. Return to your active plan.');
    current.updated=demo?now:Date.now();
    return current;
  }
  function begin(timer, forceNew=false){
    const isNew=forceNew || modal?.newPlan || !plan || history;
    update((rows,current)=>{
      const existing=timer?.id && rows.find(p=>!p.archived && p.timerId===timer.id);
      if(existing){
        if(!isNew && current && !current.archived && current.id!==existing.id && current.startAt===null && current.tasks.length)
          throw Error('That state already has a cycle. Choose it in My cycles, or link this list to a different state.');
        return existing;
      }
      // A manual draft can be linked without losing its tasks. A different state gets its own plan.
      if(!isNew && current && !current.archived && (!current.timerId && (current.startAt===null || !timer?.id)) && timer){
        Object.assign(current,{startAt:timer.startAt,timerId:timer.id??null,name:timer.serverId || timer.name || 'My state',updated:Date.now()});return current;
      }
      const created=createCycle(timer);rows.push(created);return created;
    },timer?'State linked.':'Manual plan created.');
  }
  function editTask(t){show({...openTask(), day,...t,kind:'task'});}
  function saveTask(e){
    e.preventDefault();
    const title=modal.title.trim();
    if(!title){fail('Enter a task name.');return;}
    update((rows,current)=>{
      let target;
      if(!plan){target=createCycle();rows.push(target);}else target=editCurrent(current);
      const values={title,day:Number(modal.day),tool:modal.tool};
      if(modal.id){
        const t=target.tasks.find(t=>t.id===modal.id);
        if(!t)throw Error('This task has been removed.');
        Object.assign(t,values);
      }else target.tasks.push({...values,id:crypto.randomUUID(),done:false});
      return {id:target.id,focusDay:values.day};
    },'Task saved.');
  }
  function toggle(id,checked){
    update((rows,current)=>{
      const t=editCurrent(current).tasks.find(t=>t.id===id);
      if(!t)throw Error('This task has been removed.');
      t.done=checked;
    },checked?'Task completed.':'Task reopened.');
  }
  function finish(carry){
    update((rows,current)=>{
      if(!current || current.archived)throw Error('This cycle is already archived.');
      const latest=cycleClock(current,demo?now:Date.now(),timers);
      if(carry && latest.phase!=='ended')throw Error('This cycle is still active.');
      current.startAt=latest.start;
      if(carry){
        const target=modal.target?rows.find(p=>p.id===modal.target):createCycle();
        if(!target || cycleClock(target,now,timers).phase==='ended')throw Error('Choose an active destination.');
        transferTasks(rows,current,modal.chosen,target,Date.now());return target;
      }
      current.archived=true;current.updated=Date.now();return current;
    },carry?'Tasks copied to Day 1. The original cycle is archived.':'Cycle archived.');
  }
  const setField=(key,value)=>show({...modal,[key]:value});
  const review=()=>show({kind:'finish',chosen:[],target:''});
  return <>
    {demo && <div className="cp-preview">Example cycle · Changes are temporary. <a href={CYCLE_PATH}>Open my planner →</a></div>}
    {failure && !modal && <p role="alert" className="cp-error">{failure}</p>}
    {!ready && <p role="status">Opening your planner…</p>}
    {ready && !plan && <section className="cp-panel cp-start"><div><h2>Start your cycle</h2><p>Give each day a goal. Keep your list here between runs.</p><a href={CYCLE_PATH+'?preview=design'}>View an example cycle →</a></div><ServerSetup timers={timers} link={begin} manual={()=>begin(null,true)} lifetime={()=>show({kind:'lifetime',newPlan:true})}/></section>}
    {plan && <>
      <section className="cp-state cp-panel" aria-label="Your cycle">
        <div className="cp-state-line"><h2>{plan.name}</h2><strong>{history?'Archived':clock.phase==='manual'?'Manual cycle':clock.phase==='future'?'Upcoming':ended?'Estimate reached':`Day ${clock.day} of 7`}</strong>
        {clock.phase==='active' && <strong>{duration(clock.remaining).split(' ').slice(0,2).join(' ')} left</strong>}
        {clock.end!==null && <span>Est. {stamp(clock.end)}</span>}
        {!history && !ended && <button className="cp-text" onClick={()=>show({kind:'setup'})}>{clock.phase==='manual'?'Link a state':'Change state'}</button>}</div>
        <div className="cp-state-meta">{clock.start===null?'Plan by day. Link a state when you know its Lifetime.':<><span>Cycle opens <b>{stamp(clock.start)}</b></span><span>Now <b>{stamp(now)}</b></span><span>Estimated end <b>{stamp(clock.end)}</b></span></>}</div>
      </section>
      {ended && !history && <div className="cp-expired"><div><h2>Estimated cycle ended</h2><p>Check your state in game. {plan.tasks.length-done} unfinished tasks.</p></div><button className="cp-primary" onClick={review}>Review unfinished tasks</button></div>}
      <nav className="cp-days" aria-label="Days in this cycle">{days.map(d=><button key={d} onClick={()=>pickDay(d)} aria-label={`Day ${d}${clock.phase==='active' && d===clock.day?', today':''}`} aria-pressed={day===d}>
        <b><i>Day </i>{d}</b><small>{clock.phase==='active' && d===clock.day?'Today':clock.start===null?'':dayDate.format(clock.start+(d-1)*DAY)}</small></button>)}</nav>
      <div className="cp-board"><section className="cp-panel"><header><h2>Day {day} tasks</h2>{!readOnly && <button className="cp-primary" onClick={()=>editTask({})}>+ Add task</button>}</header>
      <p className="cp-open">{tasks.filter(t=>!t.done).length} open {tasks.filter(t=>!t.done).length===1?'task':'tasks'} {clock.phase==='active'&&day===clock.day?'today':'on this day'}.</p>
      <div className="cp-list">{tasks.map(t=><div className="cp-task" key={t.id}><input type="checkbox" checked={t.done} disabled={readOnly} aria-label={'Complete '+t.title} onChange={e=>toggle(t.id,e.target.checked)}/>
      <button className={'cp-task-title'+(t.done?' done':'')} disabled={readOnly} title="Edit, move or remove task" onClick={()=>editTask(t)}>{t.title}</button>{t.tool && <a href={relatedTools[t.tool][1]}>{relatedTools[t.tool][0]} ›</a>}</div>)}
      {!tasks.length && <p className="cp-empty">{readOnly?'No tasks were scheduled for this day.':'Your list is clear. Add a task or choose a plan idea below.'}</p>}</div></section>
      <section className="cp-panel cp-progress"><h2>Cycle progress</h2><p><strong>{done} of {plan.tasks.length} complete</strong></p><progress value={done} max={plan.tasks.length || 1} aria-label="Tasks completed"></progress>
      <div className="cp-next"><div><small>{nextTask?'Next up':'This cycle'}</small><b>{nextTask?`Day ${nextTask.day} · ${nextTask.title}`:history?'Archived checklist':'Your seven-day checklist'}</b></div><a href="/dashboard/">Dashboard ›</a></div></section></div>
    </>}
    <section className="cp-panel cp-ideas"><h2>Plan ideas</h2><div>{ideas.map(idea=><article key={idea.tool}><img src={'/cycle-planner/'+idea.image+'.webp'} loading="lazy" alt="" width="480" height="170"/><div><h3>{idea.title}</h3><p>{idea.text}</p><button disabled={!ready||readOnly} onClick={()=>editTask({title:idea.task,tool:idea.tool})}>Add to plan ›</button></div></article>)}</div></section>
    {!!plans.length && <div className="cp-manage"><label>My cycles <select value={plan?.id||''} onChange={e=>choose(e.target.value)}>{!plan && <option value="">Choose a cycle</option>}{plans.map(p=><option key={p.id} value={p.id}>{p.name}{p.archived?' · Archived':''}{p.startAt!==null?' · '+dayDate.format(p.startAt):''}</option>)}</select></label>
    <button onClick={()=>show({kind:'setup',newPlan:true})}>New cycle</button>{plan && !history && <button onClick={()=>show({kind:'archive'})}>Archive cycle</button>}</div>}
    <p className="cp-notice" role="status">{notice}</p>
    {modal && <Dialog title={{setup:'Start your cycle',lifetime:'Enter server Lifetime',task:modal.id?'Edit task':'Add task',finish:'Estimated cycle ended',archive:'Archive this cycle?',remove:'Remove this task?'}[modal.kind]} close={close}>
      {modal.kind==='setup' && <ServerSetup timers={timers} link={begin} manual={()=>begin(null,true)} lifetime={()=>show({...modal,kind:'lifetime'})}/>}
      {modal.kind==='lifetime' && <form onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);try{const t=timerFromLifetime(...['days','hours','minutes'].map(k=>Number(fields.get(k))));begin({...t,name:String(fields.get('name')).trim()||'My state'});}catch(err){fail(err.message);}}}>
        <p>Enter the time your server has already been open, as shown in the game.</p><label>State name<input name="name" maxLength={80} placeholder="My state"/></label><div className="cp-life">{['days','hours','minutes'].map((k,i)=><label key={k}>{k}<input name={k} type="number" min="0" max={[7,23,59][i]} defaultValue="0" required/></label>)}</div><button className="cp-primary">Use this Lifetime</button></form>}
      {modal.kind==='task' && <form onSubmit={saveTask}><label>Task name<input required autoFocus maxLength={120} value={modal.title} onChange={e=>setField('title',e.target.value)}/></label>
      <label>Plan day<select aria-label="Plan day" value={modal.day} onChange={e=>setField('day',Number(e.target.value))}>{days.map(d=><option value={d} key={d}>Day {d}</option>)}</select></label>
      <label>Related tool (optional)<select aria-label="Related tool (optional)" value={modal.tool} onChange={e=>setField('tool',e.target.value)}><option value="">None</option>{Object.entries(relatedTools).map(([k,[label]])=><option key={k} value={k}>{label}</option>)}</select></label>
      <button className="cp-primary">Save task</button><button type="button" onClick={close}>Cancel</button>{modal.id && <button type="button" className="cp-text" onClick={()=>show({kind:'remove',id:modal.id,title:modal.title})}>Remove task</button>}</form>}
      {modal.kind==='remove' && <><p>{modal.title}</p><button onClick={()=>update((rows,current)=>{editCurrent(current).tasks=current.tasks.filter(t=>t.id!==modal.id);},'Task removed.')}>Remove task</button><button onClick={close}>Cancel</button></>}
      {modal.kind==='archive' && <><p>Your checklist stays in My cycles. You can read it after archiving.</p><button onClick={()=>finish(false)}>Archive this cycle</button><button onClick={close}>Cancel</button></>}
      {modal.kind==='finish' && plan && <><p className="cp-ended-note">Check your state in game. Choose tasks to copy to Day 1 of your next plan.</p><h3 className="cp-left-count">{plan.tasks.length-done} {plan.tasks.length-done===1?'task':'tasks'} left</h3><div className="cp-carry">{plan.tasks.filter(t=>!t.done).map(t=><label key={t.id}><input type="checkbox" checked={modal.chosen.includes(t.id)} onChange={e=>setField('chosen',e.target.checked?[...modal.chosen,t.id]:modal.chosen.filter(id=>id!==t.id))}/>{t.title}</label>)}</div>
      <label>Next plan<select value={modal.target} onChange={e=>setField('target',e.target.value)}><option value="">New manual plan</option>{plans.filter(p=>p.id!==plan.id && !p.archived && cycleClock(p,now,timers).phase!=='ended').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button className="cp-primary" disabled={!modal.chosen.length} onClick={()=>finish(true)}>Carry over {modal.chosen.length} {modal.chosen.length===1?'task':'tasks'}</button><button onClick={()=>finish(false)}>Archive this cycle</button><p>Your original checklist stays in My cycles.</p></>}
      {failure && <p role="alert" className="cp-error">{failure}</p>}
    </Dialog>}
  </>;
}
