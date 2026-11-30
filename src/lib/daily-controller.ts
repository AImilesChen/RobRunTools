import {DAILY_KEY,dailyItems,dailyById,MAX_GUESSES,utcDate,offsetDate,puzzleForDate,emptyDaily,readDaily,writeDaily,lootState,quizState,dailySummary,submitDailyGuess,submitQuizAnswer,compareDailyItems,dailyShare,recentDailyDays,secondsUntilDailyReset,createPracticeRound,submitPracticeGuess} from './daily-model.mjs';
import {workspaceStorage} from './dashboard-workspace.mjs';
import {getAll,toggle} from './favorites';
import {renderDailyGuessHistory as guessHistory,renderDailyShareGrid as shareGrid,renderDailyLootResult,renderDailyQuizProgress,renderDailyQuizPendingResult} from './daily-view.mjs';

const root=document.querySelector<HTMLElement>('[data-daily]')!;
const find=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
const host=find('[data-game-content]'),params=new URLSearchParams(location.search);
const preview=params.get('preview'),isolated=['design','quiz','quiz-result','empty'].includes(preview||'');
const memory=new Map<string,string>(),backing=workspaceStorage();
const storage={getItem:(key:string)=>isolated?memory.get(key)??null:backing.getItem(key),setItem:(key:string,value:string)=>{if(isolated)memory.set(key,value);else backing.setItem(key,value);}};
const links:Record<string,{url:string;favoriteId:string}>=JSON.parse(find('#daily-links').textContent!);
const esc=(value:unknown)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(value:number)=>'$'+value.toLocaleString('en-US');
const prettyDate=(value:string,short=false)=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',...(short?{}:{year:'numeric'}),timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
const img=(src:string,alt:string,cls='')=>`<img src="${esc(src)}" alt="${esc(alt)}" width="144" height="108" class="${cls}" decoding="async"/>`;
const button=(label:string,action:string,cls='')=>`<button type="button" class="daily-button ${cls}" data-action="${action}">${esc(label)}</button>`;
const say=(message:string)=>{find('[data-status]').textContent=message;};
let date=utcDate(),mode=params.get('mode')==='quiz'?'quiz':'loot',record:any=emptyDaily(),readError=false,volatile=false,lastSaved:string|null=null,newDay=false,quizCursor:number|null=null,practice:any=null;
const previewFavorites=new Set<string>();

