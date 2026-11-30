import {dailyById,compareDailyItems} from './daily-model.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const image=(src,alt='')=>`<img src="${esc(src)}" alt="${esc(alt)}" width="144" height="108" loading="lazy"/>`;
const dateLabel=date=>date?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):'Today';
export function renderDailyShareGrid(rows){return `<div class="daily-share-cells" aria-label="Spoiler-free result grid">${rows.map(row=>`<div>${row.map(cell=>`<span class="${cell.state}" aria-label="${cell.state==='hit'?'Match':cell.state==='near'?'Close':'Different'}"></span>`).join('')}</div>`).join('')}</div>`;}
export function renderDailyGuessHistory(game){
 const labels=['Category','Rarity','Base value','Space'];
 const header=`<div class="daily-guess-headers" aria-hidden="true"><span>Item</span>${labels.map(label=>`<span>${label}</span>`).join('')}</div>`;
 const rows=game.guesses.map((id,index)=>{
  const item=dailyById.get(id),cells=compareDailyItems(item,game.answer);
  return `<article class="daily-guess-row" aria-label="Guess ${index+1}: ${esc(item.name)}"><div class="daily-guess-item">${image(item.art)}<strong>${esc(item.name)}</strong></div>${cells.map((cell,i)=>`<div class="daily-cell ${cell.state}"><small class="daily-cell-name">${labels[i]}</small><span>${esc(cell.value)}</span><small>${esc(cell.label)}</small></div>`).join('')}</article>`;
 }).join('');
 const empty=`<div class="daily-history-empty"><div>${image('/tool-art/action_camera_1_full.webp')}</div><div><h3>No guesses yet</h3><p>Select an item above to start your comparison. Every submitted guess adds a row here.</p><p class="daily-muted">Compare its category, rarity, base value and inventory space to narrow down the answer.</p></div></div>`;
 return `<section class="daily-guess-history" aria-labelledby="daily-guesses-title" data-daily-history><h2 id="daily-guesses-title">Your guesses</h2>${header}${rows||empty}<div class="daily-feedback-legend"><span>Match</span><span>Close: within 25%</span><span>Value arrows point toward the answer</span></div></section>`;
}
export function renderDailyLootResult(game,date,practice=false){
 const complete=game.status!=='playing',legacy=game.status==='legacy';
 const status=legacy?'Completed in the previous Daily version':complete?`${game.status==='solved'?game.guesses.length:'X'}/6`:game.guesses.length?`${game.guesses.length}/6 guesses submitted`:'Not finished yet';
 const grid=game.guesses.length?renderDailyShareGrid(game.guesses.map(id=>compareDailyItems(dailyById.get(id),game.answer))):'';
 return `<section class="daily-share-panel ${complete?'':'daily-result-pending'}" aria-label="${practice?'Practice result':'Today’s share result'}" data-daily-result><div><h3>${practice?'Practice result':'Today’s result'}</h3><p>${practice?'Session only':`Daily Loot · ${esc(dateLabel(date))} UTC`} · ${esc(status)}</p>${complete?'':`<p class="daily-muted">${practice?'Your result appears here when this round ends. Practice is not saved.':'Finish this challenge to reveal your result and copy a spoiler-free score.'}</p>`}</div>${grid||image('/tool-art/backpack_4.webp')}${complete?`<p>${practice?'This round does not affect your daily streak.':'Share your score without revealing the answer.'}</p>`:'<button class="daily-button daily-outline" type="button" disabled>Copy result after finishing</button>'}</section>`;
}
export function renderDailyQuizProgress(q){
 const topics={loot:'Loot & buyers',economy:'Sale value & Notoriety',inventory:'Inventory space',equipment:'Weapons & gear',world:'State lifetime'};
 return `<section class="daily-guess-history daily-quiz-overview" aria-labelledby="daily-quiz-overview-title" data-quiz-overview><h2 id="daily-quiz-overview-title">Your five questions</h2><p class="daily-muted">Your submitted answers stay here as you work through today’s quiz.</p><ol>${q.questions.map((question,index)=>{const answered=index<q.answers.length;return `<li><div><span class="daily-question-number">${index+1}</span><strong>${esc(topics[question.group]||question.group)}</strong></div><span class="${answered?q.answers[index]===question.correct?'daily-correct-label':'daily-incorrect-label':'daily-muted'}">${answered?q.answers[index]===question.correct?'Correct':'Incorrect':'Not answered'}</span></li>`;}).join('')}</ol></section>`;
}
export function renderDailyQuizPendingResult(q,date){
 return `<section class="daily-share-panel daily-result-pending" data-quiz-pending-result><div><h3>Today’s quiz result</h3><p>${esc(dateLabel(date))} UTC · ${q.answers.length}/5 answers submitted</p><p class="daily-muted">Complete all five questions to see your score, review every answer and share your result.</p></div>${image('/tool-art/gold_bar_1.webp')}<button class="daily-button daily-outline" type="button" disabled>Copy result after finishing</button></section>`;
}
