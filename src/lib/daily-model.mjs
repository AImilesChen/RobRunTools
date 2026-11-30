import pool from './daily-pool-v1.mjs';
import questions from './daily-questions-v1.mjs';

export const DAILY_KEY='rr_daily',LOOT_VERSION='loot-v1',QUIZ_VERSION='quiz-v1',MAX_GUESSES=6;
export const dailyItems=pool,dailyQuestions=questions;
export const dailyById=new Map(pool.map(i=>[i.id,i]));
const groups=['loot','economy','inventory','equipment','world'];
const object=r=>r&&typeof r==='object'&&!Array.isArray(r);
const integer=(v,max=1000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export function validDailyDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const at=Date.parse(value+'T00:00:00Z');return Number.isFinite(at)&&new Date(at).toISOString().slice(0,10)===value;
}
export const utcDate=(at=Date.now())=>new Date(at).toISOString().slice(0,10);
export function offsetDate(date,days){if(!validDailyDate(date))throw Error('Invalid UTC challenge date.');return utcDate(Date.parse(date+'T00:00:00Z')+days*86400000);}
const hash=text=>{let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
export function puzzleForDate(date){
 if(!validDailyDate(date))throw Error('Invalid UTC challenge date.');
 return {id:LOOT_VERSION+':'+date,date,answer:pool[hash(LOOT_VERSION+':'+date)%pool.length],questions:groups.map(group=>{const rows=questions.filter(q=>q.group===group);return rows[hash(QUIZ_VERSION+':'+date+':'+group)%rows.length];})};
}
const fail=()=>{throw Error('Daily records could not be read. The stored record has not been changed.');};
function cleanLegacy(raw){
 if(!object(raw))return fail();
 const {streak=0,total=0,last,done}=raw;
 if(!integer(streak)||!integer(total)||streak>total||(last!==undefined&&!validDailyDate(last))||(done!==undefined&&!validDailyDate(done)))return fail();
 return {streak,total,...(last?{last}:{}),...(done?{done}:{})};
}
const outcome=game=>game.guesses.includes(game.answer.id)?'solved':game.guesses.length>=MAX_GUESSES?'lost':'playing';
function dayFinished(row){const answer=puzzleForDate(row.date).answer.id;return !!(row.loot&&(row.loot.guesses.includes(answer)||row.loot.guesses.length===MAX_GUESSES)||row.quiz?.answers.length===5);}
function summarize(record,today){
 const legacy=record.legacy,finished=new Set(record.days.filter(dayFinished).map(d=>d.date));
 if(legacy.last)finished.add(legacy.last);
 if(legacy.done)finished.add(legacy.done);
 let current=0,best=legacy.streak,previous='',latest='';
 for(const date of [...finished].sort()){
  current=previous&&offsetDate(previous,1)===date?current+1:1;
  if(date===legacy.last)current=Math.max(current,legacy.streak);
  best=Math.max(best,current);previous=date;latest=date;
 }
 const wins=record.days.filter(d=>d.loot?.guesses.includes(puzzleForDate(d.date).answer.id)&&d.date!==legacy.done);
 const played=record.days.filter(d=>d.loot?.guesses.length&&d.date!==legacy.done).length+legacy.total;
 const total=legacy.total+wins.length;
 const lastWin=[legacy.done,...wins.map(d=>d.date)].filter(Boolean).sort().at(-1);
 const active=latest&&(latest===today||latest===offsetDate(today,-1))?current:0;
 return {played,solved:total,success:played?Math.round(total/played*100):0,streak:active,best,last:latest||undefined,done:lastWin,total,storedStreak:current,completedDates:[...finished].sort(),quizPlayed:record.days.filter(d=>d.quiz?.answers.length===5).length};
}
export function cleanDailyRecord(raw){
 if(!object(raw))return fail();
 if(raw.version===undefined){if(raw.days!==undefined||raw.legacy!==undefined)return fail();const legacy=cleanLegacy(raw);return {version:2,legacy,days:[],...legacy};}
 if(raw.version!==2||!Array.isArray(raw.days)||raw.days.length>3660)return fail();
 const legacy=cleanLegacy(raw.legacy),seen=new Set();
 const days=raw.days.map(row=>{
  if(!object(row)||!validDailyDate(row.date)||seen.has(row.date)||!integer(row.updatedAt,4102444800000))return fail();
  seen.add(row.date);const answer=puzzleForDate(row.date).answer.id,result={date:row.date,updatedAt:row.updatedAt};
  if(row.loot!==undefined){
   const l=row.loot;
   if(!object(l)||l.poolVersion!==LOOT_VERSION||!Array.isArray(l.guesses)||l.guesses.length>MAX_GUESSES||new Set(l.guesses).size!==l.guesses.length||l.guesses.some(id=>!dailyById.has(id))||(l.guesses.includes(answer)&&l.guesses.at(-1)!==answer))return fail();
   result.loot={poolVersion:LOOT_VERSION,guesses:[...l.guesses]};
  }
  if(row.quiz!==undefined){const q=row.quiz;if(!object(q)||q.bankVersion!==QUIZ_VERSION||!Array.isArray(q.answers)||q.answers.length>5||q.answers.some(a=>!integer(a,3)))return fail();result.quiz={bankVersion:QUIZ_VERSION,answers:[...q.answers]};}
  if(!result.loot&&!result.quiz)return fail();return result;
 }).sort((a,b)=>a.date.localeCompare(b.date));
 const result={version:2,legacy,days},s=summarize(result,utcDate());
 return {...result,streak:s.storedStreak,total:s.total,...(s.last?{last:s.last}:{}),...(s.done?{done:s.done}:{})};
}
export const emptyDaily=()=>cleanDailyRecord({streak:0,total:0});
export function dailySummary(record,today=utcDate()){return summarize(cleanDailyRecord(record),today);}
export function lootState(record,date=utcDate()){
 const r=cleanDailyRecord(record),puzzle=puzzleForDate(date),row=r.days.find(d=>d.date===date),guesses=row?.loot?.guesses||[];
 return {...puzzle,guesses:[...guesses],status:r.legacy.done===date?'legacy':outcome({...puzzle,guesses}),remaining:MAX_GUESSES-guesses.length};
}
export function quizState(record,date=utcDate()){
 const r=cleanDailyRecord(record),puzzle=puzzleForDate(date),answers=r.days.find(d=>d.date===date)?.quiz?.answers||[];
 return {date,questions:puzzle.questions,answers:[...answers],complete:answers.length===5,score:answers.reduce((n,a,i)=>n+Number(puzzle.questions[i].correct===a),0)};
}
function editDay(record,date,now){
 const next=cleanDailyRecord(record);let row=next.days.find(d=>d.date===date);
 if(!row){row={date,updatedAt:now};next.days.push(row);}row.updatedAt=now;return {next,row};
}
export function submitDailyGuess(record,date,id,now=Date.now()){
 const game=lootState(record,date);
 if(game.status!=='playing')throw Error('This daily loot challenge is already complete. Try the quiz or practice.');
 if(!dailyById.has(id))throw Error('Select an item from the search results.');
 if(game.guesses.includes(id))throw Error('You already tried that item. Choose another; no guess was used.');
 const {next,row}=editDay(record,date,now);row.loot={poolVersion:LOOT_VERSION,guesses:[...game.guesses,id]};return cleanDailyRecord(next);
}
export function submitQuizAnswer(record,date,index,choice,now=Date.now()){
 const state=quizState(record,date);
 if(state.complete||index!==state.answers.length)throw Error('This question has already been answered. Continue to the next question.');
 if(!integer(choice,3))throw Error('Choose one of the four answers.');
 const {next,row}=editDay(record,date,now);row.quiz={bankVersion:QUIZ_VERSION,answers:[...state.answers,choice]};return cleanDailyRecord(next);
}
export function mergeDailyRecords(current,incoming){
 const a=cleanDailyRecord(current),b=cleanDailyRecord(incoming),days=new Map(a.days.map(d=>[d.date,d]));
 // Restore a later copy only when it continues the exact same submitted prefix.
 // Conflicting answers keep the current record, never manufacture extra attempts or wins.
 const extend=(old,next,field)=>!old?next:next&&next[field].length>old[field].length&&old[field].every((v,i)=>next[field][i]===v)?next:old;
 for(const row of b.days){const previous=days.get(row.date);days.set(row.date,previous?{...row,...previous,updatedAt:Math.max(previous.updatedAt,row.updatedAt),loot:extend(previous.loot,row.loot,'guesses'),quiz:extend(previous.quiz,row.quiz,'answers')}:row);}
 return cleanDailyRecord({version:2,legacy:a.legacy.total||a.legacy.last?a.legacy:b.legacy,days:[...days.values()]});
}
export function createPracticeRound(index){
 if(!integer(index,pool.length-1))throw Error('Choose a valid practice item.');
 return {answer:pool[index],guesses:[],remaining:MAX_GUESSES,status:'playing'};
}
export function submitPracticeGuess(game,id){
 if(game.status!=='playing')throw Error('This practice round is complete. Start a new round.');
 if(!dailyById.has(id))throw Error('Select an item from the search results.');
 if(game.guesses.includes(id))throw Error('You already tried that item. No guess was used.');
 const next={...game,guesses:[...game.guesses,id]};next.remaining=MAX_GUESSES-next.guesses.length;next.status=outcome(next);return next;
}
export function compareDailyItems(guess,answer){
 const same=(a,b)=>({value:a,label:a===b?'Match':'Different',state:a===b?'hit':'miss'});
 const numeric=(value,target,display)=>({value:display,label:value===target?'Match':value<target?'Higher ↑':'Lower ↓',state:value===target?'hit':Math.abs(value-target)<=Math.max(value,target)*.25?'near':'miss'});
 return [same(guess.category,answer.category),same(guess.rarity,answer.rarity),numeric(guess.sellBase,answer.sellBase,'$'+guess.sellBase.toLocaleString('en-US')),numeric(guess.width*guess.height,answer.width*answer.height,`${guess.width*guess.height} cells`)];
}
export function dailyShare(record,date,mode='loot',origin='https://robrun.win'){
 if(mode==='quiz'){
  const q=quizState(record,date);if(!q.complete)throw Error('Finish today’s quiz before sharing.');
  return `ROB RUN Daily · ${date} UTC\nQuiz ${q.score}/5\n${q.answers.map((a,i)=>a===q.questions[i].correct?'🟩':'⬛').join('')}\n${origin}/daily/`;
 }
 const game=lootState(record,date);if(game.status==='playing')throw Error('Finish today’s loot challenge before sharing.');
 if(game.status==='legacy')return `ROB RUN Daily · ${date} UTC\nCompleted in the previous Daily version\n${origin}/daily/`;
 return `ROB RUN Daily · ${date} UTC\nDaily Loot ${game.status==='solved'?game.guesses.length:'X'}/${MAX_GUESSES}\n${game.guesses.map(id=>compareDailyItems(dailyById.get(id),game.answer).map(c=>c.state==='hit'?'🟩':c.state==='near'?'🟨':'⬛').join('')).join('\n')}\n${origin}/daily/`;
}
export function readDaily(storage){const text=storage.getItem(DAILY_KEY);return text===null?emptyDaily():cleanDailyRecord(JSON.parse(text));}
export function writeDaily(storage,record){const next=cleanDailyRecord(record);storage.setItem(DAILY_KEY,JSON.stringify(next));return next;}
export function secondsUntilDailyReset(now=Date.now()){return Math.max(0,Math.ceil((Date.parse(offsetDate(utcDate(now),1)+'T00:00:00Z')-now)/1000));}
export function recentDailyDays(record,today=utcDate(),count=7){
 const r=cleanDailyRecord(record),first=[r.legacy.last,r.legacy.done,...r.days.map(d=>d.date)].filter(Boolean).sort()[0];
 return Array.from({length:count},(_,i)=>{const date=offsetDate(today,i-count+1),l=lootState(r,date),q=quizState(r,date),started=!!(l.guesses.length||q.answers.length),complete=l.status!=='playing'||q.complete;return {date,status:complete?'complete':started?'in-progress':date===today?'today':first&&date>=first?'missed':'empty'};});
}