function fixture(){
 let r:any=emptyDaily();
 for(const ago of [-9,-8,-6,-5,-4,-2,-1,0]){
  const d=offsetDate(date,ago),p=puzzleForDate(d),wrong=dailyItems.filter((i:any)=>i.id!==p.answer.id);
  if(ago<-6){for(const item of wrong.slice(0,6))r=submitDailyGuess(r,d,item.id);}
  else{for(const id of [wrong[0].id,wrong[1].id,p.answer.id])r=submitDailyGuess(r,d,id);}
 }
 if(preview==='quiz'||preview==='quiz-result'){const q=quizState(r,date);for(let i=0;i<(preview==='quiz-result'?5:2);i++)r=submitQuizAnswer(r,date,i,preview==='quiz-result'&&i===2?(q.questions[i].correct+1)%4:q.questions[i].correct);mode='quiz';}
 return r;
}
if(isolated){
 find('[data-preview]').hidden=false;
 if(preview==='empty')find('[data-preview] strong').textContent='First-visit preview · Isolated data';
 else storage.setItem(DAILY_KEY,JSON.stringify(fixture()));
 // Keep preview variants out of indexing without changing the canonical production route.
 const meta=document.querySelector('meta[name="robots"]')||document.head.appendChild(document.createElement('meta'));
 meta.setAttribute('name','robots');meta.setAttribute('content','noindex');
}
if(['127.0.0.1','localhost'].includes(location.hostname)&&params.get('embed')!=='dashboard'&&!isolated){
 find('[data-preview]').hidden=false;find('[data-preview] strong').textContent='Local preview · your saved progress';find('[data-preview-description]').textContent='Use the links below to compare the UI states. Example states use isolated data.';
}
if(!find('[data-preview]').hidden)find('[data-preview-states]').innerHTML=[['empty','First visit'],['design','Loot completed'],['quiz','Quiz feedback'],['quiz-result','Quiz completed']].map(([key,label])=>`<a href="/daily/?preview=${key}" data-preview-state="${key}" ${preview===key?'aria-current="page"':''}>${label}</a>`).join('');
function storageWarning(message:string){find('[data-storage-warning]').hidden=false;find('[data-storage-message]').textContent=message;const recovery=root.querySelector<HTMLElement>('[data-download-progress]');if(recovery)recovery.hidden=!volatile;}
function read(){try{lastSaved=storage.getItem(DAILY_KEY);record=readDaily(storage);readError=false;volatile=false;find('[data-storage-warning]').hidden=true;}catch{readError=true;storageWarning('Your Daily record could not be read. It has not been overwritten.');}}
function fresh(){if(readError)throw Error('Your saved Daily record is unavailable. Retry reading it or play practice without saving.');return volatile?record:readDaily(storage);}
function commit(next:any){
 const wasVolatile=volatile;
 record=next;
 try{if(wasVolatile&&storage.getItem(DAILY_KEY)!==lastSaved)throw Error('Concurrent Daily record');record=writeDaily(storage,next);lastSaved=storage.getItem(DAILY_KEY);volatile=false;find('[data-storage-warning]').hidden=true;}
 catch{volatile=true;storageWarning('Progress is only in this open page: browser storage could not save it. Retry or download your unsaved progress before closing.');}
 window.dispatchEvent(new Event('rr:daily'));
}
function checkDay(){if(utcDate()!==date){newDay=true;find('[data-new-day]').hidden=false;}if(newDay)throw Error('A new UTC day has started. Open today’s challenges before submitting.');}
const guarded=(fn:()=>void)=>{try{fn();}catch(e){say(e instanceof Error?e.message:'This action could not be completed.');}};

