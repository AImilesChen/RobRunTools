import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyDaily,lootState,quizState,submitDailyGuess,submitQuizAnswer} from '../src/lib/daily-model.mjs';
import {renderDailyGuessHistory,renderDailyLootResult,renderDailyQuizProgress,renderDailyQuizPendingResult} from '../src/lib/daily-view.mjs';
const date='2026-11-30';
test('first-visit view keeps comparison and result regions without leaking the daily answer',()=>{
 const game=lootState(emptyDaily(),date),history=renderDailyGuessHistory(game),result=renderDailyLootResult(game,date);
 for(const label of ['Your guesses','Category','Rarity','Base value','Space'])assert.ok(history.includes(label));
 assert.ok(history.includes('No guesses yet'));assert.ok(result.includes('Today’s result'));assert.ok(result.includes('Not finished yet'));assert.ok(result.includes('disabled'));
 for(const html of [history,result]){assert.ok(!html.includes(game.answer.name));assert.ok(!html.includes(game.answer.art));assert.ok(!html.includes('🟩'));}
});
test('completed view updates the same result region, showing a real attempt rather than an invented row',()=>{
 const start=lootState(emptyDaily(),date),r=submitDailyGuess(emptyDaily(),date,start.answer.id),game=lootState(r,date);
 const history=renderDailyGuessHistory(game),result=renderDailyLootResult(game,date);
 assert.ok(history.includes(start.answer.name));assert.equal((history.match(/class="daily-guess-row"/g)||[]).length,1);
 assert.ok(result.includes('data-daily-result'));assert.ok(result.includes('1/6'));assert.ok(!result.includes('Not finished yet'));assert.ok(!result.includes(start.answer.name));
});
test('unanswered quiz shows all five topics and an unfinished result without exposing explanations',()=>{
 const q=quizState(emptyDaily(),date),progress=renderDailyQuizProgress(q),result=renderDailyQuizPendingResult(q,date);
 assert.equal((progress.match(/Not answered/g)||[]).length,5);assert.ok(result.includes('0/5 answers submitted'));assert.ok(result.includes('disabled'));
 for(const question of q.questions)assert.ok(!progress.includes(question.explanation));
 const r=submitQuizAnswer(emptyDaily(),date,0,q.questions[0].correct),next=renderDailyQuizProgress(quizState(r,date));
 assert.equal((next.match(/Not answered/g)||[]).length,4);assert.ok(next.includes('Correct'));
});
test('SSR shell and legacy results remain readable without assuming an answer or fabricating old guesses',()=>{
 const shell={status:'playing',guesses:[]};assert.ok(renderDailyGuessHistory(shell).includes('No guesses yet'));assert.ok(renderDailyLootResult(shell,null).includes('Today’s result'));
 const legacy={status:'legacy',guesses:[]};const html=renderDailyLootResult(legacy,date);assert.ok(html.includes('previous Daily version'));assert.ok(!html.includes('1/6'));
});
