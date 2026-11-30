import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DAILY_KEY,dailyItems,dailyQuestions,dailyById,emptyDaily,cleanDailyRecord,puzzleForDate,utcDate,offsetDate,secondsUntilDailyReset,submitDailyGuess,submitQuizAnswer,lootState,quizState,dailySummary,dailyShare,compareDailyItems,recentDailyDays,mergeDailyRecords,readDaily,writeDaily,createPracticeRound,submitPracticeGuess} from '../src/lib/daily-model.mjs';
import {dashboardContext,readDashboard,parseDashboardBackup,exportDashboard,writeDashboard,mergeDashboard,dashboardWorkspaceBridge,moduleCount} from '../src/lib/dashboard-model.mjs';
const date='2026-11-30',now=Date.parse(date+'T12:00:00Z');
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m};};
const solve=(r,d=date)=>submitDailyGuess(r,d,puzzleForDate(d).answer.id,now);
const fail=(r,d=date)=>{for(const i of dailyItems.filter(i=>i.id!==puzzleForDate(d).answer.id).slice(0,6))r=submitDailyGuess(r,d,i.id,now);return r;};
const quiz=(r,d=date,correct=true)=>{for(const [i,q]of puzzleForDate(d).questions.entries())r=submitQuizAnswer(r,d,i,correct?q.correct:(q.correct+1)%4,now);return r;};
test('UTC date, next reset and deterministic versioned daily puzzles are independent of local timezone',()=>{
 assert.equal(utcDate(Date.parse('2026-11-29T19:00:00-05:00')),date);
 assert.equal(secondsUntilDailyReset(Date.parse(date+'T23:59:59Z')),1);
 assert.equal(secondsUntilDailyReset(Date.parse('2026-12-01T00:00:00Z')),86400);
 assert.equal(offsetDate('2026-03-01',-1),'2026-02-28');
 assert.deepEqual(puzzleForDate(date),puzzleForDate(date));
 assert.throws(()=>puzzleForDate('2026-02-30'));
 const p=puzzleForDate(date);assert.equal(new Set(p.questions.map(q=>q.group)).size,5);assert.equal(new Set(p.questions.map(q=>q.id)).size,5);
 // Published puzzle snapshot: prevents unnoticed reorder/change of the immutable pool or question bank.
 assert.equal(p.id,'loot-v1:2026-11-30');
 assert.equal(p.answer.id,'blade_1');assert.deepEqual(p.questions.map(q=>q.id),['loot-cargo','economy-notoriety','inventory-rectangle','equipment-falloff','world-lifetime']);
});
test('the pool has distinct searchable names, local real art and coherent source-backed attributes',()=>{
 assert.equal(dailyItems.length,300);assert.equal(new Set(dailyItems.map(i=>i.name.toLowerCase())).size,300);
 for(const item of dailyItems){assert.ok(item.sellBase>=0);assert.ok(item.width>0&&item.height>0);assert.match(item.art,/^\/tool-art\/[a-z\d_]+\.webp$/i);assert.ok(fs.existsSync(new URL('../assets/item-icons/'+item.art.split('/').at(-1),import.meta.url))||fs.existsSync(new URL('../assets/tool-icons/'+item.art.split('/').at(-1),import.meta.url)));}
 assert.equal(new Set(dailyQuestions.map(q=>q.id)).size,dailyQuestions.length);
 for(const q of dailyQuestions){assert.equal(q.options.length,4);assert.ok(q.options[q.correct]);assert.match(q.source,/^\/(guides|items|tools|weapons)\//);}
});
test('unknown and repeated guesses consume no turn; progress restores and solved answers lock the day',()=>{
 const store=memory();assert.equal(store.m.size,0);assert.equal(readDaily(store).total,0);assert.equal(store.m.size,0);
 const wrong=dailyItems.find(i=>i.id!==puzzleForDate(date).answer.id).id;
 let r=submitDailyGuess(emptyDaily(),date,wrong,now);writeDaily(store,r);r=readDaily(store);
 assert.deepEqual(lootState(r,date).guesses,[wrong]);assert.throws(()=>submitDailyGuess(r,date,wrong),/already tried/);assert.throws(()=>submitDailyGuess(r,date,'missing'),/Select/);assert.equal(lootState(r,date).remaining,5);
 r=solve(r);assert.equal(lootState(r,date).status,'solved');assert.equal(dailySummary(r,date).solved,1);assert.throws(()=>solve(r),/already complete/);
 assert.equal(lootState(r,'2026-12-01').status,'playing');assert.deepEqual(lootState(r,date).guesses,[wrong,puzzleForDate(date).answer.id]);
});
test('six misses reveal a loss, prevent seventh submission and still count completed participation',()=>{
 const r=fail(emptyDaily());assert.equal(lootState(r,date).status,'lost');assert.equal(lootState(r,date).remaining,0);assert.throws(()=>solve(r),/already complete/);
 const s=dailySummary(r,date);assert.equal(s.played,1);assert.equal(s.solved,0);assert.equal(s.streak,1);
});
test('quiz locks each submitted answer, restores feedback and derives score from immutable correct answers',()=>{
 const p=puzzleForDate(date);let r=submitQuizAnswer(emptyDaily(),date,0,p.questions[0].correct,now);
 assert.equal(quizState(r,date).score,1);assert.equal(quizState(cleanDailyRecord(JSON.parse(JSON.stringify(r))),date).answers.length,1);
 assert.throws(()=>submitQuizAnswer(r,date,0,0),/already/);assert.throws(()=>submitQuizAnswer(r,date,1,4),/four answers/);assert.equal(dailySummary(r,date).streak,0);
 for(let i=1;i<5;i++)r=submitQuizAnswer(r,date,i,(p.questions[i].correct+1)%4,now);
 assert.equal(quizState(r,date).complete,true);assert.equal(quizState(r,date).score,1);assert.equal(dailySummary(r,date).streak,1);assert.equal(dailySummary(r,date).solved,0);assert.throws(()=>submitQuizAnswer(r,date,5,0));
});
test('streaks count a completed UTC date once across modes, expire after a missed date and keep best',()=>{
 let r=quiz(emptyDaily(),'2026-11-28');r=fail(r,'2026-11-29');r=solve(r,date);r=quiz(r,date);
 assert.equal(dailySummary(r,date).streak,3);assert.equal(dailySummary(r,'2026-12-01').streak,3);assert.equal(dailySummary(r,'2026-12-02').streak,0);assert.equal(dailySummary(r,'2026-12-02').best,3);
 assert.equal(dailySummary(solve(r,'2026-12-02'),'2026-12-02').streak,1);
 const rows=recentDailyDays(r,date);assert.equal(rows.at(-1).status,'complete');assert.equal(rows.find(d=>d.date==='2026-11-27').status,'empty');
 const gap=solve(solve(emptyDaily(),'2026-11-28'),date);assert.equal(recentDailyDays(gap,date).find(d=>d.date==='2026-11-29').status,'missed');
});
test('legacy records retain wins and streak without inventing old attempts or counting today twice',()=>{
 const r=cleanDailyRecord({streak:3,total:8,last:date,done:date});assert.equal(r.legacy.total,8);assert.equal(r.days.length,0);assert.equal(lootState(r,date).status,'legacy');assert.throws(()=>solve(r),/already complete/);
 const next=quiz(r,date);assert.equal(next.total,8);assert.equal(dailySummary(next,date).streak,3);assert.equal(dailySummary(quiz(next,'2026-12-01'),'2026-12-01').streak,4);
});
test('comparison arrows point at the target and shares contain no answer, candidate name or item ID',()=>{
 const gold=dailyById.get('gold_bar_1'),cash=dailyById.get('cash_1');assert.equal(compareDailyItems(cash,gold)[2].label,'Higher ↑');assert.equal(compareDailyItems(gold,cash)[2].label,'Lower ↓');assert.equal(compareDailyItems(gold,gold).every(c=>c.state==='hit'),true);
 const r=solve(emptyDaily()),text=dailyShare(r,date);assert.ok(text.includes('1/6'));assert.ok(!text.includes(puzzleForDate(date).answer.name));assert.ok(!text.includes(puzzleForDate(date).answer.id));assert.throws(()=>dailyShare(emptyDaily(),date));assert.throws(()=>dailyShare(emptyDaily(),date,'quiz'));
 assert.match(dailyShare(quiz(emptyDaily()),date,'quiz'),/Quiz 5\/5/);
});
test('bad records, impossible attempts, unsupported versions and invalid dates are never silently reset',()=>{
 const store=memory();store.setItem(DAILY_KEY,'broken');assert.throws(()=>readDaily(store));assert.equal(store.getItem(DAILY_KEY),'broken');
 for(const r of [null,[],{version:3},{days:[]},{streak:2,total:1},{total:1,last:'2026-02-30'},{version:2,legacy:{},days:[{date,updatedAt:now,loot:{poolVersion:'loot-v2',guesses:[]}}]}])assert.throws(()=>cleanDailyRecord(r));
 const r=solve(emptyDaily());r.days[0].loot.guesses.push('cash_1');assert.throws(()=>cleanDailyRecord(r));
 const duplicate=solve(emptyDaily());duplicate.days.push(duplicate.days[0]);assert.throws(()=>cleanDailyRecord(duplicate));
});
test('daily import unions distinct days and missing modes while preserving matching current progress',()=>{
 let a=solve(emptyDaily(),'2026-11-29'),b=quiz(emptyDaily(),date);a=submitQuizAnswer(a,date,0,0,now);b=solve(b,date);
 const merged=mergeDailyRecords(a,b);assert.equal(merged.days.length,2);assert.deepEqual(quizState(merged,date).answers,[0]);assert.equal(lootState(merged,date).status,'solved');assert.equal(merged.total,2);
 assert.deepEqual(mergeDailyRecords(merged,merged),merged);
});
test('dashboard backup and embedded storage bridge preserve in-progress Daily and quiz-only records',()=>{
 const ctx=dashboardContext({items:[],weapons:[],favorites:[],maps:[],references:[],containerIds:[],armorIds:[]});const store=memory(),bridge=dashboardWorkspaceBridge(store,ctx);
 const r=quiz(emptyDaily());writeDaily(bridge,r);assert.equal(readDaily(bridge).days[0].quiz.answers.length,5);assert.ok(moduleCount('daily',readDaily(bridge))>0);
 const snapshot=readDashboard(store,ctx),incoming=parseDashboardBackup(exportDashboard(snapshot),ctx),target=memory();writeDashboard(target,mergeDashboard(readDashboard(target,ctx),incoming,ctx).data,ctx);
 assert.deepEqual(readDaily(target),r);assert.equal(quizState(readDaily(target),date).score,5);
 store.setItem(DAILY_KEY,'broken');assert.throws(()=>writeDaily(bridge,r));assert.equal(store.getItem(DAILY_KEY),'broken');
});
test('storage quota errors surface instead of claiming a save succeeded',()=>{
 const r=solve(emptyDaily());assert.throws(()=>writeDaily({setItem(){throw Error('quota');}},r),/quota/);assert.equal(r.total,1);
});
test('a recovery backup extends matching progress but cannot replace conflicting submitted answers',()=>{
 const initial=submitDailyGuess(emptyDaily(),date,dailyItems.find(i=>i.id!==puzzleForDate(date).answer.id).id,now),complete=solve(initial);
 const restored=mergeDailyRecords(initial,complete);assert.equal(lootState(restored,date).status,'solved');assert.equal(restored.total,1);assert.equal(mergeDailyRecords(restored,complete).total,1);
 const partial=submitQuizAnswer(emptyDaily(),date,0,1,now),continued=submitQuizAnswer(partial,date,1,2,now);assert.deepEqual(quizState(mergeDailyRecords(partial,continued),date).answers,[1,2]);
 const conflict=submitQuizAnswer(emptyDaily(),date,0,3,now);assert.deepEqual(quizState(mergeDailyRecords(partial,conflict),date).answers,[1]);
});
test('practice uses the same six-guess rules while leaving all saved daily progress unchanged',()=>{
 const r=solve(emptyDaily()),before=JSON.stringify(r),p=createPracticeRound(0),wrong=dailyItems[1].id;
 const next=submitPracticeGuess(p,wrong);assert.equal(p.guesses.length,0);assert.equal(next.remaining,5);assert.throws(()=>submitPracticeGuess(next,wrong),/already/);
 const won=submitPracticeGuess(next,p.answer.id);assert.equal(won.status,'solved');assert.throws(()=>submitPracticeGuess(won,wrong),/complete/);assert.equal(JSON.stringify(r),before);
});