const dialog=find<HTMLDialogElement>('[data-dialog]');let dialogFocus:HTMLElement|null=null;
function closeDialog(){dialog.close();if(dialogFocus?.isConnected)dialogFocus.focus();else find('#daily-game').focus();}
function openDialog(title:string,html:string){dialogFocus=document.activeElement as HTMLElement;find('#daily-dialog-title').textContent=title;find('[data-dialog-content]').innerHTML=html;dialog.showModal();}
find('[data-close-dialog]').addEventListener('click',closeDialog);
dialog.addEventListener('cancel',()=>{if(dialogFocus?.isConnected)dialogFocus.focus();});
async function copyResult(which='loot',at=date){
 try{const text=dailyShare(record,at,which);try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(text);say('Result copied. The answer is not included.');}catch{openDialog('Copy your result',`<p>Select and copy this spoiler-free result.</p><textarea readonly aria-label="Share result">${esc(text)}</textarea>`);const field=find<HTMLTextAreaElement>('[data-dialog-content] textarea');field.focus();field.select();}}catch(e){say((e as Error).message);}
}
function practiceRound(){const values=new Uint32Array(1);crypto.getRandomValues(values);practice=createPracticeRound(values[0]%dailyItems.length);}
function renderLoot(){
 const isPractice=mode==='practice';if(isPractice&&!practice)practiceRound();
 const game=isPractice?practice:lootState(record,date),finished=game.status!=='playing',blocked=!isPractice&&(readError||newDay);
 if(game.status==='legacy'){
  host.innerHTML=`<section class="daily-game-box"><h2>Today’s loot is complete</h2><p>You completed this day in the previous Daily version. Your win is kept; the new game will not count a second win for the same day.</p><div class="daily-actions">${button('Copy result','copy-loot')}${button('Play today’s quiz','quiz','daily-amber')}</div></section>${renderDailyLootResult(game,date)}`;
  host.querySelector('[data-action=copy-loot]')!.addEventListener('click',()=>copyResult());host.querySelector('[data-action=quiz]')!.addEventListener('click',()=>switchMode('quiz',true));return;
 }
 const reference=links[game.answer.id];
 host.innerHTML=`<section class="daily-game-box"><div class="daily-game-heading"><h2>${isPractice?'Practice round':finished?game.status==='solved'?`Solved in ${game.guesses.length} / 6`:'Today’s loot revealed':'Guess today’s loot'}</h2><span>${finished?'':`${game.remaining} guesses left`}</span></div>${isPractice?'<p class="daily-practice-note">Practice only. This round is not saved and does not change your daily record.</p>':''}${finished?`<div class="daily-answer-display"><figure class="daily-image-stage">${img(game.answer.art,game.answer.name)}</figure><div class="daily-answer-copy"><h3>${esc(game.answer.name)}</h3><p>${esc(game.answer.rarity)} · ${esc(game.answer.category)}</p><p class="daily-price">${money(game.answer.sellBase)}</p><p class="daily-muted">base sale value</p><p>${game.status==='solved'?'You found the item.':'Six guesses used. Try the quiz or a practice round.'}</p></div></div><div class="daily-actions daily-action-row">${isPractice?button('New practice round','new-practice','daily-purple'):button('Copy result','copy-loot')}${reference?button(isolated?'Save item (preview)':'Save item','favorite','daily-outline')+`<a class="daily-button daily-outline" href="${esc(reference.url)}">Item details</a>`:`<a class="daily-button daily-outline" href="/search/?q=${encodeURIComponent(game.answer.name)}">Find item references</a>`}</div>`:`<figure class="daily-image-stage daily-mystery-stage" data-reveal="${game.guesses.length}">${img(game.answer.art,'Mystery ROB RUN item. The picture becomes clearer after each incorrect guess.')}</figure><p class="daily-muted daily-center">The picture gets clearer after each miss.</p><form data-guess-form><div class="daily-search"><label for="daily-item-input">Find an item</label><input id="daily-item-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="daily-item-results" autocomplete="off" maxlength="80" placeholder="Search item names…" ${blocked?'disabled':''}/><ul id="daily-item-results" class="daily-suggestions" role="listbox" aria-label="Matching items" hidden></ul></div><button type="submit" class="daily-button daily-submit" data-daily-submit disabled>Submit guess</button><p class="daily-muted">Choose a match, then submit. Duplicate guesses do not use a turn.</p></form>`}</section>${guessHistory(game)}${renderDailyLootResult(game,date,isPractice)}`;
 host.querySelector('[data-action=copy-loot]')?.addEventListener('click',()=>copyResult());
 host.querySelector('[data-action=new-practice]')?.addEventListener('click',()=>{practiceRound();renderGame();focusGame();});
 const favorite=host.querySelector<HTMLButtonElement>('[data-action=favorite]');
 if(favorite&&reference){const saved=()=>isolated?previewFavorites.has(reference.favoriteId):getAll().includes(reference.favoriteId);favorite.textContent=saved()?'Saved item':'Save item';favorite.setAttribute('aria-pressed',String(saved()));favorite.addEventListener('click',()=>guarded(()=>{if(isolated){if(previewFavorites.has(reference.favoriteId))previewFavorites.delete(reference.favoriteId);else previewFavorites.add(reference.favoriteId);}else toggle(reference.favoriteId);favorite.textContent=saved()?'Saved item':'Save item';favorite.setAttribute('aria-pressed',String(saved()));say(isolated?'Preview favorite updated. Your saved items were not changed.':saved()?'Item saved to favorites.':'Item removed from favorites.');}));}
 if(!finished)mountSearch(game,isPractice,blocked);
}
function mountSearch(game:any,isPractice:boolean,blocked:boolean){
 const form=host.querySelector<HTMLFormElement>('[data-guess-form]')!,input=host.querySelector<HTMLInputElement>('#daily-item-input')!,list=host.querySelector<HTMLUListElement>('#daily-item-results')!,submit=host.querySelector<HTMLButtonElement>('[data-daily-submit]')!;
 let selected='',matches:any[]=[],active=-1;
 const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');};
 const highlight=()=>{list.querySelectorAll<HTMLElement>('[role=option]').forEach((row,i)=>{row.setAttribute('aria-selected',String(i===active));if(i===active){input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'});}});};
 const choose=(index:number)=>{const item=matches[index];if(!item)return;selected=item.id;input.value=item.name;submit.disabled=blocked;close();input.focus();};
 const search=()=>{
  selected='';submit.disabled=true;const value=input.value.trim().toLocaleLowerCase();
  matches=[...dailyItems].filter((i:any)=>!game.guesses.includes(i.id)&&i.name.toLocaleLowerCase().includes(value)).sort((a:any,b:any)=>a.name.localeCompare(b.name)).slice(0,8);active=-1;
  list.innerHTML=matches.length?matches.map((i:any,index:number)=>`<li role="option" id="daily-option-${index}" aria-selected="false" data-candidate="${index}">${img(i.art,i.name)}<div><strong>${esc(i.name)}</strong><small>${esc(i.category)} · ${esc(i.rarity)}</small></div></li>`).join(''):'<li role="option" aria-disabled="true">No matching item. Try a shorter name.</li>';
  list.hidden=false;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
  list.querySelectorAll<HTMLElement>('[data-candidate]').forEach(li=>{li.addEventListener('mousedown',e=>e.preventDefault());li.addEventListener('click',()=>choose(Number(li.dataset.candidate)));});
 };
 input.addEventListener('input',search);input.addEventListener('focus',()=>{if(!selected&&!blocked&&input.value.trim())search();});
 input.addEventListener('keydown',event=>{
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(list.hidden)search();if(matches.length){active=(active+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length;highlight();}}
  else if(event.key==='Enter'&&!list.hidden&&active>=0){event.preventDefault();choose(active);}
  else if(event.key==='Escape'&&!list.hidden){event.preventDefault();event.stopPropagation();close();}
 });
 input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input)close();},120));
 form.addEventListener('submit',event=>{event.preventDefault();guarded(()=>{
  if(!selected)throw Error('Select an item from the matching results before submitting.');
  if(isPractice)practice=submitPracticeGuess(practice,selected);
  else{checkDay();commit(submitDailyGuess(fresh(),date,selected));}
  renderAll();say((isPractice?practice:lootState(record,date)).status==='solved'?'Correct! The item and your result are now revealed.':(isPractice?practice:lootState(record,date)).status==='lost'?'Six guesses used. The answer is now revealed.':'Guess recorded. Read the attribute feedback, then choose another item.');
  if(host.querySelector<HTMLInputElement>('#daily-item-input'))host.querySelector<HTMLInputElement>('#daily-item-input')!.focus();else focusGame();
 });});
}
function renderQuiz(){
 const q=quizState(record,date),blocked=readError||newDay;
 if(q.complete){
  host.innerHTML=`<section class="daily-game-box daily-quiz-result"><h2>Today’s quiz complete</h2><div class="daily-answer-display"><div><p class="daily-score">${q.score} / 5 correct</p><p>${q.score*20}% accuracy · ${esc(prettyDate(date))} UTC</p></div><figure class="daily-image-stage">${img('/tool-art/gold_bar_1.webp','Gold Bar from ROB RUN')}</figure></div>${button('Copy quiz result','copy-quiz','daily-amber')}</section><section class="daily-guess-history"><h2>Your answer review</h2><div class="daily-review-list">${q.questions.map((question:any,i:number)=>`<article class="daily-review-row"><div><strong>${i+1}. ${esc(question.title)}</strong><span>${q.answers[i]===question.correct?'Correct':'Incorrect'}</span></div><button aria-expanded="false" aria-controls="daily-review-${i}" data-review="${i}">Review explanation</button><div id="daily-review-${i}" hidden><p>Your answer: ${esc(question.options[q.answers[i]])}</p><p><strong>Correct answer: ${esc(question.options[question.correct])}</strong></p><p>${esc(question.explanation)}</p><a href="${esc(question.source)}">Read the reference</a></div></article>`).join('')}</div></section><section class="daily-share-panel"><div><h3>Today’s result</h3><p>Game Quiz · ${q.score}/5</p></div>${shareGrid([q.answers.map((a:number,i:number)=>({state:a===q.questions[i].correct?'hit':'miss'}))])}<p>Your result stays in this browser.</p></section>`;
  host.querySelector('[data-action=copy-quiz]')!.addEventListener('click',()=>copyResult('quiz'));
  host.querySelectorAll<HTMLButtonElement>('[data-review]').forEach(b=>b.addEventListener('click',()=>{const panel=host.querySelector<HTMLElement>('#daily-review-'+b.dataset.review)!;panel.hidden=!panel.hidden;b.setAttribute('aria-expanded',String(!panel.hidden));b.textContent=panel.hidden?'Review explanation':'Hide explanation';}));return;
 }
 const index=Math.min(quizCursor??Math.max(0,q.answers.length-1),4),question=q.questions[index],answered=index<q.answers.length;
 host.innerHTML=`<section class="daily-game-box"><h2>Game Quiz</h2><div class="daily-quiz-progress"><span>Question ${index+1} of 5</span><div class="daily-quiz-dots" aria-hidden="true">${Array.from({length:5},(_,i)=>`<span class="${i<q.answers.length?'answered':''}"></span>`).join('')}</div><span>Score ${q.score} / ${q.answers.length} answered</span></div><h3 class="daily-quiz-title" id="daily-question-title">${esc(question.title)}</h3><div class="daily-quiz-question">${img(question.art,'ROB RUN game item related to this question')}<div class="daily-options" role="radiogroup" aria-labelledby="daily-question-title">${question.options.map((option:string,i:number)=>`<button type="button" role="radio" aria-checked="${answered&&q.answers[index]===i}" class="${answered&&i===question.correct?'correct':answered&&q.answers[index]===i?'incorrect':''}" data-choice="${i}" ${answered||blocked?'disabled':''}><span class="daily-option-letter">${String.fromCharCode(65+i)}</span><span>${esc(option)}</span>${answered&&i===question.correct?'<span class="daily-option-state">Correct</span>':answered&&q.answers[index]===i?'<span class="daily-option-state incorrect">Your answer</span>':''}</button>`).join('')}</div></div>${answered?`<div class="daily-explanation"><h3>${q.answers[index]===question.correct?'Why this is correct':'The correct answer explained'}</h3><p>${esc(question.explanation)}</p><a href="${esc(question.source)}">Read the reference</a></div><div class="daily-actions daily-action-row">${button('Next question','next-question','daily-amber')}</div>`:`<button type="button" class="daily-button daily-amber daily-submit" data-quiz-submit data-daily-submit disabled>Submit answer</button>`}<p class="daily-muted">Five questions · one answer per question · progress saved after submission.</p></section>`;
 if(!answered)host.querySelector('.daily-game-box')!.insertAdjacentHTML('beforeend','<section class="daily-explanation daily-feedback-pending"><h3>Answer feedback</h3><p>Submit your answer to see the explanation and its game-data reference here.</p></section>');
 host.insertAdjacentHTML('beforeend',renderDailyQuizProgress(q)+renderDailyQuizPendingResult(q,date));
 if(answered){host.querySelector('[data-action=next-question]')!.addEventListener('click',()=>{quizCursor=q.answers.length;renderGame();focusGame();});return;}
 let selected=-1;const options=[...host.querySelectorAll<HTMLButtonElement>('[data-choice]')],submit=host.querySelector<HTMLButtonElement>('[data-quiz-submit]')!;
 const choose=(i:number)=>{if(blocked)return;selected=i;options.forEach((b,j)=>b.setAttribute('aria-checked',String(i===j)));submit.disabled=false;};
 options.forEach((b,i)=>{b.addEventListener('click',()=>choose(i));b.addEventListener('keydown',e=>{if(['ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(e.key)){e.preventDefault();const next=(i+(['ArrowDown','ArrowRight'].includes(e.key)?1:3))%4;options[next].focus();choose(next);}});});
 submit.addEventListener('click',()=>guarded(()=>{checkDay();commit(submitQuizAnswer(fresh(),date,index,selected));quizCursor=null;renderAll();say('Answer recorded. Read the explanation below.');focusGame();}));
}
function renderGame(){mode==='quiz'?renderQuiz():renderLoot();}
function focusGame(){find('#daily-game').focus({preventScroll:true});}
function switchMode(next:string,scroll=false){
 mode=next;if(mode==='practice'&&!practice)practiceRound();renderAll();
 if(scroll){find('#daily-game').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});focusGame();}
}
function historyDialog(at:string){
 const l=lootState(record,at),q=quizState(record,at);
 const status=l.status==='legacy'?'Completed in the previous version':l.status==='solved'?`Solved in ${l.guesses.length}/6`:l.status==='lost'?'All six guesses used':l.guesses.length?`${l.guesses.length}/6 guesses used`:'Not played';
 openDialog(prettyDate(at)+' · UTC',`<h3>Daily Loot</h3><p>${esc(status)}</p>${l.guesses.length?`<p>Your guesses: ${l.guesses.map((id:string)=>esc(dailyById.get(id)?.name)).join(', ')}</p>`:''}<h3>Game Quiz</h3><p>${q.complete?`${q.score}/5 correct`:q.answers.length?`${q.answers.length}/5 answered`:'Not played'}</p><p class="daily-muted">Past results are read-only. Unfinished challenges do not count toward a streak.</p>`);
}
function renderMeta(){
 find('[data-today]').textContent=prettyDate(date)+' · UTC';
 const l=lootState(record,date),q=quizState(record,date),done=Number(l.status!=='playing')+Number(q.complete);
 const lootLabel=readError?'Record unavailable':l.status==='solved'?`Completed · ${l.guesses.length}/6`:l.status==='lost'?'Completed · X/6':l.status==='legacy'?'Completed · previous version':l.guesses.length?`In progress · ${l.guesses.length}/6`:'Not started';
 const quizLabel=readError?'Record unavailable':q.complete?`Completed · ${q.score}/5`:q.answers.length?`In progress · ${q.answers.length}/5`:'Not started';
 for(const selector of ['[data-loot-label]','[data-side-loot]'])find(selector).textContent=lootLabel;
 for(const selector of ['[data-quiz-label]','[data-side-quiz]'])find(selector).textContent=quizLabel;
 find('[data-today-progress]').textContent=readError?'Unavailable':`${done} / 2 completed`;
 root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>{const selected=b.dataset.mode===mode;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;});find('#daily-game').setAttribute('aria-labelledby','daily-tab-'+mode);
 const summary=dailySummary(record,date);for(const key of ['played','solved','success','streak','best'])find(`[data-stat="${key}"]`).textContent=readError?'—':String((summary as any)[key])+(key==='success'?'%':['streak','best'].includes(key)?' days':'');
 const legacy=record.legacy.total;find('[data-legacy-note]').hidden=!legacy||readError;find('[data-played-label]').textContent=legacy?'Recorded rounds':'Played';find('[data-legacy-note]').textContent=`${legacy} earlier wins kept. Earlier misses and attempt counts were not recorded; success reflects available records, not a complete all-time history.`;
 find<HTMLButtonElement>('[data-next-quiz]').textContent=q.complete?'Review today’s quiz':q.answers.length?'Continue today’s quiz':'Start today’s quiz';
 const calendar=find('[data-calendar]');calendar.innerHTML=recentDailyDays(record,date).map((d:any)=>{const stored=record.days.some((row:any)=>row.date===d.date)||record.legacy.done===d.date,tag=stored?'button':'div',label=({complete:'Done','in-progress':'Playing',missed:'Missed',today:'Today',empty:'—'} as any)[d.status];return `<${tag} class="daily-date-cell" data-state="${d.status}" ${d.date===date?'aria-current="date"':''} ${stored?`data-history-date="${d.date}" type="button"`:''}><time datetime="${d.date}">${esc(prettyDate(d.date,true))}</time><span>${readError?'—':label}</span></${tag}>`;}).join('');
 calendar.querySelectorAll<HTMLButtonElement>('[data-history-date]').forEach(b=>b.addEventListener('click',()=>historyDialog(b.dataset.historyDate!)));
 find('[data-history-note]').textContent=readError?'Your stored record is unavailable; no records have been changed.':summary.played||summary.quizPlayed?`Local records only · ${summary.streak} day active participation streak. Select a recorded date to review it.`:'Local records only. Complete today’s challenge to start your record.';
}
function renderAll(){renderMeta();renderGame();tick();}
function tick(){
 if(utcDate()!==date){newDay=true;find('[data-new-day]').hidden=false;root.querySelectorAll<HTMLButtonElement>('[data-daily-submit]').forEach(b=>{if(mode!=='practice')b.disabled=true;});}
 const seconds=secondsUntilDailyReset();find('[data-reset]').textContent=newDay?'New day ready':`${String(Math.floor(seconds/3600)).padStart(2,'0')}:${String(Math.floor(seconds%3600/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
}
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>{
 b.addEventListener('click',()=>switchMode(b.dataset.mode!));
 b.addEventListener('keydown',e=>{const tabs=[...root.querySelectorAll<HTMLButtonElement>('[data-mode]')],i=tabs.indexOf(b);let index=-1;if(e.key==='ArrowRight')index=(i+1)%tabs.length;if(e.key==='ArrowLeft')index=(i+tabs.length-1)%tabs.length;if(e.key==='Home')index=0;if(e.key==='End')index=tabs.length-1;if(index>=0){e.preventDefault();switchMode(tabs[index].dataset.mode!);tabs[index].focus();}});
});
root.querySelectorAll<HTMLButtonElement>('[data-switch]').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.switch!,true)));
find('[data-open-today]').addEventListener('click',()=>{date=utcDate();newDay=false;quizCursor=null;find('[data-new-day]').hidden=true;if(!volatile)read();renderAll();say('Today’s challenges are ready. Previous results are kept.');focusGame();});
find('[data-retry-storage]').addEventListener('click',()=>guarded(()=>{
 if(volatile){if(storage.getItem(DAILY_KEY)!==lastSaved)throw Error('Daily progress changed in another tab. Download your unsaved progress before reloading; the existing record has not been overwritten.');commit(record);}else read();renderAll();if(!readError&&!volatile)say('Your Daily record is available and saved.');
}));
const backupButton=document.createElement('button');backupButton.className='daily-button daily-outline';backupButton.textContent='Download unsaved progress';backupButton.hidden=true;backupButton.dataset.downloadProgress='';find('[data-storage-warning] .daily-actions').append(backupButton);
backupButton.addEventListener('click',()=>{const value=JSON.stringify({kind:'robrun-companion-backup',version:1,exportedAt:new Date().toISOString(),data:{daily:record}}),url=URL.createObjectURL(new Blob([value],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='rob-run-daily-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Daily progress backup prepared. Import it from your dashboard.');});
window.addEventListener('storage',event=>{if(!isolated&&event.key===DAILY_KEY){if(volatile){storageWarning('Daily changed in another tab while this page has unsaved progress. Download it before reloading.');return;}read();quizCursor=null;renderAll();say('Daily progress updated from another tab.');}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){tick();if(!volatile)try{if(storage.getItem(DAILY_KEY)!==lastSaved){read();quizCursor=null;renderAll();}}catch{read();renderAll();}}});
read();renderAll();root.dataset.dailyReady='true';find('[data-client-loading]').hidden=true;setInterval(tick,1000);
